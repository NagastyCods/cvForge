/**
 * Server-side model calls. Keys stay in this process.
 * Supports OpenAI-compatible chat completions and the Anthropic messages API.
 */
import config from '../../config/env.js';

function endpoints() {
  if (config.ai.provider === 'anthropic') {
    return {
      url: config.ai.baseUrl || 'https://api.anthropic.com/v1/messages',
      headers: {
        'content-type': 'application/json',
        'x-api-key': config.ai.apiKey,
        'anthropic-version': '2023-06-01',
      },
    };
  }
  const base = (config.ai.baseUrl || 'https://api.openai.com/v1').replace(/\/$/, '');
  return {
    url: `${base}/chat/completions`,
    headers: {
      'content-type': 'application/json',
      Authorization: `Bearer ${config.ai.apiKey}`,
    },
  };
}

function bodyFor(system, user, maxTokens, stream) {
  if (config.ai.provider === 'anthropic') {
    return {
      model: config.ai.model,
      max_tokens: maxTokens,
      system,
      stream,
      messages: [{ role: 'user', content: user }],
    };
  }
  return {
    model: config.ai.model,
    max_tokens: maxTokens,
    temperature: 0.4,
    stream,
    messages: [
      { role: 'system', content: system },
      { role: 'user', content: user },
    ],
  };
}

export function aiConfigured() {
  return Boolean(config.ai.apiKey);
}

export async function completeText({ system, user, maxTokens = 900 }) {
  const ep = endpoints();
  const response = await fetch(ep.url, {
    method: 'POST',
    headers: ep.headers,
    body: JSON.stringify(bodyFor(system, user, maxTokens, false)),
  });
  const json = await response.json().catch(() => ({}));
  if (!response.ok) {
    const message = json.error?.message || json.error?.type || 'The writing service returned an error';
    throw new Error(message);
  }
  if (config.ai.provider === 'anthropic') {
    const text = (json.content || []).map((block) => block.text || '').join('');
    const usage = json.usage || {};
    return { text, tokensIn: usage.input_tokens || 0, tokensOut: usage.output_tokens || 0 };
  }
  const text = json.choices?.[0]?.message?.content || '';
  const usage = json.usage || {};
  return { text, tokensIn: usage.prompt_tokens || 0, tokensOut: usage.completion_tokens || 0 };
}

/** Async generator of text fragments. */
export async function* streamText({ system, user, maxTokens = 900 }) {
  const ep = endpoints();
  const response = await fetch(ep.url, {
    method: 'POST',
    headers: ep.headers,
    body: JSON.stringify(bodyFor(system, user, maxTokens, true)),
  });
  if (!response.ok || !response.body) {
    const json = await response.json().catch(() => ({}));
    throw new Error(json.error?.message || 'The writing service could not stream');
  }
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split('\n');
    buffer = lines.pop() || '';
    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed.startsWith('data:')) continue;
      const data = trimmed.slice(5).trim();
      if (!data || data === '[DONE]') continue;
      let json;
      try { json = JSON.parse(data); } catch { continue; }
      if (config.ai.provider === 'anthropic') {
        const piece = json.delta?.text || '';
        if (piece) yield piece;
      } else {
        const piece = json.choices?.[0]?.delta?.content || '';
        if (piece) yield piece;
      }
    }
  }
}
