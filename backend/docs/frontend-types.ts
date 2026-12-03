/**
 * Response types for the CityPulse API, intended to be copied into the frontend
 * (e.g. src/types/api.ts). Hand-written from the backend mappers; regenerate from
 * /api/v1/openapi.json if you prefer generated types.
 */
export type RoleCode = 'CITIZEN' | 'AUTHORITY' | 'WORKER' | 'ADMIN';
export type CategoryCode =
  | 'POTHOLE'
  | 'GARBAGE_ACCUMULATION'
  | 'DAMAGED_STREETLIGHT'
  | 'WATER_LEAKAGE'
  | 'DRAINAGE_PROBLEM'
  | 'UNKNOWN';
export type PriorityCode = 'P1_CRITICAL' | 'P2_HIGH' | 'P3_MEDIUM' | 'P4_LOW';
export type StageCode =
  | 'SUBMITTED'
  | 'AI_ANALYZED'
  | 'AUTHORITY_VERIFIED'
  | 'ASSIGNED_TO_FIELD'
  | 'IN_PROGRESS'
  | 'VERIFICATION_UPLOADED'
  | 'RESOLVED'
  | 'CLOSED'
  | 'REJECTED'
  | 'REOPENED';
export type TriageStatus = 'PENDING' | 'SUCCEEDED' | 'FAILED' | 'SKIPPED_DISABLED' | 'FIXTURE';

export interface ApiSuccess<T> {
  success: true;
  data: T;
  meta?: { page: number; pageSize: number; total: number; totalPages: number };
}
export interface ApiError {
  success: false;
  error: { code: string; message: string; details?: unknown; requestId?: string };
}

export interface Tokens {
  accessToken: string;
  tokenType: 'Bearer';
  expiresIn: number;
  refreshToken: string;
  refreshTokenExpiresAt: string;
}

export interface ApiUser {
  id: string;
  name: string;
  email: string;
  role: 'citizen' | 'authority' | 'worker' | 'admin';
  roleCode: RoleCode;
  status: 'ACTIVE' | 'SUSPENDED' | 'DISABLED';
  badgeId: string;
  department?: string;
  ward?: string;
  phone?: string;
  jurisdictions: {
    municipalityId: string;
    municipality: string;
    departmentId: string | null;
    department: string | null;
    wardId: string | null;
    ward: string | null;
  }[];
  preferences?: {
    phone?: string;
    allowCallVerification: boolean;
    preferredLanguage: 'English' | 'Hindi' | 'Punjabi' | 'Malayalam' | 'Tamil' | 'Marathi' | 'Hinglish';
    state?: string;
    district?: string;
    city?: string;
    ward?: string;
    pincode?: string;
    landmark?: string;
    autoStripMetadata: boolean;
    smsWhatsappAlerts: boolean;
    inAppNotifications: boolean;
    anonymousLeaderboard: boolean;
  };
  createdAt: string;
}

export interface FrontendAuditLogEntry {
  timestamp: string;
  actor: string;
  action: 'confirm' | 'override' | 'advance' | 'revert';
  previousValue: string;
  newValue: string;
  reason: string;
}

/** Superset of the frontend CivicComplaint (confidence fields are nullable!). */
export interface ComplaintSummary {
  id: string;
  ticketNumber: string;
  title: string;
  description: string;
  category: string;
  categoryCode: CategoryCode;
  department: string;
  departmentId: string | null;
  departmentCode: string | null;
  priority: string;
  priorityCode: PriorityCode;
  stage: string;
  stageCode: StageCode;
  ward: string;
  wardId: string | null;
  city?: string;
  state?: string;
  district?: string;
  pincode?: string;
  landmark?: string;
  lat: number;
  lng: number;
  imageUrl: string;
  imageUrls: string[];
  afterImageUrl: string;
  visionConfidence: number | null;
  nlpConfidence: number | null;
  fusionScore: number | null;
  aiStatus: TriageStatus;
  triageReviewState: 'PENDING_REVIEW' | 'CONFIRMED' | 'OVERRIDDEN';
  needsReview: boolean;
  reviewReasons: string[];
  issueDuration?: 'Today' | '2–5 Days' | '1+ Week';
  nearSchoolOrHospital: boolean;
  trafficBlocked: boolean;
  openHazard: boolean;
  slaDueAt: string | null;
  slaHoursRemaining: number | null;
  isOverdue: boolean;
  metSla: boolean | null;
  createdAt: string;
  updatedAt: string;
  resolvedAt: string | null;
  closedAt: string | null;
  isMine: boolean;
  isDemoData: boolean;
  duplicateCount: number;
  auditLogs: FrontendAuditLogEntry[];
}

export interface PriorityFactor {
  key: string;
  label: string;
  points: number;
  detail: string;
}

export interface ComplaintDetail extends ComplaintSummary {
  municipality: { id: string; code: string; name: string } | null;
  reportedCategory: string | null;
  contactPhone: string | null;
  allowCallVerification: boolean;
  media: {
    id: string;
    kind: string;
    mimeType: string;
    sizeBytes: number;
    checksumSha256: string;
    metadataStripped: boolean;
    workOrderId: string | null;
    uploadedById: string;
    createdAt: string;
    url: string;
  }[];
  triage: null | {
    id: string;
    provider: string;
    status: TriageStatus;
    isFixture: boolean;
    isModelResult: boolean;
    modelName: string | null;
    modelVersion: string | null;
    predictedCategory: CategoryCode | null;
    confidence: number | null;
    textCategory: CategoryCode | null;
    textConfidence: number | null;
    imageCategory: CategoryCode | null;
    imageConfidence: number | null;
    fusionScore: number | null;
    reviewRecommended: boolean;
    reviewReasons: string[];
    errorMessage: string | null;
    durationMs: number | null;
    processedAt: string | null;
  };
  priorityRecommendation: null | {
    id: string;
    recommendedPriority: PriorityCode;
    recommendedPriorityLabel: string;
    score: number;
    factors: PriorityFactor[];
    rationale: string;
    policyVersion: string;
    reviewRequired: boolean;
    reviewReasons: string[];
    createdAt: string;
  };
  approvedPriority: PriorityCode | null;
  routing: {
    recommendedDepartment: { id: string; code: string; name: string } | null;
    finalDepartment: { id: string; code: string; name: string } | null;
    rationale: unknown;
  };
  triageReview: { state: string; reviewedBy: { id: string; name: string } | null; reviewedAt: string | null };
  workOrders: {
    id: string;
    status: string;
    worker: { id: string; name: string; badgeId: string };
    instructions: string | null;
    dueAt: string | null;
    createdAt: string;
  }[];
  duplicateCandidates: {
    id: string;
    candidate: { id: string; ticketNumber: string; stage: StageCode; category: CategoryCode };
    distanceMetres: number;
    status: string;
  }[];
  resolutionReviews: {
    id: string;
    reviewerType: 'AUTHORITY' | 'CITIZEN';
    decision: string;
    comment: string | null;
    createdAt: string;
  }[];
  availableActions: string[];
}
