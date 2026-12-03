import { Router, type Request, type Response } from 'express';
import { authenticate, principal, requireRole } from '../../middlewares/auth.js';
import { parse } from '../../middlewares/validate.js';
import { ok } from '../../utils/http.js';
import { complaintsGeoJson, geoQuerySchema, hotspotQuerySchema, hotspots } from './gis.service.js';

// GIS analysis is an authority/admin tool (frontend PORTAL_ROLE_REQUIREMENTS.map = ['authority']).
export const gisRouter = Router();
gisRouter.use(authenticate, requireRole('AUTHORITY', 'ADMIN'));
gisRouter.get('/complaints', async (req: Request, res: Response) =>
  ok(res, await complaintsGeoJson(principal(req), parse(geoQuerySchema, req.query))),
);
gisRouter.get('/hotspots', async (req: Request, res: Response) =>
  ok(res, await hotspots(principal(req), parse(hotspotQuerySchema, req.query))),
);
