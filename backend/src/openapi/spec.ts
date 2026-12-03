/**
 * OpenAPI 3.1 document for the IMPLEMENTED endpoints only. Built from a route table so
 * each operation gets consistent security, error responses and envelope schemas.
 */
type Json = Record<string, unknown>;
type Method = 'get' | 'post' | 'patch' | 'delete';

interface Op {
  method: Method;
  path: string;
  tag: string;
  summary: string;
  roles?: string[] | 'public';
  body?: string | { multipart: Json };
  query?: [name: string, schema: Json, description?: string][];
  response?: string;
  status?: number;
  description?: string;
  example?: Json;
  errors?: number[];
}

const ref = (name: string) => ({ $ref: `#/components/schemas/${name}` });
const str = (extra: Json = {}) => ({ type: 'string', ...extra });
const uuid = str({ format: 'uuid' });
const bool = { type: 'boolean' };
const num = { type: 'number' };
const int = { type: 'integer' };
const arr = (items: Json) => ({ type: 'array', items });
const obj = (properties: Json, required: string[] = []) => ({
  type: 'object',
  properties,
  required,
  additionalProperties: false,
});
const enm = (values: string[]) => ({ type: 'string', enum: values });

const CATEGORY = enm([
  'POTHOLE',
  'GARBAGE_ACCUMULATION',
  'DAMAGED_STREETLIGHT',
  'WATER_LEAKAGE',
  'DRAINAGE_PROBLEM',
  'UNKNOWN',
]);
const PRIORITY = enm(['P1_CRITICAL', 'P2_HIGH', 'P3_MEDIUM', 'P4_LOW']);
const STAGE = enm([
  'SUBMITTED',
  'AI_ANALYZED',
  'AUTHORITY_VERIFIED',
  'ASSIGNED_TO_FIELD',
  'IN_PROGRESS',
  'VERIFICATION_UPLOADED',
  'RESOLVED',
  'CLOSED',
  'REJECTED',
  'REOPENED',
]);
const page: Op['query'] = [
  ['page', { ...int, minimum: 1, default: 1 }],
  ['pageSize', { ...int, minimum: 1, maximum: 100, default: 20 }],
];

