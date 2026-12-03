import type { Request, Response } from 'express';
import { z } from 'zod';
import { principal } from '../../middlewares/auth.js';
import { parse } from '../../middlewares/validate.js';
import { created, ok, pageMeta } from '../../utils/http.js';
import type { UploadedFiles } from '../media/upload.middleware.js';
import * as svc from './complaint.service.js';
import * as wf from '../workflow/workflow.service.js';
import {
  assignSchema,
  changeDepartmentSchema,
  citizenReviewSchema,
  confirmTriageSchema,
  createComplaintSchema,
  dispatchCrewSchema,
  duplicateCandidatesQuery,
  duplicateReviewSchema,
  hitlTriageSchema,
  listComplaintsSchema,
  overrideTriageSchema,
  transitionSchema,
  uuidParam,
  verificationReviewSchema,
} from './complaint.schemas.js';

const idOf = (req: Request) => parse(uuidParam, { id: req.params.id }).id;
const files = (req: Request) => req.files as UploadedFiles | undefined;

export async function create(req: Request, res: Response) {
  const input = parse(createComplaintSchema, req.body ?? {});
  created(res, await svc.createComplaint(principal(req), input, files(req)));
}

export async function list(req: Request, res: Response) {
  const q = parse(listComplaintsSchema, req.query);
  const { items, total } = await svc.listComplaints(principal(req), q);
  ok(res, items, 200, pageMeta(q.page, q.pageSize, total));
}

export const detail = async (req: Request, res: Response) =>
  ok(res, await svc.getComplaintDetail(principal(req), idOf(req)));
export const timeline = async (req: Request, res: Response) =>
  ok(res, await svc.getTimeline(principal(req), idOf(req)));
export const auditEvents = async (req: Request, res: Response) =>
  ok(res, await svc.getAuditEvents(principal(req), idOf(req)));
export const addMedia = async (req: Request, res: Response) =>
  created(res, await svc.addComplaintMedia(principal(req), idOf(req), files(req)));
export const duplicateCandidates = async (req: Request, res: Response) =>
  ok(res, await svc.duplicateCandidates(parse(duplicateCandidatesQuery, req.query)));

export async function confirmTriage(req: Request, res: Response) {
  const input = parse(confirmTriageSchema, req.body ?? {});
  ok(res, await wf.confirmTriage(principal(req), idOf(req), input.note));
}
export const overrideTriage = async (req: Request, res: Response) =>
  ok(res, await wf.overrideTriage(principal(req), idOf(req), parse(overrideTriageSchema, req.body)));
export const hitlTriage = async (req: Request, res: Response) =>
  ok(res, await wf.hitlTriage(principal(req), idOf(req), parse(hitlTriageSchema, req.body)));
export async function changeDepartment(req: Request, res: Response) {
  const input = parse(changeDepartmentSchema, req.body);
  ok(res, await wf.changeDepartment(principal(req), idOf(req), input.departmentId, input.reason));
}
export const assign = async (req: Request, res: Response) =>
  ok(res, await wf.assignWorker(principal(req), idOf(req), parse(assignSchema, req.body)));
export const dispatch = async (req: Request, res: Response) =>
  ok(res, await wf.dispatchCrew(principal(req), idOf(req), parse(dispatchCrewSchema, req.body)));
export async function transition(req: Request, res: Response) {
  const input = parse(transitionSchema, req.body);
  ok(res, await wf.genericTransition(principal(req), idOf(req), input.action, input.reason));
}
export async function verificationReview(req: Request, res: Response) {
  const input = parse(verificationReviewSchema, req.body);
  ok(res, await wf.reviewVerification(principal(req), idOf(req), input.decision, input.comment));
}
export async function resolutionReview(req: Request, res: Response) {
  const input = parse(citizenReviewSchema, req.body);
  ok(res, await wf.citizenReview(principal(req), idOf(req), input.decision, input.comment));
}
export async function duplicateReview(req: Request, res: Response) {
  const candidateId = parse(z.string().uuid(), req.params.candidateId);
  const input = parse(duplicateReviewSchema, req.body);
  ok(res, await wf.reviewDuplicate(principal(req), idOf(req), candidateId, input.decision, input.reason));
}
