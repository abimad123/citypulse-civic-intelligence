import express, { type Express } from 'express';
import helmet from 'helmet';
import cors from 'cors';
import { pinoHttp } from 'pino-http';
import swaggerUi from 'swagger-ui-express';
import { env } from './config/env.js';
import { logger } from './utils/logger.js';
import { genReqId } from './middlewares/requestId.js';
import { globalLimiter } from './middlewares/rateLimits.js';
import { errorHandler, notFoundHandler } from './middlewares/errorHandler.js';
import { apiRouter } from './routes/index.js';
import { buildOpenApiSpec } from './openapi/spec.js';

export function buildCspDirectives(secure: boolean) {
  const defaultCsp = helmet.contentSecurityPolicy.getDefaultDirectives();
  if (secure) return defaultCsp;
  const directives = { ...defaultCsp };
  delete directives['upgrade-insecure-requests'];
  return directives;
}

export function createApp(): Express {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', env.TRUST_PROXY);

  app.use(
    pinoHttp({ logger, genReqId, autoLogging: { ignore: (req) => req.url?.endsWith('/health') ?? false } }),
  );
  const httpsHelmet = helmet({
    // Media is fetched cross-origin by the frontend (<img src>) via signed URLs.
    crossOriginResourcePolicy: { policy: 'cross-origin' },
    contentSecurityPolicy: {
      useDefaults: false,
      directives: buildCspDirectives(true),
    },
  });
  const httpHelmet = helmet({
    crossOriginResourcePolicy: { policy: 'cross-origin' },
    contentSecurityPolicy: {
      useDefaults: false,
      directives: buildCspDirectives(false),
    },
  });
  app.use((req, res, next) => (req.secure ? httpsHelmet(req, res, next) : httpHelmet(req, res, next)));
  app.use(
    cors({
      origin: (origin, cb) => {
        // Non-browser clients (curl, Postman, server-to-server) send no Origin header.
        if (!origin || env.CORS_ORIGIN.includes(origin)) return cb(null, true);
        return cb(null, false);
      },
      credentials: false,
      methods: ['GET', 'POST', 'PATCH', 'PUT', 'DELETE', 'OPTIONS'],
      allowedHeaders: ['Authorization', 'Content-Type', 'Idempotency-Key', 'X-Request-Id'],
      exposedHeaders: ['X-Request-Id', 'Idempotent-Replayed', 'RateLimit', 'RateLimit-Policy'],
      maxAge: 600,
    }),
  );
  app.use(express.json({ limit: env.BODY_LIMIT }));
  app.use(express.urlencoded({ extended: false, limit: env.BODY_LIMIT }));
  app.use(globalLimiter);

  const base = `/api/${env.API_VERSION}`;
  app.get('/', (_req, res) => {
    res.json({
      success: true,
      data: { name: 'CityPulse AI backend', version: '0.1.0', api: base, docs: '/api/docs' },
    });
  });
  const spec = buildOpenApiSpec(base);
  app.get(`${base}/openapi.json`, (_req, res) => res.json(spec));
  app.use(
    '/api/docs',
    swaggerUi.serve,
    swaggerUi.setup(spec, { customSiteTitle: 'CityPulse API', customCss: '' }),
  );
  app.use(base, apiRouter);

  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
}
