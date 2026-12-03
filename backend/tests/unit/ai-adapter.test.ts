import { describe, expect, it, vi } from 'vitest';
import { HttpAiProvider } from '../../src/integrations/ai/http.provider.js';
import { FixtureAiProvider, fixtureClassify } from '../../src/integrations/ai/fixture.provider.js';
import { DisabledAiProvider } from '../../src/integrations/ai/disabled.provider.js';
import { interpretOutcome } from '../../src/modules/triage/triage.interpret.js';

const good = {
  modelName: 'citypulse-mm',
  modelVersion: '0.1.0',
  predictedCategory: 'POTHOLE',
  confidence: 0.82,
  textPrediction: { category: 'POTHOLE', confidence: 0.8 },
  imagePrediction: { category: 'POTHOLE', confidence: 0.85 },
  fusionScore: 0.83,
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
const req = { complaintReference: 'c-1', description: 'deep pothole' };

describe('HTTP AI provider', () => {
  it('validates and returns a successful response', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(json(good));
    const p = new HttpAiProvider({
      baseUrl: 'http://ai.local',
      timeoutMs: 1000,
      maxRetries: 0,
      apiKey: 'k',
      fetchImpl,
    });
    const out = await p.infer(req);
    expect(out.kind).toBe('success');
    const [url, init] = fetchImpl.mock.calls[0]!;
    expect(url).toBe('http://ai.local/v1/classify');
    expect((init as RequestInit).headers).toMatchObject({ authorization: 'Bearer k' });
  });
  it('rejects malformed responses without retrying', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(json({ ...good, confidence: 1.7 }));
    const p = new HttpAiProvider({ baseUrl: 'http://ai.local', timeoutMs: 1000, maxRetries: 2, fetchImpl });
    const out = await p.infer(req);
    expect(out).toMatchObject({ kind: 'failure' });
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });
  it('retries transient 503 then succeeds', async () => {
    const fetchImpl = vi.fn().mockResolvedValueOnce(json({}, 503)).mockResolvedValueOnce(json(good));
    const p = new HttpAiProvider({ baseUrl: 'http://ai.local', timeoutMs: 1000, maxRetries: 1, fetchImpl });
    expect((await p.infer(req)).kind).toBe('success');
    expect(fetchImpl).toHaveBeenCalledTimes(2);
  });
  it('does not retry 400 responses', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(json({}, 400));
    const p = new HttpAiProvider({ baseUrl: 'http://ai.local', timeoutMs: 1000, maxRetries: 3, fetchImpl });
    expect(await p.infer(req)).toMatchObject({ kind: 'failure', error: expect.stringContaining('400') });
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });
  it('reports timeouts as failures', async () => {
    const fetchImpl = vi
      .fn()
      .mockImplementation(
        (_u: string, init: RequestInit) =>
          new Promise((_r, reject) =>
            init.signal!.addEventListener('abort', () =>
              reject(Object.assign(new Error('t'), { name: 'TimeoutError' })),
            ),
          ),
      );
    const p = new HttpAiProvider({ baseUrl: 'http://ai.local', timeoutMs: 50, maxRetries: 0, fetchImpl });
    expect(await p.infer(req)).toMatchObject({
      kind: 'failure',
      error: expect.stringContaining('timed out'),
    });
  });
});

describe('triage interpretation', () => {
  it('flags low confidence and conflicting predictions for review', () => {
    const t = interpretOutcome(
      'http',
      {
        kind: 'success',
        response: {
          ...good,
          confidence: 0.4,
          imagePrediction: { category: 'DRAINAGE_PROBLEM', confidence: 0.6 },
        } as never,
        raw: {},
        durationMs: 12,
      },
      0.6,
    );
    expect(t.status).toBe('SUCCEEDED');
    expect(t.isModelResult).toBe(true);
    expect(t.reviewReasons).toEqual(
      expect.arrayContaining(['LOW_CONFIDENCE', 'CONFLICTING_TEXT_IMAGE_PREDICTIONS']),
    );
  });
  it('disabled and failed modes produce no predictions and require manual review', () => {
    const d = interpretOutcome('disabled', { kind: 'disabled' }, 0.6);
    expect(d).toMatchObject({
      status: 'SKIPPED_DISABLED',
      predictedCategory: null,
      confidence: null,
      isModelResult: false,
    });
    const f = interpretOutcome('http', { kind: 'failure', error: 'down', durationMs: 5 }, 0.6);
    expect(f).toMatchObject({
      status: 'FAILED',
      confidence: null,
      reviewReasons: ['AI_UNAVAILABLE_MANUAL_REVIEW'],
    });
  });
  it('fixture output is labelled, has no confidence and is never a model result', async () => {
    const out = await new FixtureAiProvider().infer({
      complaintReference: 'x',
      description: 'kachra dher near park',
    });
    const t = interpretOutcome('fixture', out, 0.6);
    expect(t).toMatchObject({
      status: 'FIXTURE',
      isFixture: true,
      predictedCategory: 'GARBAGE_ACCUMULATION',
      confidence: null,
      isModelResult: false,
    });
    expect(await new DisabledAiProvider().infer()).toEqual({ kind: 'disabled' });
  });
  it('fixture classifier is deterministic and falls back to UNKNOWN', () => {
    expect(fixtureClassify('Water pipe leak, paani everywhere').category).toBe('WATER_LEAKAGE');
    expect(fixtureClassify('something odd happened').category).toBe('UNKNOWN');
  });
});
