import React, { useEffect, useRef, useState } from 'react';
import {
  Camera,
  CheckCircle2,
  Clipboard,
  ChevronDown,
  ChevronUp,
  Clock,
  AlertTriangle,
  MapPin,
  Navigation,
  Play,
  Send,
  Upload,
  X,
} from 'lucide-react';
import type { AuditLogEntry, CivicComplaint, PriorityTier } from '../../types/civic';
import { EvidencePhotoGallery } from '../common/EvidencePhotoGallery';
import { CivicMediaImage } from '../common/CivicMediaImage';
import { TicketChat } from '../common/TicketChat';
import { acceptWorkOrder, addWorkOrderProgress, startWorkOrder, verifyRepair, USE_MOCK_API } from '../../services/api';

export interface FieldExecutionDrawerProps {
  complaint: CivicComplaint | null;
  onClose: () => void;
  onUpdateComplaint: (updated: CivicComplaint) => void;
  crewLeadName?: string;
  crewBadgeId?: string;
}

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
  const [proofFiles, setProofFiles] = useState<File[]>([]);
  const [proofUrls, setProofUrls] = useState<string[]>([]);
  const [cameraOpen, setCameraOpen] = useState(false);
  const [cameraFallback, setCameraFallback] = useState(false);
  const [cameraErr, setCameraErr] = useState('');
  const [cameraReady, setCameraReady] = useState(0);
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const urlsRef = useRef<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [checks, setChecks] = useState<boolean[]>([false, false, false]);
  const [copied, setCopied] = useState(false);
  const [showBlocker, setShowBlocker] = useState(false);
  const [blocker, setBlocker] = useState('');
  const [blockerSent, setBlockerSent] = useState(false);

  useEffect(() => {
    if (complaint) {
      streamRef.current?.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
      urlsRef.current.forEach((url) => { if (url.startsWith('blob:')) URL.revokeObjectURL(url); });
      setAfterPhotoUrl(complaint.afterImageUrl || '');
      setProofUrls([]);
      setNotes('');
      setShowAudit(false);
      setProofFiles([]);
      setErr('');
      setChecks([false, false, false]);
      setCopied(false);
      setShowBlocker(false);
      setBlocker('');
      setBlockerSent(false);
      setCameraOpen(false);
    }
  }, [complaint?.id]);

  useEffect(() => { urlsRef.current = proofUrls; }, [proofUrls]);

  useEffect(() => () => {
    streamRef.current?.getTracks().forEach((track) => track.stop());
    urlsRef.current.forEach((url) => { if (url.startsWith('blob:')) URL.revokeObjectURL(url); });
    streamRef.current = null;
  }, []);

  useEffect(() => {
    if (cameraOpen && videoRef.current && streamRef.current) videoRef.current.srcObject = streamRef.current;
  }, [cameraOpen, cameraFallback, cameraReady]);

  if (!complaint) return null;

  const mapsUrl = `https://www.google.com/maps/search/?api=1&query=${complaint.lat},${complaint.lng}`;
  const isReadyToStart =
    complaint.stage === 'Authority Verified' || complaint.stage === 'Assigned to Field';
  const isInProgress = complaint.stage === 'In Progress';
  const isCompleted =
    complaint.stage === 'Verification Uploaded' ||
    complaint.stage === 'Resolved' ||
    complaint.stage === 'Closed';
  const dept = `${complaint.department} ${complaint.category}`.toLowerCase();
  const kit = dept.includes('sanitation') || dept.includes('garbage')
    ? ['PPE gloves and mask equipped', 'Collection vehicle or bins staged', 'Work area sanitation supplies ready']
    : dept.includes('water') || dept.includes('drainage')
      ? ['Manhole safety guard set', 'Pump or desilting tools ready', 'Utility line verified']
      : dept.includes('electrical') || dept.includes('streetlight')
        ? ['Insulated PPE and voltage tester ready', 'Work zone barricaded', 'Power isolation confirmed']
        : ['Barricades and reflective PPE placed', 'Asphalt patch or aggregate ready', 'Traffic flow secured'];
  const officerNote = complaint.officerNotes?.trim() || [...complaint.auditLogs].reverse().find((log) => log.reason && /dispatch|assign|instruction/i.test(log.reason))?.reason || '';
  const savedProofs = complaint.afterImageUrls?.length ? complaint.afterImageUrls : complaint.afterImageUrl ? [complaint.afterImageUrl] : [];
  const shownProofs = proofUrls.length ? proofUrls : savedProofs.length ? savedProofs : afterPhotoUrl ? [afterPhotoUrl] : [];

  const handleStartWork = async () => {
    if (!checks.every(Boolean)) {
      setErr('Complete the three safety and material checks before starting work.');
      return;
    }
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

  const handleCopyCoords = async () => {
    try {
      await navigator.clipboard.writeText(`${complaint.lat}, ${complaint.lng}`);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      setErr('Could not copy coordinates. Select and copy them manually.');
    }
  };

  const handleBlocker = async () => {
    const note = blocker.trim();
    if (note.length < 3) {
      setErr('Add a short note describing the site blocker.');
      return;
    }
    setBusy(true);
    setErr('');
    try {
      if (!USE_MOCK_API) {
        if (!complaint.workOrderId) throw new Error('No active work order is linked to this task.');
        if (complaint.workOrderStatus === 'ASSIGNED') await acceptWorkOrder(complaint.workOrderId);
        await addWorkOrderProgress(complaint.workOrderId, `Site blocker / escalation: ${note}`);
      }
      const entry: AuditLogEntry = {
        timestamp: new Date().toISOString(),
        actor: `${crewLeadName} (${crewBadgeId})`,
        action: 'advance',
        previousValue: complaint.stage,
        newValue: complaint.stage,
        reason: `Site blocker / escalation: ${note}`,
      };
      onUpdateComplaint({ ...complaint, auditLogs: [...complaint.auditLogs, entry] });
      setBlockerSent(true);
      setBlocker('');
      setShowBlocker(false);
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Unable to send the site blocker.');
    } finally {
      setBusy(false);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    addProofFiles(files);
    e.target.value = '';
  };

  const addProofFiles = (files: File[]) => {
    const room = Math.max(0, 5 - proofFiles.length);
    const next = files.filter((file) => file.type.startsWith('image/')).slice(0, room);
    const urls = next.map((file) => URL.createObjectURL(file));
    setProofFiles((prev) => [...prev, ...next]);
    setProofUrls((prev) => [...prev, ...urls].slice(0, 5));
    if (urls[0]) setAfterPhotoUrl((prev) => proofFiles.length ? prev : urls[0]);
    if (files.length > room) setErr('You can submit up to five repair photos.');
  };

  const removeProof = (idx: number) => {
    const url = proofUrls[idx];
    if (url?.startsWith('blob:')) URL.revokeObjectURL(url);
    const nextFiles = proofFiles.filter((_, i) => i !== idx);
    const nextUrls = proofUrls.filter((_, i) => i !== idx);
    setProofFiles(nextFiles);
    setProofUrls(nextUrls);
    setAfterPhotoUrl(nextUrls[0] ?? '');
  };

  const stopCamera = () => {
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    setCameraOpen(false);
    setCameraFallback(false);
  };

  const openCamera = async () => {
    setCameraErr('');
    setCameraFallback(false);
    setCameraOpen(true);
    try {
      if (!navigator.mediaDevices?.getUserMedia) throw new Error('Live camera is unavailable in this browser.');
      streamRef.current = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
      setCameraReady((n) => n + 1);
    } catch {
      setCameraFallback(true);
      setCameraErr('Live camera access is unavailable. Use the device camera picker instead.');
    }
  };

  const capturePhoto = () => {
    const video = videoRef.current;
    if (!video || !video.videoWidth || !video.videoHeight) {
      setCameraErr('Camera is still starting. Try again in a moment.');
      return;
    }
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(video, 0, 0);
    canvas.toBlob((blob) => {
      if (!blob) return;
      addProofFiles([new File([blob], `repair-proof-${Date.now()}.jpg`, { type: 'image/jpeg' })]);
      stopCamera();
    }, 'image/jpeg', 0.92);
  };

  const handleUploadProof = async () => {
    if (!USE_MOCK_API) {
      if (!complaint.workOrderId || !proofFiles.length) {
        setErr('Upload at least one after-repair photo before submitting proof.');
        return;
      }
      setBusy(true);
      setErr('');
      try {
        await verifyRepair(complaint.workOrderId, notes.trim() || 'Repair completed and submitted for verification.', proofFiles.slice(0, 5));
        onUpdateComplaint({ ...complaint, afterImageUrl: proofUrls[0] || afterPhotoUrl, afterImageUrls: proofUrls, completionNotes: notes.trim(), stage: 'Verification Uploaded', workOrderStatus: 'SUBMITTED_FOR_VERIFICATION' });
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
      afterImageUrls: proofUrls.length ? proofUrls : [finalPhoto],
      completionNotes: notes.trim(),
      stage: 'Verification Uploaded',
      auditLogs: [entry, ...complaint.auditLogs],
    });
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div className="fixed inset-0 bg-[#0F1B2A]/40" onClick={() => { stopCamera(); onClose(); }} />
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
            </div>
          </div>

          <button
            type="button"
            onClick={() => { stopCamera(); onClose(); }}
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
            images={complaint.imageUrls?.length ? complaint.imageUrls : complaint.imageUrl ? [complaint.imageUrl] : []}
            altPrefix={complaint.category}
          />
          <div className="rounded-xl border border-[#DDE3EA] bg-white p-4 space-y-3">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[#5B6B7C]">Officer dispatch instructions</p>
              <p className="mt-1 text-sm leading-relaxed text-[#0F1B2A]">{officerNote || 'No additional dispatch remarks.'}</p>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E3E8EE] pt-3">
              <button
                type="button"
                onClick={handleCopyCoords}
                className="inline-flex items-center gap-1.5 font-mono text-xs font-semibold text-[#44546A] hover:text-[#1F4FE0]"
                aria-label="Copy GPS coordinates"
              >
                <Clipboard className="w-3.5 h-3.5" strokeWidth={1.75} />
                <span>{copied ? 'Copied' : `${complaint.lat.toFixed(5)}, ${complaint.lng.toFixed(5)}`}</span>
              </button>
              <a href={mapsUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 font-semibold text-xs text-[#1F4FE0] hover:underline">
                <Navigation className="w-3.5 h-3.5" strokeWidth={1.75} />
                <span>Open Maps</span>
              </a>
            </div>
          </div>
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
            <fieldset className="rounded-lg border border-[#DDE3EA] bg-white p-3 space-y-2">
              <legend className="px-1 text-xs font-semibold text-[#44546A]">Pre-work safety &amp; field kit</legend>
              {kit.map((item, idx) => (
                <label key={item} className="flex items-start gap-2.5 text-xs text-[#0F1B2A] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={checks[idx]}
                    onChange={(e) => setChecks((prev) => prev.map((v, i) => i === idx ? e.target.checked : v))}
                    className="mt-0.5 h-4 w-4 accent-[#1F4FE0]"
                  />
                  <span>{item}</span>
                </label>
              ))}
            </fieldset>
            <button
              type="button"
              onClick={handleStartWork}
              disabled={busy || !checks.every(Boolean)}
              className="w-full h-12 rounded-xl bg-[#0F1B2A] text-white text-[15px] font-semibold hover:bg-[#1F4FE0] disabled:opacity-50 disabled:cursor-not-allowed transition-colors inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <Play className="w-4 h-4" strokeWidth={1.75} />
              <span>{busy ? 'Starting work…' : 'Start Repair Work'}</span>
            </button>
            <div className="space-y-2">
              {!showBlocker ? (
                <button type="button" onClick={() => setShowBlocker(true)} className="w-full rounded-lg border border-[#DDE3EA] bg-white px-3 py-2.5 text-xs font-semibold text-[#44546A] hover:bg-[#F5F7FA] inline-flex items-center justify-center gap-2">
                  <AlertTriangle className="h-3.5 w-3.5 text-[#D97706]" />
                  Report Site Blocker / Escalate
                </button>
              ) : (
                <div className="space-y-2">
                  <textarea value={blocker} onChange={(e) => setBlocker(e.target.value)} rows={2} maxLength={2000} placeholder="Describe the machinery, utility clearance, or access issue..." className="w-full rounded-lg border border-[#DDE3EA] bg-white px-3 py-2 text-sm text-[#0F1B2A] placeholder:text-[#5B6B7C] focus:border-[#1F4FE0] focus:outline-none" />
                  <div className="flex gap-2">
                    <button type="button" onClick={handleBlocker} disabled={busy || blocker.trim().length < 3} className="flex-1 rounded-lg bg-[#F5F7FA] border border-[#DDE3EA] px-3 py-2 text-xs font-semibold text-[#0F1B2A] hover:bg-white disabled:opacity-50 inline-flex items-center justify-center gap-1.5">
                      <Send className="h-3.5 w-3.5" />
                      {busy ? 'Sending…' : 'Send to Authority'}
                    </button>
                    <button type="button" onClick={() => setShowBlocker(false)} className="rounded-lg border border-[#DDE3EA] bg-white px-3 py-2 text-xs font-semibold text-[#44546A]">Cancel</button>
                  </div>
                </div>
              )}
              {blockerSent && <p role="status" className="text-xs font-medium text-[#1E9E6A]">Site blocker sent to the Authority queue.</p>}
            </div>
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

            {shownProofs.length ? (
              <div className="grid grid-cols-2 gap-2.5">
                {shownProofs.map((src, idx) => (
                  <div key={`${src}-${idx}`} className="relative aspect-[4/3] rounded-xl border border-[#DDE3EA] bg-[#F5F7FA] overflow-hidden">
                    <CivicMediaImage src={src} alt={`After repair proof ${idx + 1}`} className="h-full w-full object-cover" />
                    {!isCompleted && proofUrls.includes(src) && (
                      <button type="button" onClick={() => removeProof(proofUrls.indexOf(src))} aria-label={`Remove repair photo ${idx + 1}`} className="absolute right-2 top-2 rounded-full border border-[#DDE3EA] bg-white/95 p-1.5 text-[#44546A] hover:text-red-700">
                        <X className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            ) : (
              <div className="rounded-xl border border-dashed border-[#CBD3DD] bg-[#F5F7FA] p-6 text-center space-y-3">
                <Camera className="w-8 h-8 text-[#5B6B7C] mx-auto" strokeWidth={1.75} />
                <p className="text-sm text-[#44546A]">
                  Attach up to five after-repair photos for verification.
                </p>
              </div>
            )}

            {!isCompleted && (
              <div className="flex flex-wrap items-center gap-2">
                <label className="inline-flex items-center gap-1.5 rounded-lg border border-[#DDE3EA] bg-white px-4 py-2 text-xs font-semibold text-[#0F1B2A] hover:bg-[#F5F7FA] cursor-pointer">
                  <Upload className="w-3.5 h-3.5 text-[#1F4FE0]" strokeWidth={1.75} />
                  <span>Upload Photos</span>
                  <input type="file" accept="image/*" multiple onChange={handleFileChange} className="sr-only" />
                </label>
                <button type="button" onClick={openCamera} disabled={proofFiles.length >= 5} className="inline-flex items-center gap-1.5 rounded-lg border border-[#DDE3EA] bg-white px-4 py-2 text-xs font-semibold text-[#1F4FE0] hover:bg-[#EAF0FF] disabled:opacity-50">
                  <Camera className="h-3.5 w-3.5" />
                  Live Camera Capture
                </button>
                {USE_MOCK_API && <button type="button" onClick={() => setAfterPhotoUrl(SAMPLE_AFTER_PHOTO)} className="inline-flex items-center gap-1.5 rounded-lg border border-[#DDE3EA] bg-white px-4 py-2 text-xs font-semibold text-[#1F4FE0] hover:bg-[#EAF0FF]">Use Demo Repair Photo</button>}
                <span className="ml-auto text-[11px] font-mono tabular-nums text-[#5B6B7C]">{proofFiles.length}/5 selected</span>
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
          {!USE_MOCK_API && complaint.workOrderId && <TicketChat ticketId={complaint.id} />}
        </section>
      </aside>
      {cameraOpen && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-[#0F1B2A]/75 p-4">
          <section role="dialog" aria-modal="true" aria-labelledby="proof-camera-title" className="w-full max-w-xl rounded-2xl border border-[#DDE3EA] bg-white p-4 sm:p-5 space-y-4">
            <div className="flex items-center justify-between gap-3">
              <h3 id="proof-camera-title" className="text-base font-bold text-[#0F1B2A]">Capture repair proof</h3>
              <button type="button" onClick={stopCamera} aria-label="Close camera" className="rounded-lg border border-[#DDE3EA] p-2 text-[#5B6B7C] hover:bg-[#F5F7FA]"><X className="h-4 w-4" /></button>
            </div>
            {cameraErr && <p role="status" className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">{cameraErr}</p>}
            {!cameraFallback ? <video ref={videoRef} autoPlay playsInline className="aspect-video w-full rounded-xl bg-[#0F1B2A] object-cover" /> : (
              <label className="flex aspect-video cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-[#DDE3EA] bg-[#F5F7FA] text-sm font-semibold text-[#1F4FE0]">
                <Camera className="h-7 w-7" />
                <span>Open device camera</span>
                <input type="file" accept="image/*" capture="environment" onChange={(e) => { handleFileChange(e); stopCamera(); }} className="sr-only" />
              </label>
            )}
            <div className="flex justify-end gap-2">
              {!cameraFallback && <button type="button" onClick={capturePhoto} disabled={proofFiles.length >= 5} className="inline-flex h-10 items-center gap-2 rounded-lg bg-[#1F4FE0] px-4 text-sm font-semibold text-white hover:bg-[#1840B8] disabled:opacity-50"><Camera className="h-4 w-4" />Capture photo</button>}
              <button type="button" onClick={stopCamera} className="h-10 rounded-lg border border-[#DDE3EA] px-4 text-sm font-semibold text-[#44546A]">Cancel</button>
            </div>
          </section>
        </div>
      )}
    </div>
  );
};
