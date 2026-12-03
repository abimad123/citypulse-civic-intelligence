import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  MapPin,
  Send,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import type {
  CivicCategory,
  CivicComplaint,
  Department,
  PriorityTier,
} from '../../types/civic';
import { WARD_CONFIG } from '../../types/civic';
import { dispatchFieldCrew, submitHitlDecision, USE_MOCK_API } from '../../services/api';
import { EvidencePhotoGallery } from '../common/EvidencePhotoGallery';

export interface HitlInspectionDrawerProps {
  complaint: CivicComplaint | null;
  onClose: () => void;
  onUpdateComplaint: (updated: CivicComplaint) => void;
  officerName?: string;
  officerBadgeId?: string;
  workers?: Record<string, unknown>[];
}

const CATEGORIES: CivicCategory[] = [
  'Pothole',
  'Garbage Accumulation',
  'Damaged Streetlight',
  'Water Leakage',
  'Drainage Problem',
];

const DEPARTMENTS: Department[] = [
  'Roads & Public Works',
  'Sanitation & Solid Waste',
  'Electrical & Street Lighting',
  'Water Supply & Pipelines',
  'Drainage & Sewerage',
];

const PRIORITIES: PriorityTier[] = ['P1 Critical', 'P2 High', 'P3 Medium', 'P4 Low'];

const REASON_CODES = [
  'SEVERITY_ESCALATED_SAFETY',
  'CATEGORY_RECLASSIFIED',
  'DEPARTMENT_REROUTED',
  'FALSE_POSITIVE_DOWNGRADE',
];

const CREW_OPTIONS = [
  { id: 'CREW-RD-04', label: 'CREW-RD-04 • Roads Team' },
  { id: 'CREW-SW-02', label: 'CREW-SW-02 • Sanitation Team' },
  { id: 'CREW-EL-01', label: 'CREW-EL-01 • Streetlight Unit' },
  { id: 'CREW-WS-03', label: 'CREW-WS-03 • Water & Drainage' },
];

const FALLBACK_IMAGES: Record<CivicCategory, string> = {
  Pothole:
    'https://images.unsplash.com/photo-1515162816999-a0c47dc192f7?auto=format&fit=crop&w=900&q=80',
  'Garbage Accumulation':
    'https://images.unsplash.com/photo-1605600659908-0ef719419d41?auto=format&fit=crop&w=900&q=80',
  'Damaged Streetlight':
    'https://images.unsplash.com/photo-1509198397868-475647b2a1e5?auto=format&fit=crop&w=900&q=80',
  'Water Leakage':
    'https://images.unsplash.com/photo-1542013936693-884638332954?auto=format&fit=crop&w=900&q=80',
  'Drainage Problem':
    'https://images.unsplash.com/photo-1584467541268-b040f83be3fd?auto=format&fit=crop&w=900&q=80',
};

const PRIORITY_STYLES: Record<PriorityTier, string> = {
  'P1 Critical': 'bg-red-50 text-[#C23B22] border-red-200',
  'P2 High': 'bg-amber-50 text-amber-800 border-amber-200',
  'P3 Medium': 'bg-[#F5F7FA] text-[#44546A] border-[#DDE3EA]',
  'P4 Low': 'bg-slate-50 text-[#5B6B7C] border-[#E3E8EE]',
};

