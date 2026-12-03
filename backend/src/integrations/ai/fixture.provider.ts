import {
  AI_CATEGORIES,
  type AiProvider,
  type InferenceOutcome,
  type InferenceRequest,
} from './ai.contract.js';

/**
 * DEVELOPMENT FIXTURE — NOT A MACHINE-LEARNING MODEL.
 * Deterministic keyword matching (mirrors the frontend prototype's keyword triage, including
 * common romanised Hindi/Punjabi terms). It produces NO confidence score, is persisted with
 * isFixture=true, never moves a complaint to AI_ANALYZED, and always requires human review.
 */
const KEYWORDS: Record<string, string[]> = {
  WATER_LEAKAGE: ['water', 'paani', 'pani', 'pipe', 'leak', 'pipeline', 'tap'],
  GARBAGE_ACCUMULATION: ['garbage', 'kachra', 'waste', 'dher', 'trash', 'dump', 'litter'],
  DAMAGED_STREETLIGHT: ['streetlight', 'street light', 'light', 'pole', 'bulb', 'roshni', 'dark'],
  DRAINAGE_PROBLEM: ['drain', 'sewage', 'sewer', 'clog', 'overflow', 'nali', 'gutter'],
  POTHOLE: ['pothole', 'khaddha', 'gaddha', 'crater', 'road', 'crack'],
};

export function fixtureClassify(text: string): {
  category: keyof typeof KEYWORDS | 'UNKNOWN';
  matched: string[];
} {
  const lower = text.toLowerCase();
  let best: { category: keyof typeof KEYWORDS | 'UNKNOWN'; matched: string[] } = {
    category: 'UNKNOWN',
    matched: [],
  };
  for (const [category, words] of Object.entries(KEYWORDS)) {
    const matched = words.filter((w) => lower.includes(w));
    if (matched.length > best.matched.length) best = { category, matched };
  }
  return best;
}

export class FixtureAiProvider implements AiProvider {
  readonly name = 'fixture' as const;
  async infer(req: InferenceRequest): Promise<InferenceOutcome> {
    const start = Date.now();
    const { category, matched } = fixtureClassify(req.description);
    return {
      kind: 'fixture',
      category: category as (typeof AI_CATEGORIES)[number],
      matchedKeywords: matched,
      durationMs: Date.now() - start,
    };
  }
}
