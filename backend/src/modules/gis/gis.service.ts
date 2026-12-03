import { z } from 'zod';
import { prisma } from '../../db/prisma.js';
import type { Prisma } from '../../generated/prisma/client.js';
import { CATEGORY_LABELS, PRIORITY_LABELS, STAGE_LABELS } from '../../domain/labels.js';
import type { AuthPrincipal } from '../../types/auth.js';
import { badRequest } from '../../utils/errors.js';
import { accessSubject, complaintScopeWhere } from '../access/access.service.js';
import { categoryInput, priorityInput, stageInput } from '../complaints/complaint.schemas.js';
import { dbscanClusters, idsWithinRadius } from '../complaints/geo.repository.js';
import { slaState } from '../sla/sla.policy.js';

const csv = <T extends z.ZodTypeAny>(item: T) =>
  z.preprocess(
    (v) =>
      typeof v === 'string'
        ? v
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean)
        : v,
    z.array(item),
  );

export const geoQuerySchema = z
  .object({
    bbox: z
      .string()
      .optional()
      .transform((v, ctx) => {
        if (!v) return undefined;
        const n = v.split(',').map(Number);
        const [minLng, minLat, maxLng, maxLat] = n as [number, number, number, number];
        if (
          n.length !== 4 ||
          n.some((x) => !Number.isFinite(x)) ||
          minLng >= maxLng ||
          minLat >= maxLat ||
          minLat < -90 ||
          maxLat > 90 ||
          minLng < -180 ||
          maxLng > 180
        ) {
          ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'bbox must be minLng,minLat,maxLng,maxLat' });
          return z.NEVER;
        }
        return { minLng, minLat, maxLng, maxLat };
      }),
    lat: z.coerce.number().min(-90).max(90).optional(),
    lng: z.coerce.number().min(-180).max(180).optional(),
    radiusMetres: z.coerce.number().min(1).max(50_000).optional(),
    category: csv(categoryInput).optional(),
    priority: csv(priorityInput).optional(),
    stage: csv(stageInput).optional(),
    wardId: z.string().uuid().optional(),
    from: z.coerce.date().optional(),
    to: z.coerce.date().optional(),
    limit: z.coerce.number().int().min(1).max(5000).default(2000),
  })
  .strict();
export type GeoQuery = z.infer<typeof geoQuerySchema>;

export const hotspotQuerySchema = z
  .object({
    epsMetres: z.coerce.number().min(10).max(5000).default(200),
    minPoints: z.coerce.number().int().min(2).max(100).default(3),
    category: csv(categoryInput).optional(),
    stage: csv(stageInput).optional(),
    from: z.coerce.date().optional(),
    to: z.coerce.date().optional(),
  })
  .strict();

async function scopedWhere(p: AuthPrincipal, q: Partial<GeoQuery>): Promise<Prisma.ComplaintWhereInput> {
  const and: Prisma.ComplaintWhereInput[] = [complaintScopeWhere(await accessSubject(p))];
  if (q.bbox)
    and.push({
      latitude: { gte: q.bbox.minLat, lte: q.bbox.maxLat },
      longitude: { gte: q.bbox.minLng, lte: q.bbox.maxLng },
    });
  const radiusParts = [q.lat, q.lng, q.radiusMetres].filter((x) => x !== undefined).length;
  if (radiusParts > 0 && radiusParts < 3)
    throw badRequest('lat, lng and radiusMetres must be provided together');
  if (radiusParts === 3) and.push({ id: { in: await idsWithinRadius(q.lat!, q.lng!, q.radiusMetres!) } });
  if (q.category?.length) and.push({ category: { in: q.category } });
  if (q.priority?.length) and.push({ priority: { in: q.priority } });
  if (q.stage?.length) and.push({ stage: { in: q.stage } });
  if (q.wardId) and.push({ wardId: q.wardId });
  if (q.from) and.push({ submittedAt: { gte: q.from } });
  if (q.to) and.push({ submittedAt: { lte: q.to } });
  return { AND: and };
}

/** GeoJSON FeatureCollection (RFC 7946: coordinates are [longitude, latitude]). */
export async function complaintsGeoJson(p: AuthPrincipal, q: GeoQuery) {
  const rows = await prisma.complaint.findMany({
    where: await scopedWhere(p, q),
    take: q.limit,
    orderBy: { submittedAt: 'desc' },
    select: {
      id: true,
      ticketNumber: true,
      title: true,
      category: true,
      priority: true,
      stage: true,
      latitude: true,
      longitude: true,
      wardName: true,
      submittedAt: true,
      slaDueAt: true,
      resolvedAt: true,
      department: { select: { name: true } },
    },
  });
  return {
    type: 'FeatureCollection' as const,
    features: rows.map((r) => ({
      type: 'Feature' as const,
      id: r.id,
      geometry: { type: 'Point' as const, coordinates: [r.longitude, r.latitude] },
      properties: {
        ticketNumber: r.ticketNumber,
        title: r.title,
        category: CATEGORY_LABELS[r.category],
        categoryCode: r.category,
        priority: PRIORITY_LABELS[r.priority],
        priorityCode: r.priority,
        stage: STAGE_LABELS[r.stage],
        stageCode: r.stage,
        ward: r.wardName,
        department: r.department?.name ?? null,
        submittedAt: r.submittedAt.toISOString(),
        ...slaState(r.slaDueAt, r.resolvedAt),
      },
    })),
    meta: { count: rows.length, limit: q.limit, measure: 'RAW_REPORTED_COMPLAINTS' },
  };
}

export async function hotspots(p: AuthPrincipal, q: z.infer<typeof hotspotQuerySchema>) {
  const ids = (
    await prisma.complaint.findMany({ where: await scopedWhere(p, q), select: { id: true }, take: 10_000 })
  ).map((r) => r.id);
  const rows = await dbscanClusters(ids, q.epsMetres, q.minPoints);
  const clusters = new Map<number, typeof rows>();
  let noise = 0;
  for (const r of rows) {
    if (r.cluster === null) noise++;
    else clusters.set(r.cluster, [...(clusters.get(r.cluster) ?? []), r]);
  }
  const result = [...clusters.entries()]
    .map(([clusterId, pts]) => {
      const byCategory: Record<string, number> = {};
      for (const pt of pts) byCategory[pt.category] = (byCategory[pt.category] ?? 0) + 1;
      return {
        clusterId,
        complaintCount: pts.length,
        centroid: {
          lat: pts.reduce((s, x) => s + x.latitude, 0) / pts.length,
          lng: pts.reduce((s, x) => s + x.longitude, 0) / pts.length,
        },
        byCategory,
      };
    })
    .sort((a, b) => b.complaintCount - a.complaintCount);
  return {
    method: 'PostGIS ST_ClusterDBSCAN (Web Mercator, eps scaled by 1/cos(mean latitude))',
    parameters: { epsMetres: q.epsMetres, minPoints: q.minPoints },
    pointsConsidered: rows.length,
    unclusteredPoints: noise,
    clusters: result,
    measure: 'RAW_REPORTED_COMPLAINTS',
    caveat:
      'Clusters show where complaints were REPORTED, not where infrastructure failures are most frequent. Reporting rates vary with population, smartphone access and awareness; no population or exposure normalisation is applied.',
  };
}