const schemas: Json = {
  ErrorEnvelope: obj(
    {
      success: { const: false },
      error: obj({ code: str(), message: str(), details: {}, requestId: str() }, ['code', 'message']),
    },
    ['success', 'error'],
  ),
  PageMeta: obj({ page: int, pageSize: int, total: int, totalPages: int }),
  Tokens: obj({
    accessToken: str(),
    tokenType: str({ const: 'Bearer' }),
    expiresIn: int,
    refreshToken: str(),
    refreshTokenExpiresAt: str({ format: 'date-time' }),
  }),
  AuthUser: {
    type: 'object',
    description:
      'Frontend-compatible AuthUser (role is lowercase: citizen|authority|worker|admin) plus roleCode/status.',
    properties: {
      id: uuid,
      name: str(),
      email: str(),
      role: enm(['citizen', 'authority', 'worker', 'admin']),
      roleCode: enm(['CITIZEN', 'AUTHORITY', 'WORKER', 'ADMIN']),
      status: str(),
      badgeId: str(),
      department: str(),
      ward: str(),
      phone: str(),
      preferences: { type: 'object' },
      jurisdictions: arr({ type: 'object' }),
    },
  },
  AuthResult: obj({ user: ref('AuthUser'), tokens: ref('Tokens') }),
  RegisterRequest: obj(
    {
      name: str({ minLength: 2 }),
      email: str({ format: 'email' }),
      password: str({ minLength: 8, description: 'Must contain a letter and a digit' }),
      ward: str(),
      phone: str({ pattern: '^[6-9]\\d{9}$' }),
    },
    ['name', 'email', 'password'],
  ),
  LoginRequest: obj({ email: str({ format: 'email' }), password: str() }, ['email', 'password']),
  RefreshRequest: obj({ refreshToken: str() }, ['refreshToken']),
  LogoutRequest: obj({ refreshToken: str(), allSessions: bool }),
  ComplaintSummary: {
    type: 'object',
    description:
      'Frontend-compatible CivicComplaint plus codes. visionConfidence/nlpConfidence/fusionScore are null unless produced by a real model service.',
    properties: {
      id: uuid,
      ticketNumber: str(),
      title: str(),
      description: str(),
      category: str(),
      categoryCode: CATEGORY,
      department: str(),
      departmentId: { ...uuid, nullable: true },
      priority: str(),
      priorityCode: PRIORITY,
      stage: str(),
      stageCode: STAGE,
      ward: str(),
      lat: num,
      lng: num,
      imageUrl: str(),
      imageUrls: arr(str()),
      afterImageUrl: str(),
      visionConfidence: { type: ['number', 'null'] },
      nlpConfidence: { type: ['number', 'null'] },
      fusionScore: { type: ['number', 'null'] },
      aiStatus: str(),
      needsReview: bool,
      reviewReasons: arr(str()),
      slaDueAt: str({ format: 'date-time' }),
      slaHoursRemaining: { type: ['number', 'null'] },
      isOverdue: bool,
      duplicateCount: {
        ...int,
        description:
          'Count of non-dismissed (PENDING or CONFIRMED_DUPLICATE) DuplicateCandidate links within 100 m',
      },
      createdAt: str({ format: 'date-time' }),
      auditLogs: arr({ type: 'object' }),
    },
  },
  ComplaintDetail: {
    allOf: [ref('ComplaintSummary')],
    description:
      'Adds media (signed URLs), triage, priorityRecommendation (factors + rationale), routing, workOrders, duplicateCandidates, resolutionReviews, availableActions.',
  },
  CreateComplaint: obj(
    {
      description: str({ minLength: 10, maxLength: 4000 }),
      title: str(),
      reportedCategory: { ...CATEGORY, description: 'Code or frontend label; a hint only' },
      lat: num,
      lng: num,
      latitude: num,
      longitude: num,
      state: str(),
      district: str(),
      city: str(),
      ward: str(),
      pincode: str({ pattern: '^[1-9]\\d{5}$' }),
      landmark: str(),
      issueDuration: {
        description: 'TODAY | TWO_TO_FIVE_DAYS | OVER_A_WEEK or frontend labels',
        type: 'string',
      },
      nearSchoolOrHospital: bool,
      trafficBlocked: bool,
      openHazard: bool,
      contactPhone: str(),
      allowCallVerification: bool,
      language: str(),
      photos: arr(str({ format: 'binary' })),
      audio: str({ format: 'binary' }),
    },
    ['description'],
  ),
  OverrideTriage: obj(
    { category: CATEGORY, priority: PRIORITY, departmentId: uuid, reason: str({ minLength: 5 }) },
    ['reason'],
  ),
  ConfirmTriage: obj({ note: str() }),
  HitlTriage: obj(
    {
      complaintId: uuid,
      decision: enm(['confirm', 'override']),
      category: { ...CATEGORY, description: 'Code or frontend label' },
      department: str({ description: 'Department name or code' }),
      departmentId: uuid,
      priority: { ...PRIORITY, description: 'Code or frontend label' },
      reasonCode: str(),
      notes: str(),
      reason: str(),
      officerName: str({ description: 'Ignored for security; actor comes from JWT' }),
      officerBadgeId: str({ description: 'Ignored for security; actor comes from JWT' }),
    },
    ['decision'],
  ),
  Assign: obj({ workerId: uuid, instructions: str(), dueAt: str({ format: 'date-time' }) }, ['workerId']),
  DispatchCrew: obj(
    {
      complaintId: uuid,
      crewId: str({ description: 'Worker badgeId (e.g. CREW-RD-04) or worker UUID' }),
      workerId: uuid,
      instructions: str(),
      dueAt: str({ format: 'date-time' }),
      officerName: str({ description: 'Ignored for security; actor comes from JWT' }),
      officerBadgeId: str({ description: 'Ignored for security; actor comes from JWT' }),
    },
    [],
  ),
  Transition: obj({ action: enm(['REJECT_COMPLAINT', 'REOPEN', 'CLOSE']), reason: str({ minLength: 5 }) }, [
    'action',
    'reason',
  ]),
  ChangeDepartment: obj({ departmentId: uuid, reason: str({ minLength: 5 }) }, ['departmentId', 'reason']),
  VerificationReview: obj({ decision: enm(['APPROVE', 'REJECT']), comment: str() }, ['decision']),
  CitizenReview: obj({ decision: enm(['CONFIRM', 'DISPUTE']), comment: str() }, ['decision']),
  DuplicateReview: obj(
    { decision: enm(['CONFIRMED_DUPLICATE', 'NOT_DUPLICATE']), reason: str({ minLength: 5 }) },
    ['decision', 'reason'],
  ),
  WorkOrder: {
    type: 'object',
    properties: {
      id: uuid,
      status: str(),
      instructions: str(),
      dueAt: str(),
      complaint: { type: 'object' },
      media: arr({ type: 'object' }),
    },
  },
  ProgressMultipart: obj(
    {
      note: str({ minLength: 3 }),
      photoKind: enm(['BEFORE', 'PROGRESS']),
      photos: arr(str({ format: 'binary' })),
    },
    ['note'],
  ),
  VerificationMultipart: obj({ notes: str({ minLength: 3 }), evidence: arr(str({ format: 'binary' })) }, [
    'notes',
  ]),
  FeatureCollection: {
    type: 'object',
    properties: {
      type: str({ const: 'FeatureCollection' }),
      features: arr({ type: 'object' }),
      meta: { type: 'object' },
    },
  },
  UpdateMe: obj({ name: str(), phone: { type: ['string', 'null'] } }),
  Preferences: {
    type: 'object',
    description: 'Any subset of CitizenPreferences (frontend) plus inAppNotifications',
    properties: {
      allowCallVerification: bool,
      preferredLanguage: enm([
        'English',
        'Hindi',
        'Punjabi',
        'Malayalam',
        'Tamil',
        'Marathi',
        'Hinglish',
        'ENGLISH',
        'HINDI',
        'PUNJABI',
        'MALAYALAM',
        'TAMIL',
        'MARATHI',
        'HINGLISH',
      ]),
      state: str(),
      district: str(),
      city: str(),
      ward: str(),
      pincode: str({ pattern: '^[1-9]\\d{5}$' }),
      landmark: str(),
      autoStripMetadata: bool,
      smsWhatsappAlerts: bool,
      inAppNotifications: bool,
      anonymousLeaderboard: bool,
    },
  },
  ProvisionUser: obj(
    {
      name: str(),
      email: str(),
      password: str(),
      role: enm(['AUTHORITY', 'WORKER', 'ADMIN']),
      badgeId: str(),
      phone: str(),
      jurisdictions: arr(obj({ municipalityId: uuid, departmentId: uuid, wardId: uuid }, ['municipalityId'])),
    },
    ['name', 'email', 'password', 'role'],
  ),
  Generic: { type: 'object' },
};

