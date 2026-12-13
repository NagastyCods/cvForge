/**
 * Express application. Kept separate from server.js so tests can import it
 * without opening a port. Static client files and the versioned API share one origin.
 */
import path from 'path';
import { fileURLToPath } from 'url';
import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import compression from 'compression';
import cookieParser from 'cookie-parser';
import morgan from 'morgan';
import swaggerUi from 'swagger-ui-express';
import config from './config/env.js';
import routes from './routes/index.js';
import { apiLimiter } from './middleware/rateLimit.js';
import { sanitizeRequest } from './middleware/sanitizeRequest.js';
import { requireCsrf } from './middleware/csrf.js';
import { errorHandler, notFound } from './middleware/errorHandler.js';
import { openapi } from './docs/openapi.js';
import { logger } from './utils/logger.js';
import { connectDb } from './config/db.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const clientDir = path.resolve(__dirname, '../../client');
const sharedDir = path.resolve(__dirname, '../../shared');

const app = express();
app.set('trust proxy', 1);
app.disable('x-powered-by');
app.set('clientDir', clientDir);

app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      scriptSrc: ["'self'"],
      styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com', 'https://cdnjs.cloudflare.com'],
      styleSrcAttr: ["'unsafe-inline'"],
      fontSrc: ["'self'", 'https://fonts.gstatic.com', 'https://cdnjs.cloudflare.com', 'data:'],
      imgSrc: ["'self'", 'data:', 'blob:'],
      connectSrc: ["'self'"],
      frameSrc: ["'none'"],
      objectSrc: ["'none'"],
      baseUri: ["'self'"],
      formAction: ["'self'"],
      upgradeInsecureRequests: config.isProd ? [] : null,
    },
  },
  crossOriginEmbedderPolicy: false,
}));

app.use(cors({ origin: config.clientOrigin, credentials: true }));
app.use(compression());
app.use(morgan(config.isProd ? 'combined' : 'dev', {
  stream: { write: (line) => logger.info(line.trim()) },
}));

app.use(express.json({
  limit: '1mb',
  verify: (req, _res, buf) => {
    req.rawBody = buf;
  },
}));
app.use(express.urlencoded({ extended: false }));
app.use(cookieParser());
app.use(sanitizeRequest);
app.use(requireCsrf);

app.get('/health', (_req, res) => {
  res.status(200).json({ ok: true });
});

app.use('/api', (req, res, next) => {
  connectDb().then(() => next()).catch(next);
});
app.use('/api/v1', apiLimiter, routes);
app.get('/api/v1/openapi.json', (_req, res) => res.json(openapi));
app.use('/api/docs', swaggerUi.serve, swaggerUi.setup(openapi, { customSiteTitle: 'CVForge API' }));

app.use('/shared', express.static(sharedDir, { maxAge: config.isProd ? '1h' : 0 }));
app.use(express.static(clientDir, { maxAge: config.isProd ? '1h' : 0, index: false }));

const pages = {
  '/': 'index.html',
  '/about': 'about.html',
  '/terms': 'terms.html',
  '/privacy': 'privacy.html',
  '/login': 'login.html',
  '/register': 'register.html',
  '/forgot-password': 'forgot-password.html',
  '/reset-password': 'reset-password.html',
  '/verify-email': 'verify-email.html',
  '/dashboard': 'dashboard.html',
  '/builder': 'builder.html',
  '/billing': 'billing.html',
  '/account': 'account.html',
  '/checkout': 'checkout.html',
  '/checkout/return': 'checkout-return.html',
  '/admin': 'admin.html',
};

for (const [route, file] of Object.entries(pages)) {
  app.get(route, (_req, res) => res.sendFile(path.join(clientDir, file)));
}
app.get('/cv/:slug', (_req, res) => res.sendFile(path.join(clientDir, 'cv.html')));

app.use(notFound);
app.use(errorHandler);

export default app;
