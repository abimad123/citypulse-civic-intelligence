/**
 * Converts a provider outcome into a persisted AiTriageResult shape + review flags (pure).
 */
import type { ComplaintCategory, TriageStatus } from '../../generated/prisma/enums.js';
import type { InferenceOutcome } from '../../integrations/ai/ai.contract.js';

export interface InterpretedTriage {
  provider: string;
  status: TriageStatus;
  isFixture: boolean;
  modelName: string | null;
  modelVersion: string | null;
  predictedCategory: ComplaintCategory | null;
  confidence: number | null;
  textCategory: ComplaintCategory | null;
  textConfidence: number | null;
  imageCategory: ComplaintCategory | null;
  imageConfidence: number | null;
  fusionScore: number | null;
  reviewRecommended: boolean;
  reviewReasons: string[];
  errorMessage: string | null;
  rawResponse: unknown;
  durationMs: number | null;
  processedAt: Date | null;
  /** True only for a validated response from a real model service. */
  isModelResult: boolean;
}

export function interpretOutcome(
  provider: string,
  o: InferenceOutcome,
  lowConfidenceThreshold: number,
): InterpretedTriage {
  const base: InterpretedTriage = {
    provider,
    status: 'PENDING',
    isFixture: false,
    modelName: null,
    modelVersion: null,
    predictedCategory: null,
    confidence: null,
    textCategory: null,
    textConfidence: null,
    imageCategory: null,
    imageConfidence: null,
    fusionScore: null,
    reviewRecommended: true,
    reviewReasons: [],
    errorMessage: null,
    rawResponse: null,
    durationMs: null,
    processedAt: null,
    isModelResult: false,
  };
  switch (o.kind) {
    case 'disabled':
      return { ...base, status: 'SKIPPED_DISABLED', reviewReasons: ['AI_DISABLED_MANUAL_REVIEW'] };
    case 'failure':
      return {
        ...base,
        status: 'FAILED',
        errorMessage: o.error.slice(0, 500),
        durationMs: o.durationMs,
        processedAt: new Date(),
        reviewReasons: ['AI_UNAVAILABLE_MANUAL_REVIEW'],
      };
    case 'fixture':
      return {
        ...base,
        status: 'FIXTURE',
        isFixture: true,
        modelName: 'dev-keyword-fixture',
        modelVersion: '1',
        predictedCategory: o.category,
        rawResponse: {
          matchedKeywords: o.matchedKeywords,
          note: 'Deterministic keyword fixture, not a model',
        },
        durationMs: o.durationMs,
        processedAt: new Date(),
        reviewReasons: ['FIXTURE_NOT_A_MODEL'],
      };
    case 'success': {
      const r = o.response;
      const reasons: string[] = [];
      if (r.confidence < lowConfidenceThreshold) reasons.push('LOW_CONFIDENCE');
      if (r.textPrediction && r.imagePrediction && r.textPrediction.category !== r.imagePrediction.category) {
        reasons.push('CONFLICTING_TEXT_IMAGE_PREDICTIONS');
      }
      if (r.predictedCategory === 'UNKNOWN') reasons.push('MODEL_PREDICTED_UNKNOWN');
      if (r.reviewRecommended) reasons.push('MODEL_REQUESTED_REVIEW');
      return {
        ...base,
        status: 'SUCCEEDED',
        modelName: r.modelName,
        modelVersion: r.modelVersion,
        predictedCategory: r.predictedCategory,
        confidence: r.confidence,
        textCategory: r.textPrediction?.category ?? null,
        textConfidence: r.textPrediction?.confidence ?? null,
        imageCategory: r.imagePrediction?.category ?? null,
        imageConfidence: r.imagePrediction?.confidence ?? null,
        fusionScore: r.fusionScore ?? null,
        reviewRecommended: reasons.length > 0,
        reviewReasons: reasons,
        rawResponse: o.raw,
        durationMs: o.durationMs,
        processedAt: r.processedAt ? new Date(r.processedAt) : new Date(),
        isModelResult: true,
      };
    }
  }
}
