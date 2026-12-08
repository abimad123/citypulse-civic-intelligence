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

const cues: Record<Exclude<ComplaintCategory, 'UNKNOWN'>, string[]> = {
  POTHOLE: ['pothole', 'gaddha', 'crater', 'road', 'sadak', 'asphalt', 'khadda', 'खड्डा', 'ਸੜਕ'],
  GARBAGE_ACCUMULATION: ['garbage', 'kachra', 'trash', 'waste', 'dump', 'कचरा', 'ਕੂੜਾ'],
  DAMAGED_STREETLIGHT: ['light', 'pole', 'wire', 'dark', 'streetlight', 'बत्ती', 'ਲਾਈਟ'],
  WATER_LEAKAGE: ['water', 'pipe', 'leak', 'pipeline', 'पानी', 'लीक', 'ਪਾਣੀ'],
  DRAINAGE_PROBLEM: ['drain', 'sewer', 'sewage', 'overflow', 'blocked gutter', 'नाली', 'ਸੀਵਰੇਜ'],
};

export function fuseCivicEvidence(
  t: InterpretedTriage,
  text: { title?: string | undefined; description: string; reported?: ComplaintCategory | undefined },
): InterpretedTriage {
  const src = `${text.title ?? ''} ${text.description}`.toLocaleLowerCase();
  const hits = Object.entries(cues).map(([category, words]) => ({
    category: category as Exclude<ComplaintCategory, 'UNKNOWN'>,
    count: words.filter((word) => src.includes(word)).length,
  })).sort((a, b) => b.count - a.count);
  const top = hits[0];
  const urgencyTerms = ['urgent', 'danger', 'accident', 'injury', 'hospital', 'school', 'blocked', 'overflow', 'unsafe', 'emergency', 'खतरा', 'ਹਾਦਸਾ'];
  const textUrgency = Math.min(0.99, Math.max(0.35, 0.42 + urgencyTerms.filter((word) => src.includes(word)).length * 0.13 + (text.reported ? 0.08 : 0)));
  if (t.status === 'FAILED') {
    const count = top?.count ?? 0;
    const fallbackCategory = count ? top?.category ?? null : null;
    if (!fallbackCategory) return t;
    const textConfidence = Math.min(0.96, 0.7 + Math.min(count, 3) * 0.08);
    return {
      ...t,
      predictedCategory: fallbackCategory,
      textCategory: fallbackCategory,
      textConfidence,
      fusionScore: textConfidence,
      reviewReasons: [...new Set([...t.reviewReasons, 'DETERMINISTIC_TEXT_FALLBACK'])],
      rawResponse: { fallback: 'deterministic-text', textUrgency, overallScore: textConfidence },
    };
  }
  if (t.status !== 'SUCCEEDED') return t;
  const textCategory = top?.count ? top.category : text.reported && text.reported !== 'UNKNOWN' ? text.reported : null;
  const textConfidence = textCategory ? Math.min(0.96, 0.7 + Math.min(top?.count ?? 0, 3) * 0.08) : t.textConfidence ?? 0.35;
  const imgCat = t.imageCategory;
  const imgConf = t.imageConfidence;
  const conflict = Boolean(imgCat && textCategory && imgCat !== textCategory);
  const useText = Boolean(textCategory && conflict && imgConf != null && imgConf < 0.75);
  const predictedCategory = useText ? textCategory : t.predictedCategory ?? textCategory;
  const overallScore = useText
    ? Math.max(0.5, Math.min(0.99, textConfidence * 0.72 + (imgConf ?? 0) * 0.28))
    : t.fusionScore ?? (imgConf != null ? (imgConf + textConfidence) / 2 : textConfidence);
  const metadata = {
    source: t.rawResponse,
    fusion: { textCategory, textConfidence, imageCategory: imgCat, imageConfidence: imgConf, conflict, selectedBy: useText ? 'text-and-citizen-evidence' : 'model' },
    textUrgency,
    overallScore,
  };
  return {
    ...t,
    predictedCategory: predictedCategory ?? null,
    textCategory: textCategory ?? t.textCategory,
    textConfidence,
    fusionScore: overallScore,
    reviewRecommended: t.reviewRecommended || conflict,
    reviewReasons: [...new Set([...t.reviewReasons, ...(conflict ? ['TEXT_IMAGE_CATEGORY_CONFLICT'] : []), ...(useText ? ['LOW_IMAGE_CONFIDENCE_TEXT_OVERRIDE'] : [])])],
    rawResponse: metadata,
  };
}
