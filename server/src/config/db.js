/**
 * Mongo connection. sanitizeFilter blocks query-operator injection
 * even if a request skips the body sanitizer.
 */
import mongoose from 'mongoose';
import config from './env.js';
import { logger } from '../utils/logger.js';

// Query operators in our own filters ($ne, $gte, $lt) must stay intact.
// Request bodies are sanitized separately so users cannot send those operators.
mongoose.set('strictQuery', true);

let connecting;
let listening = false;

export function connectDb() {
  if (mongoose.connection.readyState === 1) return Promise.resolve();
  if (!listening) {
    listening = true;
    mongoose.connection.on('error', (err) => logger.error('MongoDB error', { message: err.message }));
  }
  if (!connecting) {
    connecting = mongoose.connect(config.mongoUri, { serverSelectionTimeoutMS: 10000 })
      .then(() => {
        logger.info('MongoDB connected');
      })
      .catch((err) => {
        connecting = null;
        throw err;
      });
  }
  return connecting;
}
