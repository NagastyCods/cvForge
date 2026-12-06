/**
 * AI entry point: reserve a daily credit, call the provider or the
 * offline fallback, cap the output, and write a usage row.
 */
import config from '../../config/env.js';
import { User } from '../../models/User.js';
import { AIUsageLog } from '../../models/AIUsageLog.js';
import { AppError } from '../../utils/AppError.js';
import { aiTier } from '../entitlement.js';
import { buildMessages, capOutput, splitVariations } from './guard.js';
import { fallbackFor } from './fallback.js';
import { aiConfigured, completeText, streamText } from './provider.js';
import { logger } from '../../utils/logger.js';

export function limitFor(user) {
  const tier = aiTier(user);
  if (tier === 'admin') return 1000;
  return config.ai.limits[tier] || config.ai.limits.free;
}

export async function reserveAiCall(user) {
  const limit = limitFor(user);
  const today = new Date().toISOString().slice(0, 10);
  await User.updateOne(
    { _id: user._id, aiUsageDate: { $ne: today } },
    { $set: { aiUsageDate: today, aiUsageCount: 0 } },
  );
  const updated = await User.findOneAndUpdate(
    { _id: user._id, aiUsageDate: today, aiUsageCount: { $lt: limit } },
    { $inc: { aiUsageCount: 1 } },
    { new: true },
  );
  if (!updated) {
    throw new AppError(`Daily AI limit reached (${limit} on the ${aiTier(user)} plan).`, 429, 'AI_LIMIT');
  }
  return { limit, used: updated.aiUsageCount };
}

export async function refundAiCall(userId) {
  await User.updateOne({ _id: userId, aiUsageCount: { $gt: 0 } }, { $inc: { aiUsageCount: -1 } });
}

function estimateCost(tokensIn, tokensOut) {
  return Number(((tokensIn * 0.00000015) + (tokensOut * 0.0000006)).toFixed(6));
}

async function logUsage(userId, action, info) {
  await AIUsageLog.create({
    user: userId,
    action,
    provider: info.provider,
    tokensIn: info.tokensIn || 0,
    tokensOut: info.tokensOut || 0,
    costUsd: info.costUsd || 0,
    fallback: Boolean(info.fallback),
  });
}

export async function runAi({ action, value, cvText = '', extras = {}, userId }) {
  const messages = buildMessages(action, value, cvText);
  let text = '';
  let provider = 'fallback';
  let tokensIn = Math.ceil((messages.system.length + messages.user.length) / 4);
  let tokensOut = 0;
  let fallback = !aiConfigured();

  if (!fallback) {
    try {
      const result = await completeText({ system: messages.system, user: messages.user, maxTokens: 1200 });
      text = result.text;
      tokensIn = result.tokensIn || tokensIn;
      tokensOut = result.tokensOut || Math.ceil(text.length / 4);
      provider = config.ai.provider;
    } catch (err) {
      logger.warn(`AI provider failed, using fallback: ${err.message}`);
      fallback = true;
    }
  }
  if (fallback) {
    text = fallbackFor(action, value, { ...extras, cvText });
    provider = 'fallback';
    tokensOut = Math.ceil(String(text).length / 4);
  }

  text = capOutput(action, text);
  const variations = value.variations > 1 ? splitVariations(text, value.variations).map((part) => capOutput(action, part)) : [text];
  await logUsage(userId, action, {
    provider,
    tokensIn,
    tokensOut,
    costUsd: estimateCost(tokensIn, tokensOut),
    fallback,
  });
  return { text, variations, provider, fallback };
}

export async function streamAi({ action, value, cvText = '', extras = {}, userId, onChunk }) {
  if (value.variations > 1 || !aiConfigured()) {
    const result = await runAi({ action, value, cvText, extras, userId });
    onChunk(result.text);
    return result;
  }
  const messages = buildMessages(action, value, cvText);
  let full = '';
  try {
    for await (const piece of streamText({ system: messages.system, user: messages.user, maxTokens: 1200 })) {
      if (full.length >= (capOutput(action, piece).length + 8000)) break;
      full += piece;
      if (full.length > 8000) break;
      onChunk(piece);
    }
    full = capOutput(action, full);
    const tokensIn = Math.ceil((messages.system.length + messages.user.length) / 4);
    const tokensOut = Math.ceil(full.length / 4);
    await logUsage(userId, action, {
      provider: config.ai.provider,
      tokensIn,
      tokensOut,
      costUsd: estimateCost(tokensIn, tokensOut),
      fallback: false,
    });
    return { text: full, variations: [full], provider: config.ai.provider, fallback: false };
  } catch (err) {
    logger.warn(`AI stream failed, using fallback: ${err.message}`);
    const text = capOutput(action, fallbackFor(action, value, { ...extras, cvText }));
    onChunk(text);
    await logUsage(userId, action, { provider: 'fallback', tokensIn: 0, tokensOut: text.length / 4, costUsd: 0, fallback: true });
    return { text, variations: [text], provider: 'fallback', fallback: true };
  }
}
