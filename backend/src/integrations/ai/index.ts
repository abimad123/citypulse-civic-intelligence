import { env } from '../../config/env.js';
import type { AiProvider } from './ai.contract.js';
import { DisabledAiProvider } from './disabled.provider.js';
import { FixtureAiProvider } from './fixture.provider.js';
import { HttpAiProvider } from './http.provider.js';

export function createAiProvider(): AiProvider {
  switch (env.AI_PROVIDER) {
    case 'fixture':
      return new FixtureAiProvider();
    case 'http':
      return new HttpAiProvider({
        baseUrl: env.AI_SERVICE_URL!,
        apiKey: env.AI_SERVICE_API_KEY,
        timeoutMs: env.AI_REQUEST_TIMEOUT_MS,
        maxRetries: env.AI_MAX_RETRIES,
      });
    default:
      return new DisabledAiProvider();
  }
}

let current: AiProvider = createAiProvider();
export const aiProvider = (): AiProvider => current;
/** Test seam: replace the provider (e.g. with a stubbed HTTP provider). */
export const setAiProvider = (p: AiProvider): void => {
  current = p;
};
export type { AiProvider } from './ai.contract.js';
