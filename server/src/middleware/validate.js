import { validationResult } from 'express-validator';
import { AppError } from '../utils/AppError.js';

export function validate(req, res, next) {
  const result = validationResult(req);
  if (result.isEmpty()) {
    next();
    return;
  }
  next(new AppError('Validation failed', 422, 'VALIDATION', result.array().map((item) => ({
    field: item.path,
    message: item.msg,
  }))));
}
