/**
 * Operational error: expected failures (validation, auth, paywall)
 * that we can show to the client. Anything else is a 500.
 */
export class AppError extends Error {
  constructor(message, statusCode = 500, code = 'ERROR', details = undefined) {
    super(message);
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
    this.isOperational = true;
  }
}
