import { Router } from 'express';
import { authenticate, requireRole } from '../../middlewares/auth.js';
import { authLimiter, otpRequestLimiter, otpVerifyLimiter } from '../../middlewares/rateLimits.js';
import * as c from './auth.controller.js';

export const authRouter = Router();
authRouter.post('/register', authLimiter, c.register);
authRouter.post('/register/initiate', authLimiter, otpRequestLimiter, c.registerInitiate);
authRouter.post('/register/verify', authLimiter, otpVerifyLimiter, c.registerVerify);
authRouter.post('/login', authLimiter, c.login);
authRouter.post('/forgot-password', authLimiter, otpRequestLimiter, c.forgotPassword);
authRouter.post('/reset-password', authLimiter, otpVerifyLimiter, c.resetPassword);
authRouter.post('/refresh', authLimiter, c.refresh);
authRouter.post('/logout', authenticate, c.logout);
authRouter.get('/me', authenticate, c.me);
authRouter.patch('/profile', authenticate, c.updateProfile);
authRouter.get('/staff', authenticate, requireRole('ADMIN', 'AUTHORITY'), c.staffList);
authRouter.post('/staff', authenticate, requireRole('ADMIN', 'AUTHORITY'), authLimiter, c.staffCreate);