const STAFF = ['AUTHORITY', 'ADMIN'];
const ops: Op[] = [
  { method: 'get', path: '/health', tag: 'Health', summary: 'Liveness', roles: 'public' },
  {
    method: 'get',
    path: '/ready',
    tag: 'Health',
    summary: 'Readiness (DB + PostGIS)',
    roles: 'public',
    errors: [503],
  },
  {
    method: 'get',
    path: '/reference/taxonomy',
    tag: 'Reference',
    summary: 'Categories, priorities, stages, lifecycle, municipalities with wards & departments',
    roles: 'public',
  },

  {
    method: 'post',
    path: '/auth/register',
    tag: 'Auth',
    summary: 'Register a CITIZEN account (role cannot be chosen)',
    roles: 'public',
    body: 'RegisterRequest',
    response: 'AuthResult',
    status: 201,
    errors: [400, 409, 429],
    example: { name: 'Asha Verma', email: 'asha@example.com', password: 'Str0ngPass!', ward: 'Model Town' },
  },
  {
    method: 'post',
    path: '/auth/login',
    tag: 'Auth',
    summary: 'Log in',
    roles: 'public',
    body: 'LoginRequest',
    response: 'AuthResult',
    errors: [400, 401, 403, 429],
  },
  {
    method: 'post',
    path: '/auth/refresh',
    tag: 'Auth',
    summary: 'Rotate refresh token (single-use; reuse revokes the family)',
    roles: 'public',
    body: 'RefreshRequest',
    errors: [400, 401, 403, 429],
  },
  {
    method: 'post',
    path: '/auth/logout',
    tag: 'Auth',
    summary: 'Revoke a refresh token or all sessions',
    body: 'LogoutRequest',
  },
  { method: 'get', path: '/auth/me', tag: 'Auth', summary: 'Current user', response: 'AuthUser' },

  { method: 'get', path: '/users/me', tag: 'Users', summary: 'Current user profile', response: 'AuthUser' },
  {
    method: 'patch',
    path: '/users/me',
    tag: 'Users',
    summary: 'Update name/phone',
    body: 'UpdateMe',
    response: 'AuthUser',
  },
  {
    method: 'patch',
    path: '/users/me/preferences',
    tag: 'Users',
    summary: 'Update preferences',
    body: 'Preferences',
    response: 'AuthUser',
  },
  { method: 'get', path: '/users/me/metrics', tag: 'Users', summary: 'Role-specific personal metrics' },

  {
    method: 'post',
    path: '/complaints',
    tag: 'Complaints',
    summary: 'Submit a complaint (JSON or multipart with photos[]/audio)',
    roles: ['CITIZEN'],
    body: { multipart: ref('CreateComplaint') },
    response: 'ComplaintDetail',
    status: 201,
    errors: [400, 413, 415, 422],
    description:
      'Supports Idempotency-Key. Runs the AI adapter, PostGIS municipality/duplicate lookup, priority engine, routing and SLA in one transaction.',
  },
  {
    method: 'get',
    path: '/complaints',
    tag: 'Complaints',
    summary: 'List complaints visible to the caller (citizens: own only)',
    response: 'ComplaintSummary',
    query: [
      ...page!,
      ['stage', str(), 'CSV of codes or labels'],
      ['statusGroup', enm(['IN_REVIEW', 'FIELD_ACTIVE', 'RESOLVED', 'REJECTED'])],
      ['category', str()],
      ['priority', str()],
      ['departmentId', uuid],
      ['wardId', uuid],
      ['ward', str()],
      ['needsReview', bool],
      ['overdue', bool],
      ['q', str(), 'search ticket/title/description/landmark'],
      ['from', str({ format: 'date-time' })],
      ['to', str({ format: 'date-time' })],
      ['sort', enm(['newest', 'oldest', 'slaDueAt', 'priority'])],
    ],
  },
  {
    method: 'get',
    path: '/complaints/duplicate-candidates',
    tag: 'Complaints',
    summary: 'Nearby unresolved candidates (PostGIS, metres) before submitting',
    query: [
      ['lat', num],
      ['lng', num],
      ['category', str()],
      ['radiusMetres', num],
    ],
  },
  {
    method: 'get',
    path: '/complaints/{id}',
    tag: 'Complaints',
    summary: 'Complaint detail (404 if not visible to caller)',
    response: 'ComplaintDetail',
    errors: [404],
  },
  {
    method: 'get',
    path: '/complaints/{id}/timeline',
    tag: 'Complaints',
    summary: 'Citizen-safe timeline',
    errors: [404],
  },
  {
    method: 'get',
    path: '/complaints/{id}/audit-events',
    tag: 'Authority',
    summary: 'Full audit trail',
    roles: STAFF,
    errors: [403, 404],
  },
  {
    method: 'post',
    path: '/complaints/{id}/media',
    tag: 'Complaints',
    summary: 'Reporter attaches more photos/audio',
    roles: ['CITIZEN'],
    body: { multipart: obj({ photos: arr(str({ format: 'binary' })), audio: str({ format: 'binary' }) }) },
    status: 201,
    errors: [404, 409, 413, 415],
  },
  {
    method: 'patch',
    path: '/complaints/{id}/triage',
    tag: 'Authority',
    summary: 'Frontend-compatible HITL triage review (confirm or override with reason) → AUTHORITY_VERIFIED',
    roles: STAFF,
    body: 'HitlTriage',
    response: 'ComplaintDetail',
    errors: [400, 403, 404, 409, 422],
  },
  {
    method: 'post',
    path: '/complaints/{id}/triage/confirm',
    tag: 'Authority',
    summary: 'Confirm recommendations → AUTHORITY_VERIFIED',
    roles: STAFF,
    body: 'ConfirmTriage',
    response: 'ComplaintDetail',
    errors: [403, 404, 409, 422],
  },
  {
    method: 'post',
    path: '/complaints/{id}/triage/override',
    tag: 'Authority',
    summary: 'Override category/priority/department (reason required) → AUTHORITY_VERIFIED',
    roles: STAFF,
    body: 'OverrideTriage',
    response: 'ComplaintDetail',
    errors: [403, 404, 409, 422],
    example: { priority: 'P1_CRITICAL', reason: 'Pothole is on an ambulance route' },
  },
  {
    method: 'post',
    path: '/complaints/{id}/department',
    tag: 'Authority',
    summary: 'Manual department reassignment (no stage change)',
    roles: STAFF,
    body: 'ChangeDepartment',
    errors: [403, 404, 409, 422],
  },
  {
    method: 'post',
    path: '/complaints/{id}/dispatch',
    tag: 'Authority',
    summary: 'Frontend-compatible crew dispatch (crewId badgeId or workerId UUID) → ASSIGNED_TO_FIELD',
    roles: STAFF,
    body: 'DispatchCrew',
    response: 'ComplaintDetail',
    errors: [400, 403, 404, 409, 422],
  },
  {
    method: 'post',
    path: '/complaints/{id}/assign',
    tag: 'Authority',
    summary: 'Assign an eligible worker → ASSIGNED_TO_FIELD',
    roles: STAFF,
    body: 'Assign',
    response: 'ComplaintDetail',
    errors: [403, 404, 409, 422],
  },
  {
    method: 'post',
    path: '/complaints/{id}/transitions',
    tag: 'Authority',
    summary: 'Reject / reopen / close',
    roles: STAFF,
    body: 'Transition',
    response: 'ComplaintDetail',
    errors: [403, 404, 409],
  },
  {
    method: 'post',
    path: '/complaints/{id}/verification-review',
    tag: 'Authority',
    summary: 'Approve (→ RESOLVED, needs after-photo) or reject (→ IN_PROGRESS) repair evidence',
    roles: STAFF,
    body: 'VerificationReview',
    errors: [403, 404, 409, 422],
  },
  {
    method: 'post',
    path: '/complaints/{id}/duplicate-candidates/{candidateId}/review',
    tag: 'Authority',
    summary: 'Human duplicate decision',
    roles: STAFF,
    body: 'DuplicateReview',
    errors: [404, 409],
  },
  {
    method: 'post',
    path: '/complaints/{id}/resolution-review',
    tag: 'Complaints',
    summary: 'Reporter confirms (→ CLOSED) or disputes (→ REOPENED)',
    roles: ['CITIZEN'],
    body: 'CitizenReview',
    errors: [403, 404, 409],
  },

  {
    method: 'get',
    path: '/authority/dashboard',
    tag: 'Authority',
    summary: 'Dashboard statistics computed from the database (jurisdiction-scoped)',
    roles: STAFF,
  },
  {
    method: 'get',
    path: '/authority/triage-queue',
    tag: 'Authority',
    summary: 'Complaints awaiting triage review',
    roles: STAFF,
    query: page,
    response: 'ComplaintSummary',
  },
  {
    method: 'get',
    path: '/authority/workers',
    tag: 'Authority',
    summary:
      'Jurisdiction-scoped active field workers eligible for dispatch (optionally filtered by complaintId)',
    roles: STAFF,
    query: [
      ['complaintId', uuid],
      ['municipalityId', uuid],
      ['departmentId', uuid],
      ['wardId', uuid],
    ],
    errors: [403, 404],
  },

  {
    method: 'get',
    path: '/work-orders',
    tag: 'Work orders',
    summary: 'Worker: own work orders; staff: in jurisdiction',
    roles: ['WORKER', ...STAFF],
    query: [...page!, ['status', str()]],
  },
  {
    method: 'get',
    path: '/work-orders/{id}',
    tag: 'Work orders',
    summary: 'Work order detail',
    roles: ['WORKER', ...STAFF],
    response: 'WorkOrder',
    errors: [404],
  },
  {
    method: 'post',
    path: '/work-orders/{id}/accept',
    tag: 'Work orders',
    summary: 'Accept assignment',
    roles: ['WORKER'],
    response: 'WorkOrder',
    errors: [404, 409],
  },
  {
    method: 'post',
    path: '/work-orders/{id}/start',
    tag: 'Work orders',
    summary: 'Start work → complaint IN_PROGRESS',
    roles: ['WORKER'],
    response: 'WorkOrder',
    errors: [404, 409],
  },
  {
    method: 'post',
    path: '/work-orders/{id}/progress',
    tag: 'Work orders',
    summary: 'Progress note with optional BEFORE/PROGRESS photos',
    roles: ['WORKER'],
    body: { multipart: ref('ProgressMultipart') },
    errors: [404, 409, 415],
  },
  {
    method: 'post',
    path: '/work-orders/{id}/verification',
    tag: 'Work orders',
    summary: 'Submit after-repair evidence → VERIFICATION_UPLOADED',
    roles: ['WORKER'],
    body: { multipart: ref('VerificationMultipart') },
    errors: [404, 409, 415, 422],
  },

  {
    method: 'get',
    path: '/geo/complaints',
    tag: 'GIS',
    summary: 'GeoJSON of complaints in jurisdiction',
    roles: STAFF,
    response: 'FeatureCollection',
    query: [
      ['bbox', str(), 'minLng,minLat,maxLng,maxLat'],
      ['lat', num],
      ['lng', num],
      ['radiusMetres', num],
      ['category', str()],
      ['priority', str()],
      ['stage', str()],
      ['wardId', uuid],
      ['from', str()],
      ['to', str()],
      ['limit', int],
    ],
  },
  {
    method: 'get',
    path: '/geo/hotspots',
    tag: 'GIS',
    summary: 'DBSCAN clusters of RAW reported complaints (not bias-corrected)',
    roles: STAFF,
    query: [
      ['epsMetres', num],
      ['minPoints', int],
      ['category', str()],
      ['stage', str()],
      ['from', str()],
      ['to', str()],
    ],
  },

  { method: 'get', path: '/analytics/wards', tag: 'Analytics', summary: 'Raw counts per ward', roles: STAFF },
  {
    method: 'get',
    path: '/analytics/categories',
    tag: 'Analytics',
    summary: 'Counts and override counts per category',
    roles: STAFF,
  },
  {
    method: 'get',
    path: '/analytics/sla',
    tag: 'Analytics',
    summary: 'SLA compliance (defined denominator; null when no data)',
    roles: STAFF,
  },
  {
    method: 'get',
    path: '/analytics/evaluation-export',
    tag: 'Analytics',
    summary: 'Anonymised recommendation-vs-decision export (json|csv)',
    roles: STAFF,
    query: [['format', enm(['json', 'csv'])]],
  },

  {
    method: 'get',
    path: '/notifications',
    tag: 'Notifications',
    summary: 'In-app notifications',
    query: [...page!, ['unreadOnly', bool]],
  },
  { method: 'get', path: '/notifications/unread-count', tag: 'Notifications', summary: 'Unread count' },
  { method: 'patch', path: '/notifications/read-all', tag: 'Notifications', summary: 'Mark all read' },
  {
    method: 'patch',
    path: '/notifications/{id}/read',
    tag: 'Notifications',
    summary: 'Mark one read',
    errors: [404],
  },

  {
    method: 'get',
    path: '/media/{id}/content',
    tag: 'Media',
    summary: 'Download evidence via signed URL (exp,sig) or Bearer + access check',
    roles: 'public',
    query: [
      ['exp', str()],
      ['sig', str()],
    ],
    errors: [401, 404],
  },

  {
    method: 'get',
    path: '/admin/municipalities',
    tag: 'Admin',
    summary: 'List municipalities',
    roles: ['ADMIN', 'AUTHORITY'],
  },
  {
    method: 'post',
    path: '/admin/municipalities',
    tag: 'Admin',
    summary: 'Create municipality',
    roles: ['ADMIN'],
    body: 'Generic',
    status: 201,
  },
  {
    method: 'get',
    path: '/admin/departments',
    tag: 'Admin',
    summary: 'List departments',
    roles: ['ADMIN', 'AUTHORITY'],
    query: [['municipalityId', uuid]],
  },
  {
    method: 'post',
    path: '/admin/departments',
    tag: 'Admin',
    summary: 'Create department',
    roles: ['ADMIN'],
    body: 'Generic',
    status: 201,
  },
  {
    method: 'patch',
    path: '/admin/departments/{id}',
    tag: 'Admin',
    summary: 'Update department',
    roles: ['ADMIN'],
    body: 'Generic',
  },
  {
    method: 'get',
    path: '/admin/wards',
    tag: 'Admin',
    summary: 'List wards',
    roles: ['ADMIN', 'AUTHORITY'],
    query: [['municipalityId', uuid]],
  },
  {
    method: 'post',
    path: '/admin/wards',
    tag: 'Admin',
    summary: 'Create ward',
    roles: ['ADMIN'],
    body: 'Generic',
    status: 201,
  },
  {
    method: 'patch',
    path: '/admin/wards/{id}',
    tag: 'Admin',
    summary: 'Update ward',
    roles: ['ADMIN'],
    body: 'Generic',
  },
  {
    method: 'get',
    path: '/admin/workers',
    tag: 'Admin',
    summary: 'Active workers (for assignment pickers)',
    roles: ['ADMIN', 'AUTHORITY'],
  },
  {
    method: 'get',
    path: '/admin/users',
    tag: 'Admin',
    summary: 'List users',
    roles: ['ADMIN'],
    query: [...page!, ['role', str()]],
  },
  {
    method: 'post',
    path: '/admin/users',
    tag: 'Admin',
    summary: 'Provision AUTHORITY/WORKER/ADMIN',
    roles: ['ADMIN'],
    body: 'ProvisionUser',
    status: 201,
    errors: [409, 422],
  },
  {
    method: 'patch',
    path: '/admin/users/{id}/status',
    tag: 'Admin',
    summary: 'Activate/suspend/disable (revokes sessions)',
    roles: ['ADMIN'],
    body: 'Generic',
  },
  {
    method: 'post',
    path: '/admin/staff-assignments',
    tag: 'Admin',
    summary: 'Grant jurisdiction',
    roles: ['ADMIN'],
    body: 'Generic',
    status: 201,
  },
  {
    method: 'delete',
    path: '/admin/staff-assignments/{id}',
    tag: 'Admin',
    summary: 'Deactivate jurisdiction',
    roles: ['ADMIN'],
  },
  {
    method: 'get',
    path: '/admin/routing-rules',
    tag: 'Admin',
    summary: 'List routing rules',
    roles: ['ADMIN'],
  },
  {
    method: 'post',
    path: '/admin/routing-rules',
    tag: 'Admin',
    summary: 'Create routing rule (replaces active rule for same key)',
    roles: ['ADMIN'],
    body: 'Generic',
    status: 201,
  },
  {
    method: 'get',
    path: '/admin/priority-policies',
    tag: 'Admin',
    summary: 'List priority policy versions',
    roles: ['ADMIN'],
  },
  {
    method: 'post',
    path: '/admin/priority-policies',
    tag: 'Admin',
    summary: 'Create priority policy version',
    roles: ['ADMIN'],
    body: 'Generic',
    status: 201,
  },
  {
    method: 'post',
    path: '/admin/priority-policies/{id}/activate',
    tag: 'Admin',
    summary: 'Activate policy version',
    roles: ['ADMIN'],
  },
  {
    method: 'get',
    path: '/admin/sla-policies',
    tag: 'Admin',
    summary: 'List SLA policy versions',
    roles: ['ADMIN'],
  },
  {
    method: 'post',
    path: '/admin/sla-policies',
    tag: 'Admin',
    summary: 'Create SLA policy version',
    roles: ['ADMIN'],
    body: 'Generic',
    status: 201,
  },
  {
    method: 'post',
    path: '/admin/sla-policies/{id}/activate',
    tag: 'Admin',
    summary: 'Activate SLA policy version',
    roles: ['ADMIN'],
  },
];

