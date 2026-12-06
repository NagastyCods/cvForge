/**
 * Vercel entry point. The platform looks for a default Express export at
 * the repository root and runs it as a function. Local and Docker starts
 * stay in server/src/server.js, which is the process that calls listen().
 */
import app from './server/src/app.js';

export default app;
