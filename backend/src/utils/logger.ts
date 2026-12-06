import { pino } from 'pino';
import { env, isProduction, isTest } from '../config/env.js';

export const logger = pino({
  level: isTest ? 'silent' : env.LOG_LEVEL,
  redact: {
    paths: [
      'req.headers.authorization',
      'req.headers.cookie',
      'req.headers["x-api-key"]',
      'res.headers["set-cookie"]',
      '*.password',
      '*.newPassword',
      ...(isProduction ? ['*.otp', '*.code'] : []),
      '*.codeHash',
      '*.passwordHash',
      '*.refreshToken',
      '*.accessToken',
      '*.token',
      '*.apiKey',
      '*.RESEND_API_KEY',
      '*.SUPABASE_SERVICE_ROLE_KEY',
      '*.JWT_ACCESS_SECRET',
      '*.JWT_REFRESH_SECRET',
      '*.DATABASE_URL',
      '*.DIRECT_DATABASE_URL',
      '*.authorization',
      '*.email',
      '*.phone',
      '*.latitude',
      '*.longitude',
      '*.signupLatitude',
      '*.signupLongitude',
      ...(isProduction ? ['*.to'] : []),
    ],
    censor: '[REDACTED]',
  },
  ...(env.NODE_ENV === 'development'
    ? { transport: { target: 'pino-pretty', options: { colorize: true, translateTime: 'SYS:HH:MM:ss' } } }
    : {}),
});
