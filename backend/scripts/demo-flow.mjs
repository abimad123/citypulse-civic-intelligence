// End-to-end demonstration against a RUNNING server (npm run dev) with seeded staff accounts.
// Usage: SEED_DEMO_PASSWORD=... node scripts/demo-flow.mjs [baseUrl]
// Creates a new citizen each run; prints each step and fails loudly on any unexpected status.
import 'dotenv/config';

const BASE = (process.argv[2] ?? 'http://localhost:4000') + '/api/v1';
const STAFF_PASSWORD = process.env.SEED_DEMO_PASSWORD;
if (!STAFF_PASSWORD) throw new Error('Set SEED_DEMO_PASSWORD (same value used for npm run db:seed)');

let step = 0;
async function call(label, method, path, { token, body, form, expect = [200, 201] } = {}) {
  const headers = {};
  if (token) headers.authorization = `Bearer ${token}`;
  let payload;
  if (form) payload = form;
  else if (body) {
    headers['content-type'] = 'application/json';
    payload = JSON.stringify(body);
  }
  const res = await fetch(BASE + path, { method, headers, body: payload });
  const json = res.headers.get('content-type')?.includes('json') ? await res.json() : await res.text();
  if (!expect.includes(res.status)) {
    console.error(`✗ ${label}: HTTP ${res.status}`, JSON.stringify(json, null, 2));
    process.exit(1);
  }
  console.log(`${String(++step).padStart(2)}. ✓ ${label} (${res.status})`);
  return json.data ?? json;
}
const tinyPng = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAQAAAAECAIAAAAmkwkpAAAACXBIWXMAAAPoAAAD6AG1e1JrAAAADElEQVQImWNgIB0AAAA0AAEjQ4N1AAAAAElFTkSuQmCC',
  'base64',
);
const email = `demo.citizen.${Date.now()}@example.com`;

await call('Citizen registers', 'POST', '/auth/register', {
  body: { name: 'Demo Citizen', email, password: 'Demo-Passw0rd', ward: 'Model Town' },
});
const citizen = (
  await call('Citizen logs in', 'POST', '/auth/login', { body: { email, password: 'Demo-Passw0rd' } })
).tokens.accessToken;

const form = new FormData();
form.set('description', 'Deep pothole at the Model Town junction, scooters are swerving into traffic');
form.set('reportedCategory', 'POTHOLE');
form.set('lat', '30.9031');
form.set('lng', '75.8591');
form.set('ward', 'Model Town');
form.set('trafficBlocked', 'true');
form.append('photos', new Blob([tinyPng], { type: 'image/png' }), 'pothole.png');
const c = await call(
  'Citizen submits geotagged pothole with photo (stored in PostgreSQL)',
  'POST',
  '/complaints',
  { token: citizen, form },
);
console.log(
  `    ticket=${c.ticketNumber} stage=${c.stageCode} ai=${c.triage.status} recommended=${c.priorityRecommendation.recommendedPriority} dept=${c.department}`,
);
console.log(
  `    priority factors: ${c.priorityRecommendation.factors.map((f) => `${f.key}+${f.points}`).join(', ')}`,
);

const authority = (
  await call('Authority logs in', 'POST', '/auth/login', {
    body: { email: 'commissioner@citypulse-demo.example.com', password: STAFF_PASSWORD },
  })
).tokens.accessToken;
await call('Authority opens triage queue', 'GET', '/authority/triage-queue', { token: authority });
await call('Authority overrides priority with reason', 'POST', `/complaints/${c.id}/triage/override`, {
  token: authority,
  body: { priority: 'P1_CRITICAL', reason: 'Junction is on a school bus route' },
});
const workers = await call('Authority lists eligible workers', 'GET', '/admin/workers', { token: authority });
const rajesh = workers.find((w) => w.badgeId === 'CREW-RD-04');
const assigned = await call('Authority assigns worker CREW-RD-04', 'POST', `/complaints/${c.id}/assign`, {
  token: authority,
  body: { workerId: rajesh.id, instructions: 'Fill and compact' },
});
const wo = assigned.workOrders[0].id;

const worker = (
  await call('Worker logs in', 'POST', '/auth/login', {
    body: { email: 'rajesh.crew4@citypulse-demo.example.com', password: STAFF_PASSWORD },
  })
).tokens.accessToken;
await call('Worker accepts work order', 'POST', `/work-orders/${wo}/accept`, { token: worker });
await call('Worker starts work', 'POST', `/work-orders/${wo}/start`, { token: worker });
const ev = new FormData();
ev.set('notes', 'Pothole filled and compacted');
ev.append('evidence', new Blob([tinyPng], { type: 'image/png' }), 'after.png');
await call('Worker submits repair evidence', 'POST', `/work-orders/${wo}/verification`, {
  token: worker,
  form: ev,
});
await call('Authority verifies resolution', 'POST', `/complaints/${c.id}/verification-review`, {
  token: authority,
  body: { decision: 'APPROVE', comment: 'Evidence checked' },
});
const closed = await call('Citizen confirms the repair', 'POST', `/complaints/${c.id}/resolution-review`, {
  token: citizen,
  body: { decision: 'CONFIRM', comment: 'Fixed, thanks' },
});
console.log(`    final stage=${closed.stageCode}`);
const timeline = await call('Complaint history retrieved', 'GET', `/complaints/${c.id}/timeline`, {
  token: citizen,
});
console.log(`    ${timeline.length} timeline events: ${timeline.map((e) => e.eventType).join(' → ')}`);
const geo = await call(
  'GIS endpoint returns the geographic record',
  'GET',
  `/geo/complaints?lat=30.9031&lng=75.8591&radiusMetres=25`,
  { token: authority },
);
console.log(`    features within 25 m: ${geo.features.length}`);
const dash = await call('Dashboard reflects database state', 'GET', '/authority/dashboard', {
  token: authority,
});
console.log(
  `    totals=${JSON.stringify(dash.totals)} overrideRate=${dash.humanReview.overrideRate} slaCompliance=${dash.sla.complianceRate}`,
);
console.log('\nDemo completed successfully.');
