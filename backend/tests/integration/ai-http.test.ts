/** AI_PROVIDER=http path with a stubbed inference service (no real model involved). */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp } from '../../src/app.js';
import { prisma } from '../../src/db/prisma.js';
import { setAiProvider } from '../../src/integrations/ai/index.js';
import { DisabledAiProvider } from '../../src/integrations/ai/disabled.provider.js';
import { HttpAiProvider } from '../../src/integrations/ai/http.provider.js';
import { bearer, CENTER, hasDb, resetDb, seedReference } from './helpers.js';

const app = createApp();

describe.skipIf(!hasDb)('external AI service integration (stubbed HTTP)', () => {
  let token: string;
  beforeAll(async () => {
    await resetDb();
    await seedReference();
    const r = await request(app)
      .post('/api/v1/auth/register')
      .send({ name: 'AI Tester', email: 'ai@example.com', password: 'Passw0rd!' });
    token = r.body.data.tokens.accessToken;
  });
  afterAll(async () => {
    setAiProvider(new DisabledAiProvider());
    await prisma.$disconnect();
  });

  const stub = (body: unknown, status = 200) =>
    new HttpAiProvider({
      baseUrl: 'http://ai.test',
      timeoutMs: 500,
      maxRetries: 0,
      fetchImpl: async () =>
        new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } }),
    });

  it('a valid model response moves the complaint to AI_ANALYZED and records model version', async () => {
    setAiProvider(
      stub({
        modelName: 'stub-model',
        modelVersion: '0.0.1',
        predictedCategory: 'GARBAGE_ACCUMULATION',
        confidence: 0.9,
        textPrediction: { category: 'GARBAGE_ACCUMULATION', confidence: 0.9 },
        fusionScore: 0.9,
      }),
    );
    const res = await request(app)
      .post('/api/v1/complaints')
      .set(bearer(token))
      .send({ description: 'Pile of waste next to the park gate', lat: CENTER.lat, lng: CENTER.lng });
    expect(res.status).toBe(201);
    expect(res.body.data).toMatchObject({
      stageCode: 'AI_ANALYZED',
      categoryCode: 'GARBAGE_ACCUMULATION',
      nlpConfidence: 0.9,
      fusionScore: 0.9,
      department: 'Sanitation & Solid Waste',
    });
    expect(res.body.data.triage).toMatchObject({
      status: 'SUCCEEDED',
      modelName: 'stub-model',
      modelVersion: '0.0.1',
      isModelResult: true,
    });
    expect(res.body.data.visionConfidence).toBeNull();
  });

  it('low confidence is flagged for review without lowering priority', async () => {
    setAiProvider(
      stub({ modelName: 'stub-model', modelVersion: '0.0.1', predictedCategory: 'POTHOLE', confidence: 0.3 }),
    );
    const res = await request(app)
      .post('/api/v1/complaints')
      .set(bearer(token))
      .send({
        description: 'Something wrong with the road surface',
        lat: CENTER.lat + 0.01,
        lng: CENTER.lng,
        openHazard: true,
      });
    expect(res.body.data.priorityCode).toBe('P1_CRITICAL');
    expect(res.body.data.reviewReasons).toEqual(
      expect.arrayContaining(['LOW_CONFIDENCE', 'LOW_CLASSIFICATION_CONFIDENCE']),
    );
  });

  it('service failure keeps the complaint usable via manual review', async () => {
    setAiProvider(stub({ error: 'boom' }, 500));
    const res = await request(app)
      .post('/api/v1/complaints')
      .set(bearer(token))
      .send({
        description: 'Overflowing drain on the corner',
        reportedCategory: 'DRAINAGE_PROBLEM',
        lat: CENTER.lat - 0.01,
        lng: CENTER.lng,
      });
    expect(res.status).toBe(201);
    expect(res.body.data).toMatchObject({ stageCode: 'SUBMITTED', aiStatus: 'FAILED', nlpConfidence: null });
    expect(res.body.data.reviewReasons).toContain('AI_UNAVAILABLE_MANUAL_REVIEW');
  });
});
