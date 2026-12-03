# Research evaluation guide

The backend **records** the data needed for evaluation; it does **not** report any accuracy, validation or improvement result. No such results exist yet.

## What is captured

| Comparison | Recommendation source                                                    | Decision source                                                          |
| ---------- | ------------------------------------------------------------------------ | ------------------------------------------------------------------------ |
| Category   | `AiTriageResult.predictedCategory` (+ confidence, model version)         | `Complaint.category` after `triageReviewState ∈ {CONFIRMED, OVERRIDDEN}` |
| Priority   | first `PriorityAssessment.recommendedPriority` (+ score, policy version) | `Complaint.priority` after review                                        |
| Department | `Complaint.recommendedDepartmentId`                                      | `Complaint.departmentId`                                                 |
| Duplicates | `DuplicateCandidate` (distance)                                          | `status` CONFIRMED_DUPLICATE / NOT_DUPLICATE                             |
| Operations | `submittedAt`, review/assignment/resolution events, `slaDueAt`           | `resolvedAt`, `closedAt`, disputes                                       |

Export: `GET /api/v1/analytics/evaluation-export?format=csv` (anonymised: keyed-hash case id, month only, no text/contacts/coordinates).

## Important caveat: human approval is not ground truth

Reviewers see the recommendation before deciding (anchoring/automation bias), may be time-pressured, and are not independent annotators. Agreement between recommendation and approval measures **acceptance**, not accuracy.

For accuracy claims, build a separate **labelled test set**:

1. Sample complaints (stratified by category and ward), freeze them.
2. Two or more annotators label category and priority **blind to model output**, following written guidelines.
3. Measure inter-annotator agreement (Cohen's/Fleiss' κ); adjudicate disagreements.
4. Evaluate the model/engine against the adjudicated labels.

## Suggested metrics (only once data exist)

| Question                | Metric                                                                                                                           |
| ----------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| Category classification | per-class precision/recall/F1, macro-F1, confusion matrix; calibration (reliability diagram, ECE)                                |
| Priority recommendation | weighted κ vs expert labels; confusion matrix; under-prioritisation rate of hazardous cases                                      |
| Routing                 | accuracy vs final department; wrong-department rate                                                                              |
| Duplicate candidates    | precision/recall of candidates vs reviewed decisions at radius r (sensitivity analysis over r and time window)                   |
| Human-in-the-loop       | override rate by category/officer; time-to-review                                                                                |
| Operations              | time to assignment, time to resolution (median, IQR), SLA compliance (definition in `analytics.service.ts`), dispute/reopen rate |
| Latency / availability  | `AiTriageResult.durationMs`, status distribution                                                                                 |

Always report a **baseline** (e.g. majority class, keyword rules, current manual process), dataset provenance/licence, class balance, time and geography covered, and confidence intervals (bootstrap).

## Spatial analysis caveats

- `/geo/hotspots` and `/analytics/wards` return **raw reported complaint counts** (`measure: RAW_REPORTED_COMPLAINTS`). They are not failure rates.
- No population, road-length or exposure denominators are loaded, so no normalised rates or bias correction are produced. If such data become available (e.g. Census ward population), add them as ward attributes and compute rates explicitly.
- DBSCAN results depend on `epsMetres`/`minPoints`; report the parameters and a sensitivity analysis.
- Predictive maintenance / forecasting is **not implemented** and should only be attempted with sufficient validated history and a temporal hold-out evaluation (MAE/RMSE vs a seasonal-naive baseline).

## Reproducibility

Record: git commit, priority policy version, SLA policy version, AI model name/version, export timestamp, and the SQL/queries used.
