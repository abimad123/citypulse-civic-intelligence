/**
 * PostGIS queries. All values are bound parameters via Prisma.sql tagged templates
 * (never string interpolation). The point expression matches the GIST expression index
 * created in migration 20261201000100 so the index can be used.
 */
import { Prisma } from '../../generated/prisma/client.js';
import type { ComplaintCategory, ComplaintStage } from '../../generated/prisma/enums.js';
import type { Tx } from '../../db/prisma.js';
import { prisma } from '../../db/prisma.js';

const complaintPoint = Prisma.sql`ST_SetSRID(ST_MakePoint(c."longitude", c."latitude"), 4326)::geography`;
const pointOf = (lat: number, lng: number) =>
  Prisma.sql`ST_SetSRID(ST_MakePoint(${lng}::float8, ${lat}::float8), 4326)::geography`;

export async function findMunicipalityForPoint(
  tx: Tx,
  lat: number,
  lng: number,
): Promise<{ id: string; name: string } | null> {
  const rows = await tx.$queryRaw<{ id: string; name: string }[]>`
    SELECT m."id", m."name"
    FROM "Municipality" m
    WHERE m."isActive" = true
      AND ST_DWithin(
        ST_SetSRID(ST_MakePoint(m."centerLongitude", m."centerLatitude"), 4326)::geography,
        ${pointOf(lat, lng)},
        m."serviceRadiusMetres")
    ORDER BY ST_Distance(
      ST_SetSRID(ST_MakePoint(m."centerLongitude", m."centerLatitude"), 4326)::geography, ${pointOf(lat, lng)})
    LIMIT 1`;
  return rows[0] ?? null;
}

export async function findWard(
  tx: Tx,
  municipalityId: string,
  wardName: string | undefined,
  lat: number,
  lng: number,
): Promise<{ id: string; name: string } | null> {
  if (wardName) {
    const byName = await tx.ward.findFirst({
      where: { municipalityId, isActive: true, name: { equals: wardName.trim(), mode: 'insensitive' } },
      select: { id: true, name: true },
    });
    if (byName) return byName;
  }
  // Fallback: nearest ward centre within 3 km (approximation until ward polygons are loaded).
  const rows = await tx.$queryRaw<{ id: string; name: string }[]>`
    SELECT w."id", w."name"
    FROM "Ward" w
    WHERE w."municipalityId" = ${municipalityId}::uuid AND w."isActive" = true
      AND w."centerLatitude" IS NOT NULL AND w."centerLongitude" IS NOT NULL
      AND ST_DWithin(ST_SetSRID(ST_MakePoint(w."centerLongitude", w."centerLatitude"), 4326)::geography, ${pointOf(lat, lng)}, 3000)
    ORDER BY ST_Distance(ST_SetSRID(ST_MakePoint(w."centerLongitude", w."centerLatitude"), 4326)::geography, ${pointOf(lat, lng)})
    LIMIT 1`;
  return rows[0] ?? null;
}

export interface NearbyRow {
  id: string;
  reporterId: string;
  ticketNumber: string;
  category: ComplaintCategory;
  stage: ComplaintStage;
  submittedAt: Date;
  distanceMetres: number;
}

/** Unresolved complaints within `radiusMetres` (true geodesic metres), newest window only. */
export async function findNearbyOpen(
  db: Tx | typeof prisma,
  args: {
    lat: number;
    lng: number;
    radiusMetres: number;
    sinceDays?: number | undefined;
    category?: ComplaintCategory | undefined;
    excludeId?: string | undefined;
    openStages: ComplaintStage[];
    limit?: number;
  },
): Promise<NearbyRow[]> {
  const since = args.sinceDays === undefined ? null : new Date(Date.now() - args.sinceDays * 86_400_000);
  const stages = Prisma.join(args.openStages.map((s) => Prisma.sql`${s}::"ComplaintStage"`));
  return db.$queryRaw<NearbyRow[]>`
    SELECT c."id", c."reporterId", c."ticketNumber", c."category", c."stage", c."submittedAt",
           ST_Distance(${complaintPoint}, ${pointOf(args.lat, args.lng)}) AS "distanceMetres"
    FROM "Complaint" c
    WHERE ST_DWithin(${complaintPoint}, ${pointOf(args.lat, args.lng)}, ${args.radiusMetres}::float8)
      AND c."stage" IN (${stages})
      ${since ? Prisma.sql`AND c."submittedAt" >= ${since}` : Prisma.empty}
      ${args.category ? Prisma.sql`AND c."category" = ${args.category}::"ComplaintCategory"` : Prisma.empty}
      ${args.excludeId ? Prisma.sql`AND c."id" <> ${args.excludeId}::uuid` : Prisma.empty}
    ORDER BY "distanceMetres" ASC
    LIMIT ${args.limit ?? 20}`;
}

/** Ids within radius of a point (used for GIS "near" filtering). */
export async function idsWithinRadius(lat: number, lng: number, radiusMetres: number): Promise<string[]> {
  const rows = await prisma.$queryRaw<{ id: string }[]>`
    SELECT c."id" FROM "Complaint" c
    WHERE ST_DWithin(${complaintPoint}, ${pointOf(lat, lng)}, ${radiusMetres}::float8)`;
  return rows.map((r) => r.id);
}

export interface ClusterRow {
  cluster: number | null;
  id: string;
  latitude: number;
  longitude: number;
  category: ComplaintCategory;
}

/**
 * DBSCAN clustering in a metric projection (Web Mercator, with eps scaled by 1/cos(lat) so
 * that eps is approximately in ground metres at the data's mean latitude).
 */
export async function dbscanClusters(
  ids: string[],
  epsMetres: number,
  minPoints: number,
): Promise<ClusterRow[]> {
  if (ids.length === 0) return [];
  return prisma.$queryRaw<ClusterRow[]>`
    WITH pts AS (
      SELECT c."id", c."latitude", c."longitude", c."category",
             ST_Transform(ST_SetSRID(ST_MakePoint(c."longitude", c."latitude"), 4326), 3857) AS g
      FROM "Complaint" c WHERE c."id" = ANY(${ids}::uuid[])
    ), scale AS (SELECT 1.0 / GREATEST(cos(radians(avg("latitude"))), 0.01) AS k FROM pts)
    SELECT ST_ClusterDBSCAN(pts.g, eps := ${epsMetres}::float8 * scale.k, minpoints := ${minPoints}::int) OVER () AS "cluster",
           pts."id", pts."latitude", pts."longitude", pts."category"
    FROM pts, scale`;
}
