import { rateLimit } from 'express-rate-limit';
import { isTest } from '../config/env.js';

// In-memory stores: correct for a single instance. Use a shared store if scaled horizontally.
const message = (msg: string) => ({ success: false, error: { code: 'RATE_LIMITED', message: msg } });

export const globalLimiter = rateLimit({
  windowMs: 60_000,
  limit: isTest ? 10_000 : 300,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: message('Too many requests, please slow down'),
});

export const authLimiter = rateLimit({
  windowMs: 15 * 60_000,
  limit: isTest ? 10_000 : 20,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: message('Too many authentication attempts, try again later'),
});

export const otpRequestLimiter = rateLimit({
  windowMs: 15 * 60_000,
  limit: isTest ? 10_000 : 5,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: message('Too many verification code requests, try again later'),
});

export const otpVerifyLimiter = rateLimit({
  windowMs: 15 * 60_000,
  limit: isTest ? 10_000 : 10,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: message('Too many verification attempts, try again later'),
});

export const contactLimiter = rateLimit({
  windowMs: 15 * 60_000,
  limit: isTest ? 10_000 : 5,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: message('Too many contact requests, try again later'),
});
