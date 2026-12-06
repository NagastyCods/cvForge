/**
 * Starts a temporary MongoDB when Docker or a local server is not available.
 * Used for local trials only. Production should use Atlas or docker compose.
 */
import { MongoMemoryServer } from 'mongodb-memory-server';

const mongod = await MongoMemoryServer.create();
process.env.MONGODB_URI = mongod.getUri('cvforge');
process.env.NODE_ENV = process.env.NODE_ENV || 'development';

const { connectDb } = await import('../src/config/db.js');
const { seedDatabase } = await import('./seed.js');
await connectDb();
await seedDatabase();
await import('../src/server.js');
