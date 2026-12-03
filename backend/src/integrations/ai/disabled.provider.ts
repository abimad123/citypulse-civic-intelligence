import type { AiProvider, InferenceOutcome } from './ai.contract.js';

/** Manual-review mode: no predictions are produced. */
export class DisabledAiProvider implements AiProvider {
  readonly name = 'disabled' as const;
  async infer(): Promise<InferenceOutcome> {
    return { kind: 'disabled' };
  }
}
