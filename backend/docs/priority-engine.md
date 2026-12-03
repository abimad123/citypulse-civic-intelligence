# Explainable priority recommendation engine

Source: `src/modules/priority/priority.engine.ts` (pure function) and `priority.policy.ts` (zod-validated, versioned policy). Unit tests: `tests/unit/priority.engine.test.ts`.

> **All weights and thresholds are unvalidated development defaults.** They were chosen to make a demonstrable prototype and roughly match the frontend prototype's behaviour. They are not derived from data, municipal standards or stakeholder studies, and must be calibrated (see `docs/research-evaluation.md`) before any real-world use.

## Algorithm

```
score = categoryBase[category]
      + openHazard? + trafficBlocked? + nearSchoolOrHospital?
      + durationPoints(issueDuration)
      + min(corroboratingReports × each, cap)

level = P1 if score ≥ T1 else P2 if score ≥ T2 else P3 if score ≥ T3 else P4
level = max(level, openHazardMinimum)            if openHazard
level = max(level, contextualRiskMinimum)        if trafficBlocked or nearSchoolOrHospital
```

Safety floors only raise priority. Classification confidence is **not** a scoring input: low or missing confidence adds a review reason instead (a hazardous complaint must not be deprioritised because a model was unsure).

## Default policy `dev-default-v1`

| Parameter                         | Value                                                                             |
| --------------------------------- | --------------------------------------------------------------------------------- |
| Category base                     | Pothole 30, Water leakage 30, Drainage 25, Garbage 20, Streetlight 20, Unknown 20 |
| Open hazard                       | +40, floor **P1**                                                                 |
| Traffic blocked                   | +20, floor **P2**                                                                 |
| Near school/hospital              | +15, floor **P2**                                                                 |
| Duration 2–5 days / over a week   | +5 / +10                                                                          |
| Corroborating nearby open reports | +3 each, capped at +9                                                             |
| Thresholds                        | P1 ≥ 70, P2 ≥ 50, P3 ≥ 30, else P4                                                |
| Review when                       | category UNKNOWN; no model; fixture; model confidence < 0.6; any P1               |

### Why corroboration is capped

Report counts reflect who reports (population density, phone access, awareness) as much as how bad the problem is. Treating "more complaints" as "more need" would systematically favour well-connected areas. The engine therefore gives nearby reports a small, capped weight and explicitly labels them in the factor detail.

## Output (persisted in `PriorityAssessment`)

`recommendedPriority`, `score`, `factors[] {key,label,points,detail}`, `rationale`, `policyVersion`, `inputSnapshot`, `reviewRequired`, `reviewReasons[]`, timestamp, policy id.

Example (pothole, traffic blocked, 2–5 days, AI disabled):

| Factor                   | Points           |
| ------------------------ | ---------------- |
| Issue category (Pothole) | 30               |
| Traffic obstruction      | 20               |
| Issue duration 2–5 days  | 5                |
| **Score**                | **55 → P2 High** |

Review reasons: `NO_MODEL_CLASSIFICATION`.

## Human override

`POST /complaints/:id/triage/override { priority, reason }` (reason ≥ 5 chars, mandatory). The original assessment is never modified; the approved priority is written to the complaint, an event stores `{from,to}` and the SLA deadline is recalculated from the original submission time.

## Changing the policy

```http
POST /api/v1/admin/priority-policies
{ "version": "pilot-v2", "description": "Weights after workshop", "activate": true,
  "config": { …full config, validated against PriorityPolicyConfigSchema… } }
```

Thresholds must be strictly descending. Activating a version deactivates the previous one for the same scope (municipality or global). New complaints use the active version; old assessments keep theirs.

## Tested behaviour

Boundary thresholds (69/70, 49/50, 29/30), hazard floor, contextual floor, corroboration cap and negative input, confidence-never-lowers-urgency, review triggers, duration points, alternative policies, policy validation.
