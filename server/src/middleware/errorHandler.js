/**
 * Consistent JSON errors. Operational errors keep their status code.
 * Unexpected errors are logged and returned as a generic 500.
 */
import { AppError } from '../utils/AppError.js';
import { captureException } from '../utils/logger.js';
import config from '../config/env.js';

export function notFound(req, res, next) {
  if (req.path.startsWith('/api/')) {
    next(new AppError('Resource not found', 404, 'NOT_FOUND'));
    return;
  }
  res.status(404).sendFile('404.html', { root: req.app.get('clientDir') }, (err) => {
    if (err) res.status(404).type('text').send('Not found');
  });
}

export function errorHandler(err, req, res, next) {
  if (res.headersSent) {
    next(err);
    return;
  }
  let status = err.statusCode || 500;
  let code = err.code || 'ERROR';
  let message = err.message || 'Something went wrong';
  let details = err.details;

  if (err.code === 'LIMIT_FILE_SIZE') {
    status = 413;
    code = 'FILE_TOO_LARGE';
    message = 'That file is too large';
  } else if (err.name === 'ValidationError') {
    status = 422;
    code = 'VALIDATION';
    message = 'Validation failed';
    details = Object.values(err.errors || {}).map((item) => ({ message: item.message }));
  } else if (err.code === 11000) {
    status = 409;
    code = 'CONFLICT';
    message = 'That value is already in use';
  } else if (err.name === 'JsonWebTokenError' || err.name === 'TokenExpiredError') {
    status = 401;
    code = 'UNAUTHENTICATED';
    message = 'Your session has expired';
  } else if (!err.isOperational && status >= 500) {
    captureException(err, { path: req.originalUrl });
    message = 'Something went wrong';
    details = config.isProd ? undefined : err.message;
  }

  res.status(status).json({
    success: false,
    error: { message, code, details },
  });
}
