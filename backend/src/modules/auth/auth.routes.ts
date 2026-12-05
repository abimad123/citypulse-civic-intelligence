import { Router } from 'express';
import { authenticate } from '../../middlewares/auth.js';
import { authLimiter } from '../../middlewares/rateLimits.js';
import * as c from './auth.controller.js';

export const authRouter = Router();
authRouter.post('/register', authLimiter, c.register);
authRouter.post('/register/initiate', authLimiter, c.registerInitiate);
authRouter.post('/register/verify', authLimiter, c.registerVerify);
authRouter.post('/login', authLimiter, c.login);
authRouter.post('/forgot-password', authLimiter, c.forgotPassword);
authRouter.post('/reset-password', authLimiter, c.resetPassword);
authRouter.post('/refresh', authLimiter, c.refresh);
authRouter.post('/logout', authenticate, c.logout);
authRouter.get('/me', authenticate, c.me);