const ERROR_TEXT: Record<number, string> = {
  400: 'Validation error',
  401: 'Not authenticated',
  403: 'Forbidden (role or jurisdiction)',
  404: 'Not found or not visible to caller',
  409: 'Invalid lifecycle transition / conflict',
  413: 'Payload too large',
  415: 'Unsupported media type',
  422: 'Business rule violation',
  429: 'Rate limited',
  503: 'Not ready',
};

export function buildOpenApiSpec(basePath: string): Json {
  const paths: Record<string, Json> = {};
  for (const op of ops) {
    const params = [...op.path.matchAll(/\{(\w+)\}/g)].map((m) => ({
      name: m[1],
      in: 'path',
      required: true,
      schema: uuid,
    }));
    const query = (op.query ?? []).map(([name, schema, description]) => ({
      name,
      in: 'query',
      required: false,
      schema,
      ...(description ? { description } : {}),
    }));
    const isPublic = op.roles === 'public';
    const errors = new Set([
      ...(op.errors ?? []),
      ...(isPublic ? [] : [401]),
      ...(Array.isArray(op.roles) ? [403] : []),
      400,
    ]);
    const status = String(op.status ?? 200);
    const dataSchema = op.response ? ref(op.response) : { type: 'object' };
    let requestBody: Json | undefined;
    if (op.body) {
      requestBody =
        typeof op.body === 'string'
          ? {
              required: true,
              content: {
                'application/json': { schema: ref(op.body), ...(op.example ? { example: op.example } : {}) },
              },
            }
          : {
              required: true,
              content: {
                'multipart/form-data': { schema: op.body.multipart },
                'application/json': { schema: op.body.multipart },
              },
            };
    }
    paths[op.path] ??= {};
    paths[op.path]![op.method] = {
      tags: [op.tag],
      summary: op.summary,
      description: [
        op.description,
        Array.isArray(op.roles)
          ? `Roles: ${op.roles.join(', ')}`
          : isPublic
            ? 'Public'
            : 'Any authenticated user',
      ]
        .filter(Boolean)
        .join('\n\n'),
      ...(isPublic ? { security: [] } : {}),
      parameters: [
        ...params,
        ...query,
        ...(op.method !== 'get' && !isPublic
          ? [{ name: 'Idempotency-Key', in: 'header', required: false, schema: str() }]
          : []),
      ],
      ...(requestBody ? { requestBody } : {}),
      responses: {
        [status]: {
          description: 'Success',
          content: {
            'application/json': {
              schema: obj({ success: { const: true }, data: dataSchema, meta: { type: 'object' } }),
            },
          },
        },
        ...Object.fromEntries(
          [...errors].sort().map((c) => [
            String(c),
            {
              description: ERROR_TEXT[c] ?? 'Error',
              content: { 'application/json': { schema: ref('ErrorEnvelope') } },
            },
          ]),
        ),
      },
    };
  }
  return {
    openapi: '3.1.0',
    info: {
      title: 'CityPulse AI Backend API',
      version: '0.1.0',
      description:
        'Civic complaint intake, explainable priority recommendation, configurable routing, human-in-the-loop lifecycle and PostGIS analytics. Only implemented endpoints are documented. AI outputs are recommendations; no model accuracy is claimed.',
    },
    servers: [{ url: basePath }],
    security: [{ bearerAuth: [] }],
    components: {
      securitySchemes: { bearerAuth: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' } },
      schemas,
    },
    paths,
  };
}
