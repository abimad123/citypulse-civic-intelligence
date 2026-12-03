/**
 * Inference contract between the CityPulse backend and the external AI service built by
 * the AI/ML teammate. See docs/ai-integration.md for the full specification.
 */
import { z } from 'zod';

export const AI_CATEGORIES = [
  'POTHOLE',
  'GARBAGE_ACCUMULATION',
  'DAMAGED_STREETLIGHT',
  'WATER_LEAKAGE',
  'DRAINAGE_PROBLEM',
  'UNKNOWN',
] as const;

const category = z.enum(AI_CATEGORIES);
const prob = z.number().min(0).max(1);

export interface InferenceRequest {
  complaintReference: string;
  description: string;
  language?: string | undefined;
  /** Optional approved image payload (already EXIF-stripped by the backend). */
  image?: { mimeType: string; base64: string } | undefined;
}

export const InferenceResponseSchema = z.object({
  modelName: z.string().min(1).max(100),
  modelVersion: z.string().min(1).max(50),
  predictedCategory: category,
  confidence: prob,
  textPrediction: z.object({ category, confidence: prob }).nullish(),
  imagePrediction: z.object({ category, confidence: prob }).nullish(),
  fusionScore: prob.nullish(),
  reviewRecommended: z.boolean().optional(),
  processedAt: z.string().datetime({ offset: true }).optional(),
});
export type InferenceResponse = z.infer<typeof InferenceResponseSchema>;

export type InferenceOutcome =
  | { kind: 'success'; response: InferenceResponse; raw: unknown; durationMs: number }
  | {
      kind: 'fixture';
      category: (typeof AI_CATEGORIES)[number];
      matchedKeywords: string[];
      durationMs: number;
    }
  | { kind: 'disabled' }
  | { kind: 'failure'; error: string; durationMs: number };

export interface AiProvider {
  readonly name: 'disabled' | 'fixture' | 'http';
  infer(req: InferenceRequest): Promise<InferenceOutcome>;
}
