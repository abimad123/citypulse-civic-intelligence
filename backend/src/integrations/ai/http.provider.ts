import type { AiProvider, InferenceOutcome, InferenceRequest } from './ai.contract.js';
import { InferenceResponseSchema } from './ai.contract.js';

export interface HttpAiOptions {
  baseUrl: string;
  apiKey?: string | undefined;
  timeoutMs: number;
  maxRetries: number;
  fetchImpl?: typeof fetch;
}

const RETRYABLE_STATUS = new Set([429, 502, 503, 504]);
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** External inference service client: timeout, bounded retries, strict response validation. */
export class HttpAiProvider implements AiProvider {
  readonly name = 'http' as const;
  constructor(private readonly opts: HttpAiOptions) {}

  async infer(req: InferenceRequest): Promise<InferenceOutcome> {
    const fetchFn = this.opts.fetchImpl ?? fetch;
    const url = new URL('/v1/classify', this.opts.baseUrl).toString();
    const start = Date.now();
    let lastError = 'unknown error';
    for (let attempt = 0; attempt <= this.opts.maxRetries; attempt++) {
      if (attempt > 0) await sleep(250 * 2 ** (attempt - 1));
      try {
        const res = await fetchFn(url, {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            ...(this.opts.apiKey ? { authorization: `Bearer ${this.opts.apiKey}` } : {}),
          },
          body: JSON.stringify(req),
          signal: AbortSignal.timeout(this.opts.timeoutMs),
        });
        if (!res.ok) {
          lastError = `AI service responded with HTTP ${res.status}`;
          if (RETRYABLE_STATUS.has(res.status)) continue;
          break;
        }
        const raw: unknown = await res.json();
        const parsed = InferenceResponseSchema.safeParse(raw);
        if (!parsed.success) {
          lastError = `AI response failed validation: ${parsed.error.issues.map((i) => `${i.path.join('.')} ${i.message}`).join('; ')}`;
          break; // malformed responses are not retried
        }
        return { kind: 'success', response: parsed.data, raw, durationMs: Date.now() - start };
      } catch (err) {
        lastError =
          err instanceof Error && (err.name === 'TimeoutError' || err.name === 'AbortError')
            ? `AI request timed out after ${this.opts.timeoutMs} ms`
            : `AI request failed: ${err instanceof Error ? err.message : String(err)}`;
      }
    }
    return { kind: 'failure', error: lastError, durationMs: Date.now() - start };
  }
}
