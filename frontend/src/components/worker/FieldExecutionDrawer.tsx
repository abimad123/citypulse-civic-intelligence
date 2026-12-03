import React, { useEffect, useState } from 'react';
import {
  Camera,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  MapPin,
  Navigation,
  Play,
  Upload,
  X,
} from 'lucide-react';
import type { AuditLogEntry, CivicCategory, CivicComplaint, PriorityTier } from '../../types/civic';
import { EvidencePhotoGallery } from '../common/EvidencePhotoGallery';
import { acceptWorkOrder, startWorkOrder, verifyRepair, USE_MOCK_API } from '../../services/api';

export interface FieldExecutionDrawerProps {
  complaint: CivicComplaint | null;
  onClose: () => void;
  onUpdateComplaint: (updated: CivicComplaint) => void;
  crewLeadName?: string;
  crewBadgeId?: string;
}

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

const SAMPLE_AFTER_PHOTO =
  'https://images.unsplash.com/photo-1515162816999-a0c47dc192f7?auto=format&fit=crop&w=900&q=80';

const PRIORITY_STYLES: Record<PriorityTier, string> = {
  'P1 Critical': 'bg-red-50 text-[#C23B22] border-red-200',
  'P2 High': 'bg-amber-50 text-amber-800 border-amber-200',
  'P3 Medium': 'bg-[#F5F7FA] text-[#44546A] border-[#DDE3EA]',
  'P4 Low': 'bg-slate-50 text-[#5B6B7C] border-[#E3E8EE]',
};

