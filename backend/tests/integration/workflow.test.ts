/**
 * End-to-end demonstration scenario + authorization boundaries, against a real
 * PostgreSQL/PostGIS database (TEST_DATABASE_URL). Skipped when no test DB is configured.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { rm } from 'node:fs/promises';
import sharp from 'sharp';
import { createApp } from '../../src/app.js';
import { prisma } from '../../src/db/prisma.js';
import { bearer, CENTER, hasDb, login, pngBuffer, resetDb, seedReference } from './helpers.js';

const app = createApp();
const api = '/api/v1';

describe.skipIf(!hasDb)('CityPulse end-to-end workflow (PostgreSQL + PostGIS)', () => {
  let ref: Awaited<ReturnType<typeof seedReference>>;
  let citizen: string,
    citizenRefresh: string,
    citizen2: string,
    authority: string,
    sanitationOfficer: string,
    roadsWorker: string,
    sanitationWorker: string,
    admin: string;
  let complaintId: string;
  let workOrderId: string;
  let imageUrl: string;

  beforeAll(async () => {
    await resetDb();
    ref = await seedReference();
    authority = await login(app, 'officer@test.example.com');
    sanitationOfficer = await login(app, 'sanitation@test.example.com');
    roadsWorker = await login(app, 'roads.crew@test.example.com');
    sanitationWorker = await login(app, 'san.crew@test.example.com');
    admin = await login(app, 'admin@test.example.com');
  });

  afterAll(async () => {
    await rm('./uploads-test', { recursive: true, force: true });
    await prisma.$disconnect();
  });

  it('health and readiness endpoints respond', async () => {
    expect((await request(app).get('/')).status).toBe(200);
    expect((await request(app).get(`${api}/health`)).body.data.status).toBe('ok');
    const ready = await request(app).get(`${api}/ready`);
    expect(ready.status).toBe(200);
    expect(ready.body.data.checks).toMatchObject({ database: 'ok', postgis: 'ok' });
  });

  describe('authentication', () => {
    it('registers a citizen (step 1) — role cannot be injected', async () => {
      const bad = await request(app)
        .post(`${api}/auth/register`)
        .send({ name: 'Eve', email: 'eve@example.com', password: 'Passw0rd!', role: 'ADMIN' });
      expect(bad.status).toBe(400);
      const res = await request(app)
        .post(`${api}/auth/register`)
        .send({ name: 'Asha Verma', email: 'Asha@Example.com', password: 'Passw0rd!', ward: 'Model Town' });
      expect(res.status).toBe(201);
      expect(res.body.data.user).toMatchObject({
        role: 'citizen',
        roleCode: 'CITIZEN',
        email: 'asha@example.com',
      });
      expect(res.body.data.user).not.toHaveProperty('passwordHash');
      expect(
        (
          await request(app)
            .post(`${api}/auth/register`)
            .send({ name: 'Dup', email: 'asha@example.com', password: 'Passw0rd!' })
        ).status,
      ).toBe(409);
      await request(app)
        .post(`${api}/auth/register`)
        .send({ name: 'Ravi Gill', email: 'ravi@example.com', password: 'Passw0rd!' });
    });

    it('logs in (step 2) and rejects invalid credentials', async () => {
      expect(
        (
          await request(app)
            .post(`${api}/auth/login`)
            .send({ email: 'asha@example.com', password: 'wrong-pass1' })
        ).status,
      ).toBe(401);
      expect(
        (
          await request(app)
            .post(`${api}/auth/login`)
            .send({ email: 'nobody@example.com', password: 'wrong-pass1' })
        ).status,
      ).toBe(401);
      const res = await request(app)
        .post(`${api}/auth/login`)
        .send({ email: 'asha@example.com', password: 'Passw0rd!' });
      expect(res.status).toBe(200);
      citizen = res.body.data.tokens.accessToken;
      citizenRefresh = res.body.data.tokens.refreshToken;
      citizen2 = await login(app, 'ravi@example.com', 'Passw0rd!');
      const me = await request(app).get(`${api}/auth/me`).set(bearer(citizen));
      expect(me.body.data.name).toBe('Asha Verma');
      expect((await request(app).get(`${api}/auth/me`)).status).toBe(401);
      expect((await request(app).get(`${api}/auth/me`).set(bearer('garbage.token.here'))).status).toBe(401);
    });

    it('rotates refresh tokens and detects reuse', async () => {
      const first = await request(app).post(`${api}/auth/refresh`).send({ refreshToken: citizenRefresh });
      expect(first.status).toBe(200);
      const rotated = first.body.data.tokens.refreshToken as string;
      expect(rotated).not.toBe(citizenRefresh);
      // Reusing the old token revokes the whole family, including the rotated one.
      expect(
        (await request(app).post(`${api}/auth/refresh`).send({ refreshToken: citizenRefresh })).status,
      ).toBe(401);
      expect((await request(app).post(`${api}/auth/refresh`).send({ refreshToken: rotated })).status).toBe(
        401,
      );
      const stored = await prisma.refreshSession.findMany({ where: { user: { email: 'asha@example.com' } } });
      expect(stored.every((s) => s.tokenHash !== citizenRefresh && s.tokenHash.length === 64)).toBe(true);
    });

    it('logout revokes the refresh token', async () => {
      const l = await request(app)
        .post(`${api}/auth/login`)
        .send({ email: 'asha@example.com', password: 'Passw0rd!' });
      citizen = l.body.data.tokens.accessToken;
      const rt = l.body.data.tokens.refreshToken;
      expect(
        (await request(app).post(`${api}/auth/logout`).set(bearer(citizen)).send({ refreshToken: rt }))
          .status,
      ).toBe(200);
      expect((await request(app).post(`${api}/auth/refresh`).send({ refreshToken: rt })).status).toBe(401);
    });
  });

  describe('complaint submission', () => {
    it('stores a geotagged pothole complaint with photo, triage state, priority, routing and SLA (steps 3–8)', async () => {
      const photo = await sharp({ create: { width: 16, height: 16, channels: 3, background: '#333' } })
        .jpeg()
        .withMetadata({ exif: { IFD0: { Copyright: 'gps-owner' } } })
        .toBuffer();
      const res = await request(app)
        .post(`${api}/complaints`)
        .set(bearer(citizen))
        .set('Idempotency-Key', 'submit-key-0001')
        .field('description', 'Deep pothole near the market crossing, bikes are swerving')
        .field('reportedCategory', 'Pothole')
        .field('lat', String(CENTER.lat))
        .field('lng', String(CENTER.lng))
        .field('ward', 'Model Town')
        .field('trafficBlocked', 'true')
        .field('issueDuration', '2–5 Days')
        .field('contactPhone', '9876543210')
        .attach('photos', photo, 'pothole.jpg');
      expect(res.status).toBe(201);
      const c = res.body.data;
      complaintId = c.id;
      expect(c.ticketNumber).toMatch(/^TKT-\d{4}-\d{6}$/);
      expect(c).toMatchObject({
        stage: 'Submitted',
        stageCode: 'SUBMITTED',
        category: 'Pothole',
        department: 'Roads & Public Works',
        ward: 'Model Town',
        priorityCode: 'P2_HIGH',
      });
      // AI disabled → manual review path; no fabricated confidences.
      expect(c.triage).toMatchObject({ status: 'SKIPPED_DISABLED', isModelResult: false, confidence: null });
      expect([c.visionConfidence, c.nlpConfidence, c.fusionScore]).toEqual([null, null, null]);
      expect(c.reviewReasons).toEqual(
        expect.arrayContaining(['AI_DISABLED_MANUAL_REVIEW', 'CATEGORY_FROM_CITIZEN_ONLY']),
      );
      expect(c.priorityRecommendation.factors.map((f: { key: string }) => f.key)).toEqual(
        expect.arrayContaining(['category', 'trafficBlocked', 'duration']),
      );
      expect(c.priorityRecommendation.policyVersion).toBe('test-v1');
      expect(c.slaDueAt).toBeTruthy();
      expect(c.slaHoursRemaining).toBeGreaterThan(23);
      expect(c.media).toHaveLength(1);
      expect(c.media[0].metadataStripped).toBe(true);
      imageUrl = c.imageUrl;
      const row = await prisma.complaint.findUniqueOrThrow({ where: { id: complaintId } });
      expect(row.latitude).toBeCloseTo(CENTER.lat);
    });

    it('replays idempotent submissions and rejects key reuse with a different body', async () => {
      const again = await request(app)
        .post(`${api}/complaints`)
        .set(bearer(citizen))
        .set('Idempotency-Key', 'submit-key-0001')
        .field('description', 'Deep pothole near the market crossing, bikes are swerving')
        .field('reportedCategory', 'Pothole')
        .field('lat', String(CENTER.lat))
        .field('lng', String(CENTER.lng))
        .field('ward', 'Model Town')
        .field('trafficBlocked', 'true')
        .field('issueDuration', '2–5 Days')
        .field('contactPhone', '9876543210')
        .attach(
          'photos',
          await sharp({ create: { width: 16, height: 16, channels: 3, background: '#333' } })
            .jpeg()
            .withMetadata({ exif: { IFD0: { Copyright: 'gps-owner' } } })
            .toBuffer(),
          'pothole.jpg',
        );
      expect(again.status).toBe(201);
      expect(again.headers['idempotent-replayed']).toBe('true');
      expect(again.body.data.id).toBe(complaintId);
      const conflict = await request(app)
        .post(`${api}/complaints`)
        .set(bearer(citizen))
        .set('Idempotency-Key', 'submit-key-0001')
        .send({ description: 'Different complaint body here', lat: 30.9, lng: 75.85 });
      expect(conflict.status).toBe(422);
      expect(await prisma.complaint.count()).toBe(1);
    });

    it('serves the photo via signed URL without EXIF, and rejects tampered signatures', async () => {
      const img = await request(app).get(imageUrl);
      expect(img.status).toBe(200);
      expect(img.headers['content-type']).toBe('image/jpeg');
      expect((await sharp(img.body as Buffer).metadata()).exif).toBeUndefined();
      expect((await request(app).get(imageUrl.replace(/sig=[a-f0-9]{4}/, 'sig=0000'))).status).toBe(401);
    });

    it('detects nearby duplicate candidates in metres with PostGIS (candidates, not duplicates)', async () => {
      // ~55 m north of the first complaint (0.0005° latitude ≈ 55.6 m)
      const near = await request(app)
        .post(`${api}/complaints`)
        .set(bearer(citizen2))
        .send({
          description: 'Big pothole close to the market crossing',
          reportedCategory: 'POTHOLE',
          lat: CENTER.lat + 0.0005,
          lng: CENTER.lng,
        });
      expect(near.status).toBe(201);
      const nearRow = await prisma.duplicateCandidate.findFirstOrThrow({
        where: { complaintId: near.body.data.id },
      });
      expect(nearRow.candidateComplaintId).toBe(complaintId);
      expect(nearRow.distanceMetres).toBeGreaterThan(50);
      expect(nearRow.distanceMetres).toBeLessThan(60);
      expect(nearRow.status).toBe('PENDING');
      expect(
        near.body.data.priorityRecommendation.factors.some((f: { key: string }) => f.key === 'corroboration'),
      ).toBe(true);

      const check = await request(app)
        .get(`${api}/complaints/duplicate-candidates`)
        .query({ lat: CENTER.lat, lng: CENTER.lng, category: 'POTHOLE' })
        .set(bearer(citizen2));
      expect(check.body.data.candidates.length).toBe(2);
      // ~220 m away is outside the 100 m radius
      const far = await request(app)
        .get(`${api}/complaints/duplicate-candidates`)
        .query({ lat: CENTER.lat + 0.002, lng: CENTER.lng, category: 'POTHOLE' })
        .set(bearer(citizen2));
      expect(far.body.data.candidates).toHaveLength(0);
      // Different category at the same spot is not a candidate
      const other = await request(app)
        .get(`${api}/complaints/duplicate-candidates`)
        .query({ lat: CENTER.lat, lng: CENTER.lng, category: 'WATER_LEAKAGE' })
        .set(bearer(citizen2));
      expect(other.body.data.candidates).toHaveLength(0);
    });

    it('flags complaints outside every supported municipality instead of routing them', async () => {
      const res = await request(app).post(`${api}/complaints`).set(bearer(citizen2)).send({
        description: 'Garbage pile on a street in another city',
        reportedCategory: 'GARBAGE_ACCUMULATION',
        lat: 19.076,
        lng: 72.8777,
      });
      expect(res.status).toBe(201);
      expect(res.body.data.departmentId).toBeNull();
      expect(res.body.data.reviewReasons).toContain('OUTSIDE_SERVICE_AREA');
    });
  });

  describe('authorization boundaries', () => {
    it('citizens cannot see other citizens’ complaints', async () => {
      expect((await request(app).get(`${api}/complaints/${complaintId}`).set(bearer(citizen2))).status).toBe(
        404,
      );
      expect(
        (await request(app).get(`${api}/complaints/${complaintId}/timeline`).set(bearer(citizen2))).status,
      ).toBe(404);
      const list = await request(app).get(`${api}/complaints`).set(bearer(citizen2));
      expect(list.body.data.every((c: { isMine: boolean }) => c.isMine)).toBe(true);
      expect(list.body.data.some((c: { id: string }) => c.id === complaintId)).toBe(false);
    });

    it('citizens and workers cannot use authority endpoints', async () => {
      expect(
        (
          await request(app)
            .post(`${api}/complaints/${complaintId}/triage/confirm`)
            .set(bearer(citizen))
            .send({})
        ).status,
      ).toBe(403);
      expect(
        (
          await request(app)
            .post(`${api}/complaints/${complaintId}/triage/confirm`)
            .set(bearer(roadsWorker))
            .send({})
        ).status,
      ).toBe(403);
      expect((await request(app).get(`${api}/authority/dashboard`).set(bearer(citizen))).status).toBe(403);
      expect((await request(app).get(`${api}/geo/complaints`).set(bearer(roadsWorker))).status).toBe(403);
      expect(
        (await request(app).get(`${api}/complaints/${complaintId}/audit-events`).set(bearer(citizen))).status,
      ).toBe(403);
      expect((await request(app).post(`${api}/admin/users`).set(bearer(authority)).send({})).status).toBe(
        403,
      );
    });

    it('workers cannot see unassigned complaints; authorities are jurisdiction-limited', async () => {
      expect(
        (await request(app).get(`${api}/complaints/${complaintId}`).set(bearer(roadsWorker))).status,
      ).toBe(404);
      expect(
        (await request(app).get(`${api}/complaints/${complaintId}`).set(bearer(sanitationOfficer))).status,
      ).toBe(404);
      expect(
        (
          await request(app)
            .post(`${api}/complaints/${complaintId}/triage/confirm`)
            .set(bearer(sanitationOfficer))
            .send({})
        ).status,
      ).toBe(404);
      expect((await request(app).get(`${api}/complaints/${complaintId}`).set(bearer(authority))).status).toBe(
        200,
      );
    });

    it('citizens cannot submit server-controlled fields', async () => {
      const res = await request(app).post(`${api}/complaints`).set(bearer(citizen)).send({
        description: 'Pothole near the bus stop area',
        lat: 30.9,
        lng: 75.85,
        priority: 'P1_CRITICAL',
      });
      expect(res.status).toBe(400);
    });
  });

  describe('human-in-the-loop lifecycle', () => {
    it('authority reviews via the triage queue and overrides with a mandatory reason (steps 9–10)', async () => {
      const queue = await request(app).get(`${api}/authority/triage-queue`).set(bearer(authority));
      expect(queue.body.data.some((c: { id: string }) => c.id === complaintId)).toBe(true);
      expect(
        (
          await request(app)
            .post(`${api}/complaints/${complaintId}/triage/override`)
            .set(bearer(authority))
            .send({ priority: 'P1_CRITICAL' })
        ).status,
      ).toBe(400);
      const res = await request(app)
        .post(`${api}/complaints/${complaintId}/triage/override`)
        .set(bearer(authority))
        .send({ priority: 'P1 Critical', reason: 'On an ambulance route to the civil hospital' });
      expect(res.status).toBe(200);
      expect(res.body.data).toMatchObject({
        stageCode: 'AUTHORITY_VERIFIED',
        priorityCode: 'P1_CRITICAL',
        approvedPriority: 'P1_CRITICAL',
        triageReviewState: 'OVERRIDDEN',
      });
      // Original recommendation preserved separately from the approved decision.
      expect(res.body.data.priorityRecommendation.recommendedPriority).toBe('P2_HIGH');
      expect(res.body.data.slaHoursRemaining).toBeLessThanOrEqual(12);
    });

    it('returns 409 for invalid lifecycle transitions', async () => {
      const again = await request(app)
        .post(`${api}/complaints/${complaintId}/triage/confirm`)
        .set(bearer(authority))
        .send({});
      expect(again.status).toBe(409);
      expect(again.body.error.code).toBe('INVALID_TRANSITION');
      const close = await request(app)
        .post(`${api}/complaints/${complaintId}/transitions`)
        .set(bearer(authority))
        .send({ action: 'CLOSE', reason: 'closing too early' });
      expect(close.status).toBe(409);
    });

    it('assigns only an eligible worker (step 11)', async () => {
      const wrong = await request(app)
        .post(`${api}/complaints/${complaintId}/assign`)
        .set(bearer(authority))
        .send({ workerId: ref.sanitationWorker.id });
      expect(wrong.status).toBe(422);
      const res = await request(app)
        .post(`${api}/complaints/${complaintId}/assign`)
        .set(bearer(authority))
        .send({ workerId: ref.roadsWorker.id, instructions: 'Fill and compact' });
      expect(res.status).toBe(200);
      expect(res.body.data.stageCode).toBe('ASSIGNED_TO_FIELD');
      workOrderId = res.body.data.workOrders[0].id;
    });

    it('worker accepts, starts and records progress (steps 12–13); other workers are blocked', async () => {
      expect(
        (await request(app).post(`${api}/work-orders/${workOrderId}/accept`).set(bearer(sanitationWorker)))
          .status,
      ).toBe(404);
      expect(
        (await request(app).get(`${api}/work-orders/${workOrderId}`).set(bearer(sanitationWorker))).status,
      ).toBe(404);
      const list = await request(app).get(`${api}/work-orders`).set(bearer(roadsWorker));
      expect(list.body.data.map((w: { id: string }) => w.id)).toEqual([workOrderId]);
      expect(
        (await request(app).post(`${api}/work-orders/${workOrderId}/start`).set(bearer(roadsWorker))).status,
      ).toBe(409);
      expect(
        (await request(app).post(`${api}/work-orders/${workOrderId}/accept`).set(bearer(roadsWorker))).body
          .data.status,
      ).toBe('ACCEPTED');
      const started = await request(app)
        .post(`${api}/work-orders/${workOrderId}/start`)
        .set(bearer(roadsWorker));
      expect(started.body.data).toMatchObject({
        status: 'IN_PROGRESS',
        complaint: { stageCode: 'IN_PROGRESS' },
      });
      const progress = await request(app)
        .post(`${api}/work-orders/${workOrderId}/progress`)
        .set(bearer(roadsWorker))
        .field('note', 'Area coned off, before photo attached')
        .field('photoKind', 'BEFORE')
        .attach('photos', await pngBuffer(), 'before.png');
      expect(progress.status).toBe(200);
      expect(progress.body.data.media.map((m: { kind: string }) => m.kind)).toEqual(['BEFORE_PHOTO']);
      expect(
        (await request(app).get(`${api}/complaints/${complaintId}`).set(bearer(roadsWorker))).status,
      ).toBe(200);
    });

    it('requires after-repair evidence before submission (step 14)', async () => {
      const none = await request(app)
        .post(`${api}/work-orders/${workOrderId}/verification`)
        .set(bearer(roadsWorker))
        .field('notes', 'Done');
      expect(none.status).toBe(422);
      const fake = await request(app)
        .post(`${api}/work-orders/${workOrderId}/verification`)
        .set(bearer(roadsWorker))
        .field('notes', 'Done')
        .attach('evidence', Buffer.from('%PDF-1.4 not an image at all......'), 'after.png');
      expect(fake.status).toBe(415);
      const ok = await request(app)
        .post(`${api}/work-orders/${workOrderId}/verification`)
        .set(bearer(roadsWorker))
        .field('notes', 'Pothole filled and compacted')
        .attach('evidence', await pngBuffer(), 'after.png');
      expect(ok.status).toBe(200);
      expect(ok.body.data).toMatchObject({
        status: 'SUBMITTED_FOR_VERIFICATION',
        complaint: { stageCode: 'VERIFICATION_UPLOADED' },
      });
    });

    it('authority verifies; workers cannot approve (step 15)', async () => {
      expect(
        (
          await request(app)
            .post(`${api}/complaints/${complaintId}/verification-review`)
            .set(bearer(roadsWorker))
            .send({ decision: 'APPROVE' })
        ).status,
      ).toBe(403);
      const res = await request(app)
        .post(`${api}/complaints/${complaintId}/verification-review`)
        .set(bearer(authority))
        .send({ decision: 'APPROVE', comment: 'Verified' });
      expect(res.status).toBe(200);
      expect(res.body.data.stageCode).toBe('RESOLVED');
      expect(res.body.data.afterImageUrl).toContain('/media/');
    });

    it('citizen disputes → reopened → reassigned → resolved → confirmed and closed (steps 16–17)', async () => {
      expect(
        (
          await request(app)
            .post(`${api}/complaints/${complaintId}/resolution-review`)
            .set(bearer(citizen2))
            .send({ decision: 'CONFIRM' })
        ).status,
      ).toBe(404);
      expect(
        (
          await request(app)
            .post(`${api}/complaints/${complaintId}/resolution-review`)
            .set(bearer(citizen))
            .send({ decision: 'DISPUTE' })
        ).status,
      ).toBe(400);
      const disputed = await request(app)
        .post(`${api}/complaints/${complaintId}/resolution-review`)
        .set(bearer(citizen))
        .send({ decision: 'DISPUTE', comment: 'Water still pools in the patch' });
      expect(disputed.body.data.stageCode).toBe('REOPENED');
      expect(disputed.body.data.resolvedAt).toBeNull();

      const re = await request(app)
        .post(`${api}/complaints/${complaintId}/assign`)
        .set(bearer(authority))
        .send({ workerId: ref.roadsWorker.id });
      const wo2 = re.body.data.workOrders[0].id as string;
      expect(wo2).not.toBe(workOrderId);
      await request(app).post(`${api}/work-orders/${wo2}/accept`).set(bearer(roadsWorker));
      await request(app).post(`${api}/work-orders/${wo2}/start`).set(bearer(roadsWorker));
      await request(app)
        .post(`${api}/work-orders/${wo2}/verification`)
        .set(bearer(roadsWorker))
        .field('notes', 'Re-levelled')
        .attach('evidence', await pngBuffer(), 'after2.png');
      const rej = await request(app)
        .post(`${api}/complaints/${complaintId}/verification-review`)
        .set(bearer(authority))
        .send({ decision: 'REJECT', comment: 'Photo does not show the full patch' });
      expect(rej.body.data.stageCode).toBe('IN_PROGRESS');
      await request(app)
        .post(`${api}/work-orders/${wo2}/verification`)
        .set(bearer(roadsWorker))
        .field('notes', 'Full patch photographed')
        .attach('evidence', await pngBuffer(), 'after3.png');
      await request(app)
        .post(`${api}/complaints/${complaintId}/verification-review`)
        .set(bearer(authority))
        .send({ decision: 'APPROVE' });
      const closed = await request(app)
        .post(`${api}/complaints/${complaintId}/resolution-review`)
        .set(bearer(citizen))
        .send({ decision: 'CONFIRM', comment: 'Fixed now' });
      expect(closed.body.data.stageCode).toBe('CLOSED');
      expect(closed.body.data.closedAt).toBeTruthy();
      expect(closed.body.data.resolutionReviews.map((r: { decision: string }) => r.decision)).toEqual([
        'APPROVED',
        'DISPUTED',
        'REJECTED',
        'APPROVED',
        'CONFIRMED',
      ]);
    });

    it('records the full history (step 18) in an append-only audit trail', async () => {
      const audit = await request(app)
        .get(`${api}/complaints/${complaintId}/audit-events`)
        .set(bearer(authority));
      const types = audit.body.data.map((e: { eventType: string }) => e.eventType);
      expect(types).toEqual(
        expect.arrayContaining([
          'COMPLAINT_SUBMITTED',
          'MEDIA_ATTACHED',
          'AI_TRIAGE_RECORDED',
          'PRIORITY_ASSESSED',
          'ROUTING_RECOMMENDED',
          'TRIAGE_OVERRIDDEN',
          'WORKER_ASSIGNED',
          'WORK_ACCEPTED',
          'WORK_STARTED',
          'WORK_PROGRESS',
          'VERIFICATION_SUBMITTED',
          'VERIFICATION_APPROVED',
          'CITIZEN_DISPUTED',
          'VERIFICATION_REJECTED',
          'CITIZEN_CONFIRMED',
        ]),
      );
      const timeline = await request(app)
        .get(`${api}/complaints/${complaintId}/timeline`)
        .set(bearer(citizen));
      expect(timeline.body.data.length).toBeGreaterThan(10);
      expect(JSON.stringify(timeline.body.data)).not.toContain('officer');
      await expect(
        prisma.$executeRawUnsafe(`UPDATE "ComplaintEvent" SET "reason" = 'tampered'`),
      ).rejects.toThrow(/append-only/);
      await expect(prisma.$executeRawUnsafe(`DELETE FROM "ComplaintEvent"`)).rejects.toThrow(/append-only/);
    });
  });

  describe('GIS, analytics and notifications (steps 19–20)', () => {
    it('returns jurisdiction-scoped GeoJSON with bbox and radius filters', async () => {
      const all = await request(app).get(`${api}/geo/complaints`).set(bearer(authority));
      expect(all.body.data.type).toBe('FeatureCollection');
      const f = all.body.data.features.find((x: { id: string }) => x.id === complaintId);
      expect(f.geometry.coordinates[0]).toBeCloseTo(CENTER.lng);
      const bbox = await request(app)
        .get(`${api}/geo/complaints`)
        .query({ bbox: '72,18,73,20' })
        .set(bearer(authority));
      expect(bbox.body.data.features).toHaveLength(0); // the Mumbai complaint is outside this authority's jurisdiction
      const radius = await request(app)
        .get(`${api}/geo/complaints`)
        .query({ lat: CENTER.lat, lng: CENTER.lng, radiusMetres: 30 })
        .set(bearer(authority));
      expect(radius.body.data.features.map((x: { id: string }) => x.id)).toEqual([complaintId]);
      const adminAll = await request(app)
        .get(`${api}/geo/complaints`)
        .query({ bbox: '72,18,73,20' })
        .set(bearer(admin));
      expect(adminAll.body.data.features).toHaveLength(1);
      const san = await request(app).get(`${api}/geo/complaints`).set(bearer(sanitationOfficer));
      expect(san.body.data.features).toHaveLength(0);
    });

    it('computes DBSCAN hotspots on raw counts', async () => {
      const res = await request(app)
        .get(`${api}/geo/hotspots`)
        .query({ epsMetres: 100, minPoints: 2 })
        .set(bearer(authority));
      expect(res.status).toBe(200);
      expect(res.body.data.clusters[0].complaintCount).toBe(2);
      expect(res.body.data.measure).toBe('RAW_REPORTED_COMPLAINTS');
    });

    it('dashboard and analytics reflect actual database state', async () => {
      const d = (await request(app).get(`${api}/authority/dashboard`).set(bearer(authority))).body.data;
      expect(d.totals.complaints).toBe(2); // Mumbai complaint is outside jurisdiction
      expect(d.byStage).toMatchObject({ CLOSED: 1, SUBMITTED: 1 });
      expect(d.humanReview).toMatchObject({ reviewed: 1, overridden: 1, overrideRate: 1 });
      expect(d.aiInference.byStatus).toMatchObject({ SKIPPED_DISABLED: 2 });
      expect(d.sla.resolvedWithDeadline).toBe(1);
      expect(d.sla.complianceRate).toBe(1);
      const wards = (await request(app).get(`${api}/analytics/wards`).set(bearer(authority))).body.data;
      expect(wards.wards[0]).toMatchObject({ ward: 'Model Town', total: 2 });
      const exp = await request(app)
        .get(`${api}/analytics/evaluation-export`)
        .query({ format: 'csv' })
        .set(bearer(authority));
      expect(exp.headers['content-type']).toContain('text/csv');
      expect(exp.text).toContain('recommendedPriority');
      expect(exp.text).not.toContain('asha');
      const metrics = (await request(app).get(`${api}/users/me/metrics`).set(bearer(citizen))).body.data;
      expect(metrics).toMatchObject({ complaintsSubmitted: 1, resolved: 1 });
    });

    it('creates in-app notifications and supports read state', async () => {
      const list = await request(app).get(`${api}/notifications`).set(bearer(citizen));
      const types = list.body.data.map((n: { type: string }) => n.type);
      expect(types).toEqual(
        expect.arrayContaining([
          'COMPLAINT_SUBMITTED',
          'COMPLAINT_VERIFIED',
          'WORKER_ASSIGNED',
          'COMPLAINT_RESOLVED',
        ]),
      );
      const before = (await request(app).get(`${api}/notifications/unread-count`).set(bearer(citizen))).body
        .data.unread;
      await request(app).patch(`${api}/notifications/${list.body.data[0].id}/read`).set(bearer(citizen));
      expect(
        (await request(app).get(`${api}/notifications/unread-count`).set(bearer(citizen))).body.data.unread,
      ).toBe(before - 1);
      expect(
        (await request(app).patch(`${api}/notifications/${list.body.data[0].id}/read`).set(bearer(citizen2)))
          .status,
      ).toBe(404);
    });
  });

  describe('administration', () => {
    it('admin provisions staff; suspension blocks existing tokens immediately', async () => {
      const res = await request(app)
        .post(`${api}/admin/users`)
        .set(bearer(admin))
        .send({
          name: 'New Crew',
          email: 'new.crew@test.example.com',
          password: 'Crew-Passw0rd',
          role: 'WORKER',
          jurisdictions: [{ municipalityId: ref.muni.id, departmentId: ref.roads.id }],
        });
      expect(res.status).toBe(201);
      const token = await login(app, 'new.crew@test.example.com', 'Crew-Passw0rd');
      expect((await request(app).get(`${api}/work-orders`).set(bearer(token))).status).toBe(200);
      await request(app)
        .patch(`${api}/admin/users/${res.body.data.id}/status`)
        .set(bearer(admin))
        .send({ status: 'SUSPENDED' });
      expect((await request(app).get(`${api}/work-orders`).set(bearer(token))).status).toBe(403);
      expect(
        (
          await request(app)
            .post(`${api}/auth/login`)
            .send({ email: 'new.crew@test.example.com', password: 'Crew-Passw0rd' })
        ).status,
      ).toBe(403);
    });
  });

  describe('frontend HITL triage & dispatch compatibility endpoints', () => {
    it('enforces auth, reason requirement, jurisdiction, and untrusted officer identity handling', async () => {
      const created = await request(app)
        .post(`${api}/complaints`)
        .set(bearer(citizen))
        .send({
          description: 'Frontend compat pothole near Model Town market',
          reportedCategory: 'Pothole',
          lat: CENTER.lat + 0.004,
          lng: CENTER.lng,
          ward: 'Model Town',
        });
      expect(created.status).toBe(201);
      const cid = created.body.data.id as string;

      // Unauthenticated and non-staff callers blocked
      expect(
        (await request(app).patch(`${api}/complaints/${cid}/triage`).send({ decision: 'confirm' })).status,
      ).toBe(401);
      expect(
        (
          await request(app)
            .patch(`${api}/complaints/${cid}/triage`)
            .set(bearer(citizen))
            .send({ decision: 'confirm' })
        ).status,
      ).toBe(403);
      expect(
        (
          await request(app)
            .patch(`${api}/complaints/${cid}/triage`)
            .set(bearer(sanitationOfficer))
            .send({ decision: 'confirm' })
        ).status,
      ).toBe(404);

      // Tampering priority during confirm is rejected
      expect(
        (
          await request(app)
            .patch(`${api}/complaints/${cid}/triage`)
            .set(bearer(authority))
            .send({ decision: 'confirm', priority: 'P1 Critical' })
        ).status,
      ).toBe(400);

      // Override without valid reason is rejected
      expect(
        (
          await request(app).patch(`${api}/complaints/${cid}/triage`).set(bearer(authority)).send({
            decision: 'override',
            priority: 'P1 Critical',
            reasonCode: 'AI_TRIAGE_CONFIRMED',
            notes: '',
          })
        ).status,
      ).toBe(400);

      // Valid override ignores spoofed officerName/officerBadgeId and uses JWT officer
      const triaged = await request(app)
        .patch(`${api}/complaints/${cid}/triage`)
        .set(bearer(authority))
        .send({
          complaintId: cid,
          decision: 'override',
          category: 'Pothole',
          department: 'Roads & Public Works',
          priority: 'P1 Critical',
          reasonCode: 'SEVERITY_ESCALATED_SAFETY',
          notes: 'Escalated via HITL drawer',
          officerName: 'Spoofed Name',
          officerBadgeId: 'FAKE-999',
        });
      expect(triaged.status).toBe(200);
      expect(triaged.body.data.stageCode).toBe('AUTHORITY_VERIFIED');
      expect(triaged.body.data.priorityCode).toBe('P1_CRITICAL');
      expect(JSON.stringify(triaged.body.data.auditLogs)).not.toContain('Spoofed Name');
      expect(JSON.stringify(triaged.body.data.auditLogs)).not.toContain('FAKE-999');

      // Dispatch rejects wrong-department crewId and accepts eligible crewId (badgeId)
      const wrongCrew = await request(app)
        .post(`${api}/complaints/${cid}/dispatch`)
        .set(bearer(authority))
        .send({
          complaintId: cid,
          crewId: 'CREW-T2',
          officerName: 'Spoofed Name',
          officerBadgeId: 'FAKE-999',
        });
      expect(wrongCrew.status).toBe(422);

      const dispatched = await request(app)
        .post(`${api}/complaints/${cid}/dispatch`)
        .set(bearer(authority))
        .send({
          complaintId: cid,
          crewId: 'CREW-T1',
          officerName: 'Spoofed Name',
          officerBadgeId: 'FAKE-999',
        });
      expect(dispatched.status).toBe(200);
      expect(dispatched.body.data.stageCode).toBe('ASSIGNED_TO_FIELD');
      expect(dispatched.body.data.workOrders[0].worker.badgeId).toBe('CREW-T1');
      expect(JSON.stringify(dispatched.body.data.auditLogs)).not.toContain('Spoofed Name');
    });

    it('derives duplicateCount from DuplicateCandidate rows and scopes /authority/workers', async () => {
      const list = await request(app).get(`${api}/complaints`).set(bearer(authority));
      expect(list.status).toBe(200);
      const first = list.body.data.find((c: { id: string }) => c.id === complaintId);
      expect(first.duplicateCount).toBeGreaterThanOrEqual(1);

      const pref = await request(app)
        .patch(`${api}/users/me/preferences`)
        .set(bearer(citizen))
        .send({ preferredLanguage: 'Malayalam' });
      expect(pref.status).toBe(200);
      expect(pref.body.data.preferences.preferredLanguage).toBe('Malayalam');

      const sanWorkers = await request(app).get(`${api}/authority/workers`).set(bearer(sanitationOfficer));
      expect(sanWorkers.status).toBe(200);
      expect(sanWorkers.body.data.map((w: { badgeId: string }) => w.badgeId)).toEqual(['CREW-T2']);
      expect(sanWorkers.body.data[0]).not.toHaveProperty('email');

      expect((await request(app).get(`${api}/authority/workers`).set(bearer(citizen))).status).toBe(403);
      expect(
        (
          await request(app)
            .get(`${api}/authority/workers`)
            .query({ complaintId })
            .set(bearer(sanitationOfficer))
        ).status,
      ).toBe(404);
      const eligible = await request(app)
        .get(`${api}/authority/workers`)
        .query({ complaintId })
        .set(bearer(authority));
      expect(eligible.status).toBe(200);
      expect(eligible.body.data.map((w: { badgeId: string }) => w.badgeId)).toEqual(['CREW-T1']);
    });
  });
});
