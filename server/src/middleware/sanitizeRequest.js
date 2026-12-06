/**
 * Strip keys that would be Mongo operators ($gt, dotted paths) from
 * body, query, and params. express-mongo-sanitize covers the common case;
 * this pass also walks nested objects.
 */
import mongoSanitize from 'express-mongo-sanitize';

function walk(value) {
  if (!value || typeof value !== 'object') return value;
  if (Array.isArray(value)) return value.map(walk);
  for (const key of Object.keys(value)) {
    if (key.startsWith('$') || key.includes('.')) delete value[key];
    else walk(value[key]);
  }
  return value;
}

export function sanitizeRequest(req, res, next) {
  mongoSanitize()(req, res, () => {
    if (req.body) walk(req.body);
    if (req.params) walk(req.params);
    if (req.query) walk(req.query);
    next();
  });
}