export const HitlInspectionDrawer: React.FC<HitlInspectionDrawerProps> = ({
  complaint,
  onClose,
  onUpdateComplaint,
  officerName = 'Harpreet Singh',
  officerBadgeId = 'MC-OFF-08',
  workers = [],
}) => {
  const [photoMode, setPhotoMode] = useState<'original' | 'box' | 'heatmap'>('box');
  const [decisionMode, setDecisionMode] = useState<'confirm' | 'override'>('confirm');
  const [editCategory, setEditCategory] = useState<CivicCategory>('Pothole');
  const [editDepartment, setEditDepartment] = useState<Department>('Roads & Public Works');
  const [editPriority, setEditPriority] = useState<PriorityTier>('P2 High');
  const [reasonCode, setReasonCode] = useState<string>(REASON_CODES[0]);
  const [notes, setNotes] = useState<string>('');
  const [crewId, setCrewId] = useState<string>(CREW_OPTIONS[0].id);
  const [isSaving, setIsSaving] = useState(false);
  const [showAuditTrail, setShowAuditTrail] = useState(false);
  const [err, setErr] = useState('');
  const [workerId, setWorkerId] = useState('');

  useEffect(() => {
    if (complaint) {
      setPhotoMode('box');
      setDecisionMode('confirm');
      setEditCategory(complaint.category);
      setEditDepartment(complaint.department);
      setEditPriority(complaint.priority);
      setReasonCode(REASON_CODES[0]);
      setNotes('');
      setShowAuditTrail(false);
      setErr('');
    }
  }, [complaint]);

  useEffect(() => {
    if (!USE_MOCK_API && workers.length && !workerId) setWorkerId(String(workers[0].id));
  }, [workers, workerId]);

  if (!complaint) return null;

  const fallbackUrl = FALLBACK_IMAGES[complaint.category] || FALLBACK_IMAGES.Pothole;
  const resolvedPhotoUrl =
    complaint.imageUrl && !complaint.imageUrl.includes('key=***')
      ? complaint.imageUrl
      : fallbackUrl;

  const visionPct = complaint.visionConfidence == null ? null : Math.round(complaint.visionConfidence * 100);
  const nlpPct = complaint.nlpConfidence == null ? null : Math.round(complaint.nlpConfidence * 100);
  const fusionPct = complaint.fusionScore == null ? null : Math.round(complaint.fusionScore * 100);
  const isVerifiedReady = complaint.stage === 'Authority Verified';

  const visionOverlay =
    photoMode === 'box' ? (
      <div className="absolute inset-0 pointer-events-none">
        <div className="absolute left-[18%] top-[24%] w-[52%] h-[48%] border-2 border-[#1F4FE0] rounded-lg bg-[#1F4FE0]/10">
          <span className="inline-flex items-center gap-1.5 -mt-7 bg-[#1F4FE0] text-white px-2.5 py-1 rounded-md text-xs font-mono font-semibold tabular-nums">
            {complaint.category} {visionPct == null ? '—' : `${visionPct}%`}
          </span>
        </div>
      </div>
    ) : photoMode === 'heatmap' ? (
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          background:
            'radial-gradient(circle at 44% 48%, rgba(194, 59, 34, 0.55) 0%, rgba(217, 119, 6, 0.35) 32%, rgba(31, 79, 224, 0.15) 64%, rgba(15, 27, 42, 0.05) 100%)',
        }}
      />
    ) : null;

  const handleSaveApproval = async () => {
    setIsSaving(true);
    try {
      const updated = await submitHitlDecision(
        {
          complaintId: complaint.id,
          decision: decisionMode,
          category: decisionMode === 'confirm' ? complaint.category : editCategory,
          department: decisionMode === 'confirm' ? complaint.department : editDepartment,
          priority: decisionMode === 'confirm' ? complaint.priority : editPriority,
          reasonCode:
            decisionMode === 'confirm' ? 'AI_TRIAGE_CONFIRMED' : reasonCode,
          notes: notes.trim(),
          officerName,
          officerBadgeId,
        },
        complaint
      );
      onUpdateComplaint(updated);
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Unable to save triage decision.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleDispatch = async () => {
    setIsSaving(true);
    try {
      const updated = await dispatchFieldCrew(
        {
          complaintId: complaint.id,
          crewId,
          ...(workerId ? { workerId } : {}),
          officerName,
          officerBadgeId,
        },
        complaint
      );
      onUpdateComplaint(updated);
      onClose();
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Unable to dispatch this work order.');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div className="fixed inset-0 bg-[#0F1B2A]/40" onClick={onClose} />
      <aside data-user-content="true" className="relative z-10 w-full max-w-2xl bg-white border-l border-[#DDE3EA] h-full overflow-y-auto p-5 sm:p-7 space-y-6">
        {err && <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{err}</p>}
        <div className="flex items-start justify-between gap-4 pb-5 border-b border-[#E3E8EE]">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
            <span data-no-translate="true" className="font-mono text-sm font-bold text-[#1F4FE0] tabular-nums">
                {complaint.ticketNumber || complaint.id}
              </span>
              <span
                className={`rounded-md border px-2.5 py-0.5 text-xs font-semibold ${PRIORITY_STYLES[complaint.priority]}`}
              >
                {complaint.priority}
              </span>
              <span className="inline-flex items-center gap-1 font-mono text-xs font-semibold text-[#44546A] tabular-nums">
                <Clock className="w-3.5 h-3.5 text-[#5B6B7C]" strokeWidth={1.75} />
                {complaint.slaHoursRemaining == null ? 'SLA unavailable' : `${complaint.slaHoursRemaining}h SLA`}
              </span>
            </div>
            <h2 data-no-translate="true" className="text-xl font-bold text-[#0F1B2A] leading-snug">
              {complaint.title}
            </h2>
            <p className="inline-flex items-center gap-1.5 text-sm text-[#44546A]">
              <MapPin className="w-4 h-4 text-[#5B6B7C]" strokeWidth={1.75} />
              <span data-no-translate="true">
                {complaint.ward} • {complaint.department}
              </span>
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg border border-[#E3E8EE] text-[#5B6B7C] hover:text-[#0F1B2A] hover:bg-[#F5F7FA] cursor-pointer shrink-0"
            aria-label="Close inspection drawer"
          >
            <X className="w-5 h-5" strokeWidth={1.75} />
          </button>
        </div>

        <section className="space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5">
            <h3 className="text-[15px] font-bold text-[#0F1B2A]">
              Step 1 — Citizen Photo Evidence & AI Detection
            </h3>

            <div className="inline-flex rounded-lg border border-[#E3E8EE] bg-[#F5F7FA] p-1 self-start">
              {(
                [
                  { id: 'original', label: 'Original Photo' },
                  { id: 'box', label: 'AI Detection Box' },
                  { id: 'heatmap', label: 'Heat Map' },
                ] as const
              ).map((mode) => (
                <button
                  key={mode.id}
                  type="button"
                  onClick={() => setPhotoMode(mode.id)}
                  className={`rounded-md px-2.5 py-1 text-xs font-semibold transition-colors cursor-pointer ${
                    photoMode === mode.id
                      ? 'bg-white text-[#0F1B2A] border border-[#DDE3EA]'
                      : 'text-[#5B6B7C] hover:text-[#0F1B2A]'
                  }`}
                >
                  {mode.label}
                </button>
              ))}
            </div>
          </div>

          <EvidencePhotoGallery
            images={
              complaint.imageUrls?.length ? complaint.imageUrls : [resolvedPhotoUrl]
            }
            altPrefix={complaint.category}
            overlay={visionOverlay}
          />

          <div className="rounded-xl border border-[#E3E8EE] bg-[#F5F7FA] p-4 space-y-3">
            <p data-no-translate="true" className="text-sm text-[#0F1B2A] leading-relaxed">
              &ldquo;{complaint.description}&rdquo;
            </p>
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <span className="rounded-md border border-[#DDE3EA] bg-white px-2.5 py-1 font-mono text-xs font-semibold text-[#0F1B2A] tabular-nums">
                Image Match: {visionPct == null ? '—' : `${visionPct}%`}
              </span>
              <span className="rounded-md border border-[#DDE3EA] bg-white px-2.5 py-1 font-mono text-xs font-semibold text-[#0F1B2A] tabular-nums">
                Text Urgency: {nlpPct == null ? '—' : `${nlpPct}%`}
              </span>
              <span className="rounded-md border border-[#1F4FE0]/30 bg-[#EAF0FF] px-2.5 py-1 font-mono text-xs font-semibold text-[#1F4FE0] tabular-nums">
                Overall AI Score: {fusionPct == null ? '—' : `${fusionPct}%`}
              </span>
            </div>
          </div>
        </section>

        <section className="space-y-4 pt-2 border-t border-[#E3E8EE]">
          <h3 className="text-[15px] font-bold text-[#0F1B2A]">
            Step 2 — Officer Decision (Confirm or Correct AI)
          </h3>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => setDecisionMode('confirm')}
              className={`min-h-[52px] flex items-center gap-3 rounded-xl border p-3.5 text-left transition-colors cursor-pointer ${
                decisionMode === 'confirm'
                  ? 'border-[#1F4FE0] bg-[#EAF0FF] text-[#0F1B2A]'
                  : 'border-[#DDE3EA] bg-white text-[#44546A] hover:bg-[#F5F7FA]'
              }`}
            >
              <CheckCircle2
                className={`w-5 h-5 shrink-0 ${
                  decisionMode === 'confirm' ? 'text-[#1F4FE0]' : 'text-[#5B6B7C]'
                }`}
                strokeWidth={1.75}
              />
              <div>
                <p className="text-sm font-bold text-[#0F1B2A]">AI is Correct (Confirm)</p>
                <p className="text-xs text-[#44546A]">
                  {complaint.category} • {complaint.priority}
                </p>
              </div>
            </button>

            <button
              type="button"
              onClick={() => setDecisionMode('override')}
              className={`min-h-[52px] flex items-center gap-3 rounded-xl border p-3.5 text-left transition-colors cursor-pointer ${
                decisionMode === 'override'
                  ? 'border-[#C23B22] bg-red-50/70 text-[#0F1B2A]'
                  : 'border-[#DDE3EA] bg-white text-[#44546A] hover:bg-[#F5F7FA]'
              }`}
            >
              <SlidersHorizontal
                className={`w-5 h-5 shrink-0 ${
                  decisionMode === 'override' ? 'text-[#C23B22]' : 'text-[#5B6B7C]'
                }`}
                strokeWidth={1.75}
              />
              <div>
                <p className="text-sm font-bold text-[#0F1B2A]">Change / Override AI</p>
                <p className="text-xs text-[#44546A]">Edit category, department, or priority</p>
              </div>
            </button>
          </div>

          {decisionMode === 'override' && (
            <div className="rounded-xl border border-[#DDE3EA] bg-[#F5F7FA] p-4 space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#0F1B2A] mb-1">
                    Category
                  </label>
                  <select
                    value={editCategory}
                    onChange={(e) => {
                      const cat = e.target.value as CivicCategory;
                      setEditCategory(cat);
                      setEditDepartment(WARD_CONFIG[cat]);
                    }}
                    className="w-full rounded-lg border border-[#DDE3EA] bg-white px-3 py-2 text-sm text-[#0F1B2A] focus:border-[#1F4FE0] focus:outline-none"
                  >
                    {CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#0F1B2A] mb-1">
                    Department
                  </label>
                  <select
                    value={editDepartment}
                    onChange={(e) => setEditDepartment(e.target.value as Department)}
                    className="w-full rounded-lg border border-[#DDE3EA] bg-white px-3 py-2 text-sm text-[#0F1B2A] focus:border-[#1F4FE0] focus:outline-none"
                  >
                    {DEPARTMENTS.map((d) => (
                      <option key={d} value={d}>
                        {d}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#0F1B2A] mb-1">
                    Priority
                  </label>
                  <select
                    value={editPriority}
                    onChange={(e) => setEditPriority(e.target.value as PriorityTier)}
                    className="w-full rounded-lg border border-[#DDE3EA] bg-white px-3 py-2 text-sm text-[#0F1B2A] focus:border-[#1F4FE0] focus:outline-none"
                  >
                    {PRIORITIES.map((p) => (
                      <option key={p} value={p}>
                        {p}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#0F1B2A] mb-1">
                    Reason
                  </label>
                  <select
                    value={reasonCode}
                    onChange={(e) => setReasonCode(e.target.value)}
                    className="w-full rounded-lg border border-[#DDE3EA] bg-white px-3 py-2 text-xs font-mono text-[#0F1B2A] focus:border-[#1F4FE0] focus:outline-none"
                  >
                    {REASON_CODES.map((code) => (
                      <option key={code} value={code}>
                        {code}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#0F1B2A] mb-1">
                  Officer Notes (Optional)
                </label>
                <textarea
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Provide brief justification for the override..."
                  className="w-full rounded-lg border border-[#DDE3EA] bg-white px-3 py-2 text-sm text-[#0F1B2A] placeholder:text-[#5B6B7C] focus:border-[#1F4FE0] focus:outline-none"
                />
              </div>
            </div>
          )}

          <button
            type="button"
            disabled={isSaving}
            onClick={handleSaveApproval}
            className="w-full h-12 rounded-xl bg-[#1F4FE0] text-white text-[15px] font-semibold hover:bg-[#1840B8] disabled:opacity-50 transition-colors flex items-center justify-center gap-2 cursor-pointer"
          >
            {decisionMode === 'override' ? (
              <AlertTriangle className="w-4 h-4" strokeWidth={1.75} />
            ) : (
              <CheckCircle2 className="w-4 h-4" strokeWidth={1.75} />
            )}
            <span>Save & Approve Ticket</span>
          </button>
        </section>

        <section
          className={`rounded-xl p-4 sm:p-5 space-y-3 ${
            isVerifiedReady
              ? 'bg-[#F5F7FA] border-2 border-[#1F4FE0]/30'
              : 'bg-[#F5F7FA] border border-[#DDE3EA]'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-[15px] font-bold text-[#0F1B2A]">
              Step 3 — Assign Field Team
            </h3>
            {isVerifiedReady && (
              <span className="rounded-full bg-[#EAF0FF] border border-[#1F4FE0]/30 px-2.5 py-0.5 text-xs font-semibold text-[#1F4FE0]">
                Ready for Dispatch
              </span>
            )}
          </div>

          <div className="flex flex-col sm:flex-row gap-3">
            <select
              value={workerId || crewId}
              onChange={(e) => {
                setCrewId(USE_MOCK_API ? e.target.value : '');
                setWorkerId(USE_MOCK_API ? '' : e.target.value);
              }}
              className="flex-1 h-11 rounded-lg border border-[#DDE3EA] bg-white px-3 text-sm font-medium text-[#0F1B2A] focus:border-[#1F4FE0] focus:outline-none"
            >
              {!USE_MOCK_API ? workers.map((w) => (
                <option key={String(w.id)} value={String(w.id)}>{String(w.name)} • {String(w.badgeId)}</option>
              )) : CREW_OPTIONS.map((crew) => (
                <option key={crew.id} value={crew.id}>
                  {crew.label}
                </option>
              ))}
              {!USE_MOCK_API && !workers.length && <option value="">No eligible workers available</option>}
            </select>

            <button
              type="button"
              disabled={isSaving || (!USE_MOCK_API && !workerId)}
              onClick={handleDispatch}
              className="h-11 px-5 rounded-lg bg-[#0F1B2A] text-white text-sm font-semibold hover:bg-[#1F4FE0] disabled:opacity-50 transition-colors inline-flex items-center justify-center gap-2 cursor-pointer shrink-0"
            >
              <Send className="w-4 h-4" strokeWidth={1.75} />
              <span>Assign & Dispatch Crew</span>
            </button>
          </div>
        </section>

        <section className="pt-2 border-t border-[#E3E8EE]">
          <button
            type="button"
            onClick={() => setShowAuditTrail((v) => !v)}
            className="w-full flex items-center justify-between py-2 text-sm font-semibold text-[#44546A] hover:text-[#0F1B2A] cursor-pointer"
          >
            <span>Show Audit Trail ({complaint.auditLogs.length})</span>
            {showAuditTrail ? (
              <ChevronUp className="w-4 h-4" strokeWidth={1.75} />
            ) : (
              <ChevronDown className="w-4 h-4" strokeWidth={1.75} />
            )}
          </button>

          {showAuditTrail && (
            <div className="mt-2 space-y-2">
              {complaint.auditLogs.map((log, idx) => (
                <div
                  key={`${log.timestamp}-${idx}`}
                  className="rounded-lg border border-[#E3E8EE] bg-[#F5F7FA] p-3 text-xs space-y-1"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-[#0F1B2A]">{log.actor}</span>
                    <span className="font-mono text-[11px] text-[#5B6B7C] tabular-nums">
                      {new Date(log.timestamp).toLocaleString()}
                    </span>
                  </div>
                  <p className="text-[#44546A]">
                    <span className="font-mono uppercase text-[10px] font-bold text-[#1F4FE0] mr-1.5">
                      {log.action}
                    </span>
                    {log.previousValue} &rarr; {log.newValue}
                  </p>
                  <p className="text-[#5B6B7C]">{log.reason}</p>
                </div>
              ))}
            </div>
          )}
        </section>
      </aside>
    </div>
  );
};
