import { Router } from 'express';
import { authenticate } from '../../middlewares/auth.js';
import { authLimiter } from '../../middlewares/rateLimits.js';
import * as c from './auth.controller.js';

export const authRouter = Router();
authRouter.post('/register', authLimiter, c.register);
authRouter.post('/login', authLimiter, c.login);
authRouter.post('/refresh', authLimiter, c.refresh);
authRouter.post('/logout', authenticate, c.logout);
authRouter.get('/me', authenticate, c.me);
