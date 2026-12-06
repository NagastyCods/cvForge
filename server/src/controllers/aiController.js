/**
 * Writing assistant routes. Quota is reserved before the model call
 * and refunded if we fail before producing text. User content is validated
 * in guard.js and never placed in the system prompt.
 */
import { CV } from '../models/CV.js';
import { AppError } from '../utils/AppError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { validateAiInput } from '../services/ai/guard.js';
import { refundAiCall, reserveAiCall, streamAi } from '../services/ai/index.js';
import { subscriptionActive } from '../services/entitlement.js';
import { atsScore } from '../../../shared/atsScore.js';
import { cvToPlainText } from '../../../shared/plainText.js';
import { limitFor } from '../services/ai/index.js';
import { aiTier } from '../services/entitlement.js';

async function loadOwned(req) {
  if (!req.body.cvId) return null;
  const cv = await CV.findOne({ _id: req.body.cvId, user: req.user._id });
  if (!cv) throw new AppError('CV not found', 404, 'NOT_FOUND');
  return cv;
}

function wantsStream(req) {
  return req.query.stream === '1' || (req.get('accept') || '').includes('text/event-stream');
}

async function handle(req, res, action, extrasFrom) {
  const check = validateAiInput(action, req.body || {});
  if (!check.ok) throw new AppError(check.errors.join(' '), 422, 'VALIDATION');
  const cv = await loadOwned(req);
  const extras = extrasFrom ? extrasFrom(cv, check.value) : {};
  const cvText = cv ? cvToPlainText(cv.content) : '';
  await reserveAiCall(req.user);

  const send = (payload) => {
    if (!res.headersSent) {
      res.json({ success: true, data: payload });
    }
  };

  try {
    if (wantsStream(req) && check.value.variations === 1) {
      res.setHeader('Content-Type', 'text/event-stream');
      res.setHeader('Cache-Control', 'no-cache');
      res.setHeader('Connection', 'keep-alive');
      res.flushHeaders?.();
      const result = await streamAi({
        action,
        value: check.value,
        cvText,
        extras,
        userId: req.user._id,
        onChunk: (piece) => {
          res.write(`data: ${JSON.stringify({ token: piece })}\n\n`);
        },
      });
      res.write(`data: ${JSON.stringify({ done: true, text: result.text, provider: result.provider, fallback: result.fallback })}\n\n`);
      res.end();
      return;
    }
    const result = await streamAi({
      action,
      value: check.value,
      cvText,
      extras,
      userId: req.user._id,
      onChunk: () => {},
    });
    send({
      text: result.text,
      variations: result.variations,
      provider: result.provider,
      fallback: result.fallback,
      parsed: tryJson(result.text),
    });
  } catch (err) {
    await refundAiCall(req.user._id);
    if (res.headersSent) {
      res.write(`data: ${JSON.stringify({ error: 'The writing assistant failed' })}\n\n`);
      res.end();
      return;
    }
    throw err;
  }
}

function tryJson(text) {
  const start = String(text || '').indexOf('{');
  const end = String(text || '').lastIndexOf('}');
  if (start === -1 || end <= start) return null;
  try { return JSON.parse(text.slice(start, end + 1)); } catch { return null; }
}

export const summary = asyncHandler((req, res) => handle(req, res, 'summary'));
export const improveBullet = asyncHandler((req, res) => handle(req, res, 'improve-bullet'));
export const generateBullets = asyncHandler((req, res) => handle(req, res, 'generate-bullets'));

export const tailor = asyncHandler(async (req, res) => {
  await handle(req, res, 'tailor', (cv) => ({
    cvText: cv ? cvToPlainText(cv.content) : '',
    summary: cv?.content?.summary || '',
  }));
});

export const ats = asyncHandler(async (req, res) => {
  const cv = await loadOwned(req);
  if (!cv) throw new AppError('Choose a CV to review', 422, 'VALIDATION');
  const review = atsScore(cv.content);
  await reserveAiCall(req.user);
  try {
    const result = await streamAi({
      action: 'ats-score',
      value: { tone: 'Professional', variations: 1 },
      cvText: cvToPlainText(cv.content),
      extras: { review, content: cv.content },
      userId: req.user._id,
      onChunk: () => {},
    });
    const parsed = tryJson(result.text) || {};
    res.json({
      success: true,
      data: { ...review, narrative: parsed.narrative || review.suggestions[0]?.text || '', provider: result.provider },
    });
  } catch (err) {
    await refundAiCall(req.user._id);
    throw err;
  }
});

export const coverLetter = asyncHandler(async (req, res) => {
  if (!subscriptionActive(req.user)) {
    throw new AppError('Cover letters are included with Pro monthly and annual plans.', 402, 'UPGRADE');
  }
  const cv = await loadOwned(req);
  await handle(req, res, 'cover-letter', () => ({
    name: cv?.content?.personal?.fullName || req.user.name,
    summary: cv?.content?.summary || '',
    cvText: cv ? cvToPlainText(cv.content) : '',
  }));
  if (cv && req.body.save !== false) {
    const fresh = await CV.findById(cv._id);
    /* cover text is returned to the client; persistence happens if the client sends it back via PATCH */
    void fresh;
  }
});

export const proofread = asyncHandler((req, res) => handle(req, res, 'proofread'));

export const usage = asyncHandler(async (req, res) => {
  const today = new Date().toISOString().slice(0, 10);
  const used = req.user.aiUsageDate === today ? req.user.aiUsageCount : 0;
  const limit = limitFor(req.user);
  res.json({
    success: true,
    data: { tier: aiTier(req.user), used, limit, remaining: Math.max(0, limit - used) },
  });
});

export const saveCoverLetter = asyncHandler(async (req, res) => {
  if (!subscriptionActive(req.user)) throw new AppError('Cover letters are a Pro feature.', 402, 'UPGRADE');
  const cv = await CV.findOne({ _id: req.body.cvId, user: req.user._id });
  if (!cv) throw new AppError('CV not found', 404, 'NOT_FOUND');
  cv.coverLetter = {
    content: String(req.body.content || '').slice(0, 6000),
    role: String(req.body.role || '').slice(0, 120),
    company: String(req.body.company || '').slice(0, 120),
    updatedAt: new Date(),
  };
  await cv.save();
  res.json({ success: true, data: cv.coverLetter });
});
