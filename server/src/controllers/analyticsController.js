/** Privacy-friendly event sink. No user id, no IP. */
import { AnalyticsEvent } from '../models/AnalyticsEvent.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import config from '../config/env.js';

const ALLOWED = new Set(['page_view', 'template_pick', 'checkout_start', 'download', 'ai_action', 'signup']);

export const track = asyncHandler(async (req, res) => {
  if (!config.analyticsEnabled) {
    res.json({ success: true, data: { stored: false } });
    return;
  }
  const event = String(req.body.event || '');
  if (!ALLOWED.has(event)) {
    res.json({ success: true, data: { stored: false } });
    return;
  }
  await AnalyticsEvent.create({
    event,
    path: String(req.body.path || '').slice(0, 120),
  });
  res.json({ success: true, data: { stored: true } });
});