export const FieldExecutionDrawer: React.FC<FieldExecutionDrawerProps> = ({
  complaint,
  onClose,
  onUpdateComplaint,
  crewLeadName = 'Rajesh Kumar',
  crewBadgeId = 'CREW-RD-04',
}) => {
  const [afterPhotoUrl, setAfterPhotoUrl] = useState('');
  const [notes, setNotes] = useState('');
  const [showAudit, setShowAudit] = useState(false);
  const [proofFile, setProofFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  useEffect(() => {
    if (complaint) {
      setAfterPhotoUrl(complaint.afterImageUrl || '');
      setNotes('');
      setShowAudit(false);
      setProofFile(null);
      setErr('');
    }
  }, [complaint]);

  if (!complaint) return null;

  const beforeUrl =
    complaint.imageUrl && !complaint.imageUrl.includes('key=***')
      ? complaint.imageUrl
      : FALLBACK_IMAGES[complaint.category] || FALLBACK_IMAGES.Pothole;

  const mapsUrl = `https://www.google.com/maps/search/?api=1&query=${complaint.lat},${complaint.lng}`;
  const isReadyToStart =
    complaint.stage === 'Authority Verified' || complaint.stage === 'Assigned to Field';
  const isInProgress = complaint.stage === 'In Progress';
  const isCompleted =
    complaint.stage === 'Verification Uploaded' ||
    complaint.stage === 'Resolved' ||
    complaint.stage === 'Closed';

  const handleStartWork = async () => {
    if (!USE_MOCK_API) {
      if (!complaint.workOrderId) return;
      setBusy(true);
      setErr('');
      try {
        if (complaint.workOrderStatus === 'ASSIGNED') {
          await acceptWorkOrder(complaint.workOrderId);
          onUpdateComplaint({ ...complaint, workOrderStatus: 'ACCEPTED' });
        }
        await startWorkOrder(complaint.workOrderId);
        onUpdateComplaint({ ...complaint, stage: 'In Progress', workOrderStatus: 'IN_PROGRESS' });
      } catch (e) {
        setErr(e instanceof Error ? e.message : 'Unable to start this work order.');
      } finally { setBusy(false); }
      return;
    }
    const entry: AuditLogEntry = {
      timestamp: new Date().toISOString(),
      actor: `${crewLeadName} (${crewBadgeId})`,
      action: 'advance',
      previousValue: complaint.stage,
      newValue: 'In Progress',
      reason: notes.trim() || 'Field crew arrived on-site and started repair work',
    };
    onUpdateComplaint({
      ...complaint,
      stage: 'In Progress',
      auditLogs: [entry, ...complaint.auditLogs],
    });
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setProofFile(file);
    setAfterPhotoUrl(URL.createObjectURL(file));
  };

  const handleUploadProof = async () => {
    if (!USE_MOCK_API) {
      if (!complaint.workOrderId || !proofFile) {
        setErr('Upload an after-repair photo before submitting proof.');
        return;
      }
      setBusy(true);
      setErr('');
      try {
        await verifyRepair(complaint.workOrderId, notes.trim() || 'Repair completed and submitted for verification.', [proofFile]);
        onUpdateComplaint({ ...complaint, afterImageUrl: afterPhotoUrl, stage: 'Verification Uploaded', workOrderStatus: 'SUBMITTED_FOR_VERIFICATION' });
        onClose();
      } catch (e) {
        setErr(e instanceof Error ? e.message : 'Unable to submit repair proof.');
      } finally { setBusy(false); }
      return;
    }
    const finalPhoto = afterPhotoUrl || SAMPLE_AFTER_PHOTO;
    const entry: AuditLogEntry = {
      timestamp: new Date().toISOString(),
      actor: `${crewLeadName} (${crewBadgeId})`,
      action: 'advance',
      previousValue: complaint.stage,
      newValue: 'Verification Uploaded',
      reason: notes.trim() || 'After-repair photographic proof uploaded for SSIM check',
    };
    onUpdateComplaint({
      ...complaint,
      afterImageUrl: finalPhoto,
      stage: 'Verification Uploaded',
      auditLogs: [entry, ...complaint.auditLogs],
    });
    onClose();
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
            <div className="flex flex-wrap items-center gap-3 text-sm text-[#44546A]">
              <span data-no-translate="true" className="inline-flex items-center gap-1">
                <MapPin className="w-4 h-4 text-[#5B6B7C]" strokeWidth={1.75} />
                {complaint.ward} • {complaint.department}
              </span>
              <a
                href={mapsUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 font-semibold text-[#1F4FE0] hover:underline"
              >
                <Navigation className="w-3.5 h-3.5" strokeWidth={1.75} />
                <span>Open Maps</span>
              </a>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg border border-[#E3E8EE] text-[#5B6B7C] hover:text-[#0F1B2A] hover:bg-[#F5F7FA] cursor-pointer shrink-0"
            aria-label="Close execution drawer"
          >
            <X className="w-5 h-5" strokeWidth={1.75} />
          </button>
        </div>

        <section className="space-y-3">
          <h3 className="text-[15px] font-bold text-[#0F1B2A]">
            Step 1 — Site Inspection & Before Photo
          </h3>
          <EvidencePhotoGallery
            images={complaint.imageUrls?.length ? complaint.imageUrls : [beforeUrl]}
            altPrefix={complaint.category}
          />
          <div data-no-translate="true" className="rounded-xl border border-[#E3E8EE] bg-[#F5F7FA] p-4 text-sm text-[#0F1B2A]">
            {complaint.description}
          </div>
        </section>

        {isReadyToStart && (
          <section className="rounded-xl border-2 border-[#0F1B2A]/20 bg-[#F5F7FA] p-4 sm:p-5 space-y-3">
            <h3 className="text-[15px] font-bold text-[#0F1B2A]">
              Step 2 — Begin On-Site Repair
            </h3>
            <p className="text-sm text-[#44546A]">
              Confirm arrival at <span data-no-translate="true">{complaint.ward}</span> and mark this work order In Progress.
            </p>
            <button
              type="button"
              onClick={handleStartWork}
              disabled={busy}
              className="w-full h-12 rounded-xl bg-[#0F1B2A] text-white text-[15px] font-semibold hover:bg-[#1F4FE0] transition-colors inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <Play className="w-4 h-4" strokeWidth={1.75} />
              <span>{busy ? 'Starting work…' : 'Start Repair Work'}</span>
            </button>
          </section>
        )}

        {(isInProgress || isCompleted) && (
          <section className="space-y-4 pt-2 border-t border-[#E3E8EE]">
            <div className="flex items-center justify-between">
              <h3 className="text-[15px] font-bold text-[#0F1B2A]">
                {isCompleted ? 'After-Repair Verification Proof' : 'Step 2 — Upload After-Repair Proof'}
              </h3>
              {isCompleted && (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 text-xs font-semibold text-[#1E9E6A]">
                  <CheckCircle2 className="w-3.5 h-3.5" strokeWidth={1.75} />
                  Proof Logged
                </span>
              )}
            </div>

            {afterPhotoUrl ? (
              <div className="aspect-[16/10] w-full rounded-xl border border-[#DDE3EA] bg-[#F5F7FA] overflow-hidden">
                <img
                  src={afterPhotoUrl}
                  alt="After repair proof"
                  className="w-full h-full object-cover"
                />
              </div>
            ) : (
              <div className="rounded-xl border border-dashed border-[#CBD3DD] bg-[#F5F7FA] p-6 text-center space-y-3">
                <Camera className="w-8 h-8 text-[#5B6B7C] mx-auto" strokeWidth={1.75} />
                <p className="text-sm text-[#44546A]">
                  Attach a clear after-repair photo for SSIM verification.
                </p>
                <div className="flex flex-wrap items-center justify-center gap-2.5">
                  <label className="inline-flex items-center gap-1.5 rounded-lg border border-[#DDE3EA] bg-white px-4 py-2 text-xs font-semibold text-[#0F1B2A] hover:bg-[#F5F7FA] cursor-pointer">
                    <Upload className="w-3.5 h-3.5 text-[#1F4FE0]" strokeWidth={1.75} />
                    <span>Upload Photo</span>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handleFileChange}
                      className="hidden"
                    />
                  </label>
                  <button
                    type="button"
                    onClick={() => setAfterPhotoUrl(SAMPLE_AFTER_PHOTO)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#DDE3EA] bg-white px-4 py-2 text-xs font-semibold text-[#1F4FE0] hover:bg-[#EAF0FF] cursor-pointer"
                  >
                    <span>Use Demo Repair Photo</span>
                  </button>
                </div>
              </div>
            )}

            {!isCompleted && (
              <>
                <textarea
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Optional completion notes (materials used, traffic reopened)..."
                  className="w-full rounded-lg border border-[#DDE3EA] bg-white px-3 py-2 text-sm text-[#0F1B2A] placeholder:text-[#5B6B7C] focus:border-[#1F4FE0] focus:outline-none"
                />

                <button
                  type="button"
                  onClick={handleUploadProof}
                  disabled={busy}
                  className="w-full h-12 rounded-xl bg-[#1F4FE0] text-white text-[15px] font-semibold hover:bg-[#1840B8] transition-colors inline-flex items-center justify-center gap-2 cursor-pointer"
                >
                  <CheckCircle2 className="w-4 h-4" strokeWidth={1.75} />
                  <span>{busy ? 'Submitting proof…' : 'Submit Repair Proof'}</span>
                </button>
              </>
            )}
          </section>
        )}

        <section className="pt-2 border-t border-[#E3E8EE]">
          <button
            type="button"
            onClick={() => setShowAudit((v) => !v)}
            className="w-full flex items-center justify-between py-2 text-sm font-semibold text-[#44546A] hover:text-[#0F1B2A] cursor-pointer"
          >
            <span>Show Audit Trail ({complaint.auditLogs.length})</span>
            {showAudit ? (
              <ChevronUp className="w-4 h-4" strokeWidth={1.75} />
            ) : (
              <ChevronDown className="w-4 h-4" strokeWidth={1.75} />
            )}
          </button>

          {showAudit && (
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
