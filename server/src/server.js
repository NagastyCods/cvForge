/**
 * Process entry. Connects Mongo, then listens.
 */
import app from './app.js';
import config from './config/env.js';
import { connectDb } from './config/db.js';
import { logger } from './utils/logger.js';

const server = await (async () => {
  await connectDb();
  return app.listen(config.port, '0.0.0.0', () => {
    logger.info(`CVForge listening on 0.0.0.0:${config.port}`);
  });
})();

function shutdown() {
  server.close(() => process.exit(0));
}
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
