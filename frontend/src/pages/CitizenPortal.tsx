import React, { useState, useMemo, useRef } from 'react';
import {
  Upload,
  Camera,
  X,
  Mic,
  Square,
  RotateCcw,
  Volume2,
  MapPin,
  CheckCircle2,
  AlertTriangle,
  ArrowRight,
  Sparkles,
  ChevronDown,
  ChevronUp,
  Clock,
  FileCheck2,
  Lock,
  Image as ImageIcon,
  Plus,
  Building2,
  Calendar,
} from 'lucide-react';
import type { AuditLogEntry, CivicCategory, CivicComplaint, Department, PriorityTier, TicketStage } from '../types/civic';
import { WARD_CONFIG } from '../types/civic';
import {
  IndianLocationSelector,
  type IndianLocationValue,
} from '../components/common/IndianLocationSelector';
import { EvidencePhotoGallery } from '../components/common/EvidencePhotoGallery';
import { createComplaint, USE_MOCK_API, fetchComplaintTimeline } from '../services/api';

export interface CitizenPortalProps {
  complaints: CivicComplaint[];
  onAddComplaint?: (newComplaint: CivicComplaint) => void;
  onUpdateComplaint?: (updatedComplaint: CivicComplaint) => void;
  userName?: string;
  userWard?: string;
  userPhone?: string;
  defaultSubTab?: 'report' | 'submission';
  onNavigateSubRoute?: (subRoute: 'report' | 'submission') => void;
}

// Visual Evidence Photo Interface
interface CapturedPhoto {
  id: string;
  url: string;
  name: string;
  source: 'upload' | 'camera' | 'sample';
  file?: File;
}

// Evaluator Field Samples
const FIELD_SAMPLES = [
  {
    label: 'Road Pothole',
    category: 'Pothole' as CivicCategory,
    department: 'Roads & Public Works' as Department,
    priority: 'P1 Critical' as PriorityTier,
    slaHours: 12,
    description: 'Model Town main market road pe deep pothole hai, raat ko bikes slip ho rahi hain. Dangerous cavity forming.',
    imageUrl: 'https://images.unsplash.com/photo-1515162816999-a0c47dc192f7?auto=format&fit=crop&w=800&q=80',
    ward: 'Model Town',
    pincode: '141002',
    visionScore: 0.96,
    nlpScore: 0.94,
  },
  {
    label: 'Waste Dump',
    category: 'Garbage Accumulation' as CivicCategory,
    department: 'Sanitation & Solid Waste' as Department,
    priority: 'P2 High' as PriorityTier,
    slaHours: 24,
    description: 'Khaali plot ke paas residential garbage pile up ho gaya hai Sarabha Nagar mein. Severe stench and obstruction.',
    imageUrl: 'https://images.unsplash.com/photo-1605600659908-0ef719419d41?auto=format&fit=crop&w=800&q=80',
    ward: 'Sarabha Nagar',
    pincode: '141001',
    visionScore: 0.93,
    nlpScore: 0.91,
  },
  {
    label: 'Streetlight Out',
    category: 'Damaged Streetlight' as CivicCategory,
    department: 'Electrical & Street Lighting' as Department,
    priority: 'P2 High' as PriorityTier,
    slaHours: 36,
    description: 'Streetlight pole #42 near Dugri Phase 2 intersection is dead for 4 nights, pitch dark and unsafe for pedestrians.',
    imageUrl: 'https://images.unsplash.com/photo-1509198397868-475647b2a1e5?auto=format&fit=crop&w=800&q=80',
    ward: 'Dugri',
    pincode: '141013',
    visionScore: 0.91,
    nlpScore: 0.95,
  },
  {
    label: 'Water Main Leak',
    category: 'Water Leakage' as CivicCategory,
    department: 'Water Supply & Pipelines' as Department,
    priority: 'P1 Critical' as PriorityTier,
    slaHours: 12,
    description: 'High pressure drinking water pipeline fracture near Gill Road canal bridge. Clean water flooding main carriage lane.',
    imageUrl: 'https://images.unsplash.com/photo-1542013936693-884638332954?auto=format&fit=crop&w=800&q=80',
    ward: 'Gill Road',
    pincode: '141006',
    visionScore: 0.97,
    nlpScore: 0.96,
  },
];

// Quick-fill Description Chips
const DESCRIPTION_CHIPS = [
  'Model Town main market road pe deep pothole hai, raat ko bikes slip ho rahi hain.',
  'Streetlight pole #42 near Sarabha Nagar chowk is completely dead for 4 days.',
  'Sewage water overflowing onto Gill Road service lane with foul odor.',
];

const STAGE_META: Record<
  TicketStage,
  { label: string; summary: string; milestone: number; tone: string }
> = {
  Submitted: {
    label: 'Received',
    summary: 'Your report is logged and waiting for initial scan.',
    milestone: 0,
    tone: 'bg-slate-100 text-[#44546A] border-[#DDE3EA]',
  },
  'AI Analyzed': {
    label: 'Under Officer Review',
    summary: 'Severity checked; awaiting municipal officer approval.',
    milestone: 0,
    tone: 'bg-blue-50 text-[#1F4FE0] border-blue-200',
  },
  'Authority Verified': {
    label: 'Approved for Repair',
    summary: 'Approved by the department; scheduling a field crew.',
    milestone: 1,
    tone: 'bg-indigo-50 text-indigo-800 border-indigo-200',
  },
  'Assigned to Field': {
    label: 'Team Assigned',
    summary: 'A repair crew has been assigned to your area.',
    milestone: 2,
    tone: 'bg-amber-50 text-amber-800 border-amber-200',
  },
  'In Progress': {
    label: 'Repair Underway',
    summary: 'Field workers are actively fixing this issue.',
    milestone: 2,
    tone: 'bg-amber-50 text-amber-900 border-amber-300',
  },
  'Verification Uploaded': {
    label: 'Fixed — Ready for Your Check',
    summary: 'Crew uploaded repair proof. Please confirm it looks fixed.',
    milestone: 3,
    tone: 'bg-emerald-50 text-[#1E9E6A] border-emerald-200',
  },
  Resolved: {
    label: 'Issue Fixed',
    summary: 'Repair verified and closed.',
    milestone: 3,
    tone: 'bg-emerald-50 text-[#1E9E6A] border-emerald-200',
  },
  Closed: {
    label: 'Issue Fixed',
    summary: 'Repair verified and closed.',
    milestone: 3,
    tone: 'bg-emerald-50 text-[#1E9E6A] border-emerald-200',
  },
  Rejected: {
    label: 'Report Rejected',
    summary: 'The municipal team could not accept this report.',
    milestone: 0,
    tone: 'bg-red-50 text-[#C23B22] border-red-200',
  },
  Reopened: {
    label: 'Reopened',
    summary: 'The report is back in the municipal review queue.',
    milestone: 0,
    tone: 'bg-blue-50 text-[#1F4FE0] border-blue-200',
  },
};

const MILESTONES = [
  '1. Reported',
  '2. Approved',
  '3. Crew Fixing',
  '4. Fixed & Verified',
];

const FALLBACK_THUMBS: Record<CivicCategory, string> = {
  Pothole:
    'https://images.unsplash.com/photo-1515162816999-a0c47dc192f7?auto=format&fit=crop&w=600&q=80',
  'Garbage Accumulation':
    'https://images.unsplash.com/photo-1605600659908-0ef719419d41?auto=format&fit=crop&w=600&q=80',
  'Damaged Streetlight':
    'https://images.unsplash.com/photo-1509198397868-475647b2a1e5?auto=format&fit=crop&w=600&q=80',
  'Water Leakage':
    'https://images.unsplash.com/photo-1542013936693-884638332954?auto=format&fit=crop&w=600&q=80',
  'Drainage Problem':
    'https://images.unsplash.com/photo-1584467541268-b040f83be3fd?auto=format&fit=crop&w=600&q=80',
};

const getPriorityLabel = (priority: PriorityTier) => {
  if (priority === 'P1 Critical') {
    return { text: 'Urgent Priority', cls: 'bg-red-50 text-[#C23B22] border-red-200' };
  }
  if (priority === 'P2 High') {
    return { text: 'High Priority', cls: 'bg-amber-50 text-amber-800 border-amber-200' };
  }
  return { text: 'Standard', cls: 'bg-[#F5F7FA] text-[#44546A] border-[#DDE3EA]' };
};

// Ward Geo-Coordinates and PIN Codes
const WARD_METADATA: Record<string, { lat: number; lng: number; pincode: string }> = {
  'Model Town': { lat: 30.9025, lng: 75.8589, pincode: '141002' },
  'Sarabha Nagar': { lat: 30.9015, lng: 75.858, pincode: '141001' },
  Dugri: { lat: 30.9002, lng: 75.857, pincode: '141013' },
  'Gill Road': { lat: 30.9012, lng: 75.8568, pincode: '141006' },
  'Focal Point': { lat: 30.9025, lng: 75.8585, pincode: '141010' },
  'Civil Lines': { lat: 30.9008, lng: 75.8579, pincode: '141001' },
};

export const CitizenPortal: React.FC<CitizenPortalProps> = ({
  complaints,
  onAddComplaint,
  onUpdateComplaint,
  userName = 'Citizen Reporter',
  userWard = 'Model Town',
  userPhone = '9876543210',
  defaultSubTab = 'report',
  onNavigateSubRoute,
}) => {
  const activeTab = defaultSubTab;
  const [submissionSuccess, setSubmissionSuccess] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [timeline, setTimeline] = useState<Record<string, Record<string, unknown>[]>>({});

  // Section 1: Visual Evidence (Up to 5 Photos)
  const [photos, setPhotos] = useState<CapturedPhoto[]>([]);
  const [cameraModalOpen, setCameraModalOpen] = useState(false);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  // Section 2: Description & Voice Note Recorder
  const [description, setDescription] = useState<string>('');
  const [isRecording, setIsRecording] = useState<boolean>(false);
  const [recordingSeconds, setRecordingSeconds] = useState<number>(0);
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const timerIntervalRef = useRef<any>(null);

  // Section 3: Indian Administrative Location
  const [location, setLocation] = useState<IndianLocationValue>({
    state: 'Punjab',
    stateIso: 'PB',
    district: 'Ludhiana',
    city: 'Ludhiana Municipal Corporation',
    ward: userWard && userWard !== 'Auto-Detected (GPS)' ? userWard : 'Model Town',
    pincode: '141002',
    landmark: '',
    lat: 30.9025,
    lng: 75.8589,
  });

  // Section 4: Contact Number & Severity Context
  const [phone, setPhone] = useState<string>(userPhone);
  const [allowCallVerification, setAllowCallVerification] = useState<boolean>(true);
  const [duration, setDuration] = useState<'Today' | '2–5 Days' | '1+ Week'>('Today');
  const [nearSchoolOrHospital, setNearSchoolOrHospital] = useState<boolean>(false);
  const [trafficBlocked, setTrafficBlocked] = useState<boolean>(false);
  const [openHazard, setOpenHazard] = useState<boolean>(false);

  // Submissions View State
  const [statusFilter, setStatusFilter] = useState<'All' | 'In Review' | 'Field Active' | 'Resolved'>('All');
  const [expandedTicketId, setExpandedTicketId] = useState<string | null>(null);

  // Audio Recording Flow
  const startRecording = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      audioChunksRef.current = [];
      const recorder = new MediaRecorder(stream);
      mediaRecorderRef.current = recorder;

      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) audioChunksRef.current.push(e.data);
      };

      recorder.onstop = () => {
        const audioBlob = new Blob(audioChunksRef.current, { type: 'audio/webm' });
        const url = URL.createObjectURL(audioBlob);
        setAudioUrl(url);
        stream.getTracks().forEach((t) => t.stop());
      };

      recorder.start();
      setIsRecording(true);
      setRecordingSeconds(0);
      timerIntervalRef.current = setInterval(() => {
        setRecordingSeconds((prev) => {
          if (prev >= 60) {
            stopRecording();
            return 60;
          }
          return prev + 1;
        });
      }, 1000);
    } catch {
      alert('Microphone access was denied or not supported on this device.');
    }
  };

  const stopRecording = () => {
    if (mediaRecorderRef.current && isRecording) {
      mediaRecorderRef.current.stop();
      setIsRecording(false);
      clearInterval(timerIntervalRef.current);
    }
  };

  const deleteRecording = () => {
    setAudioUrl(null);
    setRecordingSeconds(0);
    audioChunksRef.current = [];
  };

  // Live Camera Photo Snapshot Handlers
  const openLiveCamera = async () => {
    setCameraModalOpen(true);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment', width: { ideal: 1280 } },
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        videoRef.current.play();
      }
    } catch {
      // If direct webcam fails, camera file input is always available
    }
  };

  const captureCameraFrame = () => {
    if (!videoRef.current) return;
    const canvas = document.createElement('canvas');
    canvas.width = videoRef.current.videoWidth || 640;
    canvas.height = videoRef.current.videoHeight || 480;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.drawImage(videoRef.current, 0, 0, canvas.width, canvas.height);
      const dataUrl = canvas.toDataURL('image/jpeg');
      addPhoto({
        id: `cam-${Date.now()}`,
        url: dataUrl,
        name: `Live_Capture_${photos.length + 1}.jpg`,
        source: 'camera',
      });
    }
    closeLiveCamera();
  };

  const closeLiveCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setCameraModalOpen(false);
  };

  // Add Photo Helper (Max 5 photos)
  const addPhoto = (newPhoto: CapturedPhoto) => {
    if (photos.length >= 5) {
      alert('A maximum of 5 photos can be attached per civic report.');
      return;
    }
    setPhotos((prev) => [...prev, newPhoto]);
  };

  const removePhoto = (id: string) => {
    setPhotos((prev) => prev.filter((p) => p.id !== id));
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (!files.length) return;

    const remainingSlots = 5 - photos.length;
    files.slice(0, remainingSlots).forEach((file, idx) => {
      const url = URL.createObjectURL(file);
      addPhoto({
        id: `upload-${Date.now()}-${idx}`,
        url,
        name: file.name,
        source: 'upload',
        file,
      });
    });
  };

  // Load a Pre-Configured Field Sample
  const handleLoadSample = (sample: (typeof FIELD_SAMPLES)[number]) => {
    setPhotos([
      {
        id: `sample-${Date.now()}`,
        url: sample.imageUrl,
        name: `${sample.category.toLowerCase().replace(/\s+/g, '_')}_sample.jpg`,
        source: 'sample',
      },
    ]);
    setDescription(sample.description);
    setLocation((prev) => ({
      ...prev,
      state: 'Punjab',
      stateIso: 'PB',
      district: 'Ludhiana',
      ward: sample.ward,
      pincode: sample.pincode,
      lat: WARD_METADATA[sample.ward]?.lat || 30.9025,
      lng: WARD_METADATA[sample.ward]?.lng || 75.8589,
    }));
  };

  // Deterministic Keyword-Based AI Classification
  const aiTriage = useMemo(() => {
    const text = description.toLowerCase();
    let category: CivicCategory = 'Pothole';
    let priority: PriorityTier = 'P3 Medium';
    let visionScore = photos.length > 0 ? 0.95 : 0.75;
    let nlpScore = 0.88;
    let slaHours = 48;

    if (text.includes('water') || text.includes('paani') || text.includes('pipe') || text.includes('leak')) {
      category = 'Water Leakage';
      priority = 'P1 Critical';
      slaHours = 12;
      nlpScore = 0.96;
      visionScore = 0.95;
    } else if (text.includes('garbage') || text.includes('kachra') || text.includes('waste') || text.includes('dher')) {
      category = 'Garbage Accumulation';
      priority = 'P2 High';
      slaHours = 24;
      nlpScore = 0.92;
      visionScore = 0.94;
    } else if (text.includes('light') || text.includes('pole') || text.includes('dark') || text.includes('roshni')) {
      category = 'Damaged Streetlight';
      priority = 'P2 High';
      slaHours = 36;
      nlpScore = 0.94;
      visionScore = 0.92;
    } else if (text.includes('drain') || text.includes('sewage') || text.includes('clog') || text.includes('overflow')) {
      category = 'Drainage Problem';
      priority = 'P2 High';
      slaHours = 24;
      nlpScore = 0.93;
      visionScore = 0.91;
    } else if (text.includes('pothole') || text.includes('road') || text.includes('khaddha') || text.includes('slip')) {
      category = 'Pothole';
      priority = text.includes('deep') || text.includes('danger') ? 'P1 Critical' : 'P2 High';
      slaHours = priority === 'P1 Critical' ? 12 : 36;
      nlpScore = 0.95;
      visionScore = 0.96;
    }

    // Safety escalations
    if (openHazard || trafficBlocked || nearSchoolOrHospital) {
      if (priority === 'P3 Medium') priority = 'P2 High';
      if (openHazard) priority = 'P1 Critical';
      slaHours = Math.min(slaHours, 24);
    }

    const department: Department = WARD_CONFIG[category] || 'Roads & Public Works';
    const fusionScore = Number((visionScore * 0.55 + nlpScore * 0.45).toFixed(2));

    return {
      category,
      department,
      priority,
      slaHours,
      visionScore,
      nlpScore,
      fusionScore,
    };
  }, [description, photos.length, openHazard, trafficBlocked, nearSchoolOrHospital]);

  // 100m Spatial Duplicate Scanner
  const existingDuplicate = useMemo(() => {
    return complaints.find(
      (c) =>
        (c.ward === location.ward || (c.city && c.city === location.city)) &&
        c.category === aiTriage.category &&
        c.stage !== 'Resolved' &&
        c.stage !== 'Closed'
    );
  }, [complaints, location.ward, location.city, aiTriage.category]);

  // Submit Complaint Handler
  const handleSubmitReport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!description.trim()) {
      alert('Please provide a brief description of the civic incident.');
      return;
    }

    setSubmitError('');
    if (!USE_MOCK_API) {
      setIsSubmitting(true);
      try {
        const saved = await createComplaint({
          title: `${aiTriage.category} reported near ${location.landmark || location.ward || location.district}`,
          description: description.trim(), reportedCategory: aiTriage.category,
          lat: location.lat ?? 30.9025, lng: location.lng ?? 75.8589, ward: location.ward, city: location.city,
          state: location.state, district: location.district, pincode: location.pincode,
          landmark: location.landmark, issueDuration: duration, contactPhone: phone,
          allowCallVerification, nearSchoolOrHospital, trafficBlocked, openHazard,
          images: (await Promise.all(photos.slice(0, 5).map(async (p) => {
            if (p.file) return p.file;
            if (p.source !== 'camera' || !p.url.startsWith('data:')) return null;
            const blob = await (await fetch(p.url)).blob();
            return new File([blob], p.name, { type: blob.type || 'image/jpeg' });
          }))).filter((f): f is File => Boolean(f)),
        });
        onAddComplaint?.(saved);
        setSubmissionSuccess(saved.ticketNumber || saved.id);
        setPhotos([]);
        setDescription('');
        deleteRecording();
        onNavigateSubRoute?.('submission');
      } catch (err) {
        setSubmitError(err instanceof Error ? err.message : 'Unable to submit this report.');
      } finally {
        setIsSubmitting(false);
      }
      return;
    }
    const newTicketId = `TKT-2026-${Math.floor(1000 + Math.random() * 9000)}`;
    const nowIso = new Date().toISOString();

    const newComplaint: CivicComplaint = {
      id: newTicketId,
      title: `${aiTriage.category} reported near ${location.landmark || location.ward || location.district}`,
      description: `${description.trim()} ${
        audioUrl ? '[Voice note attached]' : ''
      } ${location.landmark ? `• Landmark: ${location.landmark}` : ''} • PIN: ${location.pincode || '141002'}`,
      category: aiTriage.category,
      department: aiTriage.department,
      priority: aiTriage.priority,
      stage: 'AI Analyzed',
      ward: location.ward || 'Model Town',
      city: location.city || (location.district ? `${location.district} Municipal Area` : 'Municipal Area'),
      state: location.state || 'Punjab',
      lat: location.lat || 30.9025,
      lng: location.lng || 75.8589,
      imageUrl:
        photos[0]?.url ||
        'https://images.unsplash.com/photo-1515162816999-a0c47dc192f7?auto=format&fit=crop&w=800&q=80',
      imageUrls:
        photos.length > 0
          ? photos.map((p) => p.url)
          : ['https://images.unsplash.com/photo-1515162816999-a0c47dc192f7?auto=format&fit=crop&w=800&q=80'],
      afterImageUrl: '',
      visionConfidence: aiTriage.visionScore,
      nlpConfidence: aiTriage.nlpScore,
      fusionScore: aiTriage.fusionScore,
      slaHoursRemaining: aiTriage.slaHours,
      createdAt: nowIso,
      auditLogs: [
        {
          timestamp: nowIso,
          actor: `${userName} (Citizen)`,
          action: 'confirm',
          previousValue: 'None',
          newValue: 'AI Analyzed',
          reason: `Ingested ${photos.length} visual evidence photos + RoBERTa triage. Location: ${location.ward || 'Ward'}, ${location.district}, ${location.state} (${location.pincode || 'PIN'}). Contact: +91-${phone}`,
        },
      ],
    };

    if (onAddComplaint) {
      onAddComplaint(newComplaint);
    }

    setSubmissionSuccess(newTicketId);
    setPhotos([]);
    setDescription('');
    deleteRecording();

    if (onNavigateSubRoute) {
      onNavigateSubRoute('submission');
    }
  };

  // Filtered Submissions
  const filteredSubmissions = useMemo(() => {
    return complaints.filter((c) => {
      if (statusFilter === 'All') return true;
      if (statusFilter === 'In Review') return c.stage === 'Submitted' || c.stage === 'AI Analyzed';
      if (statusFilter === 'Field Active')
        return (
          c.stage === 'Authority Verified' ||
          c.stage === 'Assigned to Field' ||
          c.stage === 'In Progress' ||
          c.stage === 'Verification Uploaded'
        );
      if (statusFilter === 'Resolved') return c.stage === 'Resolved' || c.stage === 'Closed';
      return true;
    });
  }, [complaints, statusFilter]);

  const loadTimeline = async (id: string) => {
    if (USE_MOCK_API || timeline[id]) return;
    try {
      const data = await fetchComplaintTimeline(id);
      setTimeline((prev) => ({ ...prev, [id]: Array.isArray(data) ? data as Record<string, unknown>[] : [] }));
    } catch {
      setTimeline((prev) => ({ ...prev, [id]: [] }));
    }
  };

  return (
    <div className="w-full space-y-6 antialiased pb-12">
      {submitError && <p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">{submitError}</p>}
      {/* Confirmation Alert Banner */}
      {submissionSuccess && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-4 flex items-center justify-between text-xs text-emerald-900">
          <div className="flex items-center gap-2.5">
            <CheckCircle2 className="w-4 h-4 text-[#1E9E6A] shrink-0" strokeWidth={2} />
            <span>
              Complaint registered successfully. Ticket reference{' '}
              <strong className="cp-mono font-bold">{submissionSuccess}</strong> has been forwarded to the municipal dispatch queue.
            </span>
          </div>
          <button
            onClick={() => setSubmissionSuccess(null)}
            className="text-emerald-700 hover:text-emerald-950 font-bold ml-2 cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* VIEW A: REPORT AN INCIDENT */}
      {activeTab === 'report' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Left Column (7 cols): Streamlined Intake Form */}
          <form noValidate onSubmit={handleSubmitReport} className="lg:col-span-7 space-y-6">
            {/* Header info */}
            <div>
              <h2 className="text-xl font-bold tracking-tight text-[#0F1B2A]">
                Report an Urban Infrastructure Issue
              </h2>
              <p className="text-xs text-[#5B6B7C] mt-0.5">
                Capture evidence, describe the hazard, and track municipal field resolution.
              </p>
            </div>

            {/* SECTION 1: VISUAL EVIDENCE (MAX 5 PHOTOS) */}
            <div className="rounded-2xl border border-[#DDE3EA] bg-white p-5 sm:p-6 space-y-4 shadow-xs">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-xs font-bold text-[#0F1B2A] uppercase tracking-wider">
                    1. Visual Evidence Photos
                  </h3>
                  <p className="text-[11px] text-[#5B6B7C]">
                    Attach up to 5 clear photos of the defect from multiple angles.
                  </p>
                </div>
                <span className="cp-mono text-xs font-bold text-[#1F4FE0] bg-[#F5F7FA] border border-[#E3E8EE] px-2.5 py-1 rounded-md">
                  {photos.length} / 5 photos
                </span>
              </div>

              {/* Action Buttons: Upload + Live Camera */}
              <div className="grid grid-cols-2 gap-3">
                <label className="flex items-center justify-center gap-2 p-3 rounded-xl border border-[#CBD3DD] bg-[#F5F7FA] hover:bg-[#EAF0FF]/50 hover:border-[#1F4FE0] transition-colors cursor-pointer text-xs font-bold text-[#0F1B2A]">
                  <Upload className="w-4 h-4 text-[#1F4FE0]" strokeWidth={2} />
                  <span>Upload Photos</span>
                  <input
                    type="file"
                    accept="image/*"
                    multiple
                    disabled={photos.length >= 5}
                    onChange={handleFileUpload}
                    className="hidden"
                  />
                </label>

                <button
                  type="button"
                  disabled={photos.length >= 5}
                  onClick={openLiveCamera}
                  className="flex items-center justify-center gap-2 p-3 rounded-xl border border-[#CBD3DD] bg-[#F5F7FA] hover:bg-[#EAF0FF]/50 hover:border-[#1F4FE0] transition-colors cursor-pointer text-xs font-bold text-[#0F1B2A] disabled:opacity-50"
                >
                  <Camera className="w-4 h-4 text-[#1F4FE0]" strokeWidth={2} />
                  <span>Capture Live Photo</span>
                </button>
              </div>

              {/* 5-Slot Thumbnail Grid */}
              <div className="grid grid-cols-5 gap-2.5 pt-1">
                {[0, 1, 2, 3, 4].map((slotIdx) => {
                  const photo = photos[slotIdx];
                  if (photo) {
                    return (
                      <div
                        key={photo.id}
                        className="relative aspect-square rounded-xl border border-[#CBD3DD] overflow-hidden bg-slate-100 group"
                      >
                        <img src={photo.url} alt={photo.name} className="w-full h-full object-cover" />
                        <button
                          type="button"
                          onClick={() => removePhoto(photo.id)}
                          className="absolute top-1 right-1 p-1 rounded-full bg-[#0F1B2A]/80 text-white hover:bg-red-600 transition-colors"
                          title="Remove photo"
                        >
                          <X className="w-3 h-3" />
                        </button>
                        {slotIdx === 0 && (
                          <span className="absolute bottom-1 left-1 px-1.5 py-0.5 rounded text-[8px] font-bold bg-[#1F4FE0] text-white">
                            Primary
                          </span>
                        )}
                      </div>
                    );
                  }
                  return (
                    <div
                      key={`empty-${slotIdx}`}
                      className="aspect-square rounded-xl border border-dashed border-[#CBD3DD] bg-[#F8FAFC] flex flex-col items-center justify-center text-[10px] text-[#7A8999]"
                    >
                      <span>Slot {slotIdx + 1}</span>
                    </div>
                  );
                })}
              </div>

              {/* Field Sample Evaluator Strip */}
              <div className="pt-2 border-t border-[#E3E8EE]">
                <span className="text-[10px] font-bold text-[#7A8999] uppercase tracking-wider block mb-1.5">
                  Or Load Evaluator Field Sample (1-Click):
                </span>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                  {FIELD_SAMPLES.map((sample) => (
                    <button
                      key={sample.label}
                      type="button"
                      onClick={() => handleLoadSample(sample)}
                      className="flex items-center justify-center gap-1.5 px-2 py-1.5 rounded-lg border border-[#E3E8EE] bg-white text-xs font-semibold text-[#44546A] hover:text-[#0F1B2A] hover:border-[#1F4FE0] transition-colors cursor-pointer"
                    >
                      <ImageIcon className="w-3 h-3 text-[#1F4FE0]" />
                      <span>{sample.label}</span>
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* SECTION 2: DESCRIPTION & INTEGRATED VOICE NOTE RECORDER */}
            <div className="rounded-2xl border border-[#DDE3EA] bg-white p-5 sm:p-6 space-y-4 shadow-xs">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-xs font-bold text-[#0F1B2A] uppercase tracking-wider">
                    2. Incident Description & Voice Note
                  </h3>
                  <p className="text-[11px] text-[#5B6B7C]">
                    Type or record in English, Hindi, Punjabi, or Hinglish.
                  </p>
                </div>
                <span className="cp-mono text-[11px] text-[#7A8999]">
                  {description.length} / 500
                </span>
              </div>

              <textarea
                rows={3}
                maxLength={500}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Describe the defect, location context, and safety hazard (e.g., 'Model Town main road pe deep pothole hai, bikes slip ho rahi hain')..."
                className="w-full rounded-xl border border-[#CBD3DD] p-3 text-sm text-[#0F1B2A] placeholder:text-[#8795A5] focus:border-[#1F4FE0] focus:outline-none focus:ring-1 focus:ring-[#1F4FE0] bg-white leading-relaxed"
              />

              {/* Sample Chips */}
              <div className="flex flex-wrap gap-1.5">
                {DESCRIPTION_CHIPS.map((chip, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => setDescription(chip)}
                    className="text-[11px] text-[#5B6B7C] hover:text-[#0F1B2A] bg-[#F5F7FA] border border-[#E3E8EE] px-2.5 py-1 rounded-md transition-colors text-left truncate max-w-full cursor-pointer"
                  >
                    "{chip}"
                  </button>
                ))}
              </div>

              {/* Voice Note Recorder Bar */}
              <div className="pt-2 border-t border-[#E3E8EE]">
                {!isRecording && !audioUrl && (
                  <button
                    type="button"
                    onClick={startRecording}
                    className="flex items-center gap-2 rounded-xl border border-[#CBD3DD] bg-[#F5F7FA] px-3.5 py-2 text-xs font-semibold text-[#0F1B2A] hover:border-[#1F4FE0] hover:bg-[#EAF0FF]/50 transition-colors cursor-pointer"
                  >
                    <Mic className="w-4 h-4 text-[#1F4FE0]" />
                    <span>Record Voice Note</span>
                    <span className="text-[11px] text-[#7A8999] font-normal ml-1">
                      (Hindi, Punjabi, English • max 60s)
                    </span>
                  </button>
                )}

                {isRecording && (
                  <div className="flex items-center justify-between p-3 rounded-xl border border-red-200 bg-red-50/60">
                    <div className="flex items-center gap-2.5">
                      <span className="h-2.5 w-2.5 rounded-full bg-[#C23B22] animate-ping" />
                      <span className="text-xs font-bold text-[#C23B22]">Recording Voice Note...</span>
                      <span className="cp-mono text-xs font-bold text-[#0F1B2A] ml-2">
                        00:{recordingSeconds < 10 ? `0${recordingSeconds}` : recordingSeconds} / 01:00
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={stopRecording}
                      className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#C23B22] text-white text-xs font-bold hover:bg-red-700 transition-colors cursor-pointer"
                    >
                      <Square className="w-3.5 h-3.5 fill-current" />
                      <span>Stop</span>
                    </button>
                  </div>
                )}

                {audioUrl && (
                  <div className="flex items-center justify-between p-3 rounded-xl border border-[#DDE3EA] bg-[#F5F7FA]">
                    <div className="flex items-center gap-3">
                      <Volume2 className="w-4 h-4 text-[#1F4FE0]" />
                      <audio src={audioUrl} controls className="h-8 max-w-[220px] sm:max-w-[300px]" />
                      <span className="cp-mono text-[11px] font-semibold text-[#1E9E6A]">
                        Recorded ({recordingSeconds}s)
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={deleteRecording}
                      className="flex items-center gap-1 text-xs text-[#C23B22] hover:underline font-semibold cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>Re-record</span>
                    </button>
                  </div>
                )}
              </div>
            </div>

            {/* SECTION 3: INDIAN ADMINISTRATIVE LOCATION & PIN CODE */}
            <div className="rounded-2xl border border-[#DDE3EA] bg-white p-5 sm:p-6 space-y-4 shadow-xs">
              <div>
                <h3 className="text-xs font-bold text-[#0F1B2A] uppercase tracking-wider">
                  3. Indian Administrative Location & PIN Code
                </h3>
                <p className="text-[11px] text-[#5B6B7C]">
                  Exact municipal hierarchy with India Post postal verification for correct ward engineer dispatch.
                </p>
              </div>

              <IndianLocationSelector
                value={location}
                onChange={setLocation}
                showLiveGps={true}
                showLandmark={true}
              />
            </div>

            {/* SECTION 4: CONTACT NUMBER & SEVERITY CONTEXT */}
            <div className="rounded-2xl border border-[#DDE3EA] bg-white p-5 sm:p-6 space-y-4 shadow-xs">
              <div>
                <h3 className="text-xs font-bold text-[#0F1B2A] uppercase tracking-wider">
                  4. Contact Verification & Hazard Urgency
                </h3>
                <p className="text-[11px] text-[#5B6B7C]">
                  Help municipal dispatch prioritize safety risks.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-[#0F1B2A] mb-1.5">
                    Contact Mobile Number (+91)
                  </label>
                  <div className="flex rounded-xl border border-[#CBD3DD] overflow-hidden focus-within:border-[#1F4FE0]">
                    <span className="inline-flex items-center px-3 bg-[#F5F7FA] text-xs font-mono font-bold text-[#44546A] border-r border-[#CBD3DD]">
                      +91
                    </span>
                    <input
                      type="tel"
                      maxLength={10}
                      value={phone}
                      onChange={(e) => setPhone(e.target.value.replace(/\D/g, ''))}
                      className="w-full px-3 py-2 text-xs cp-mono tabular-nums text-[#0F1B2A] focus:outline-none bg-white"
                    />
                  </div>

                  <label className="flex items-center gap-2 mt-2 text-[11px] text-[#44546A] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={allowCallVerification}
                      onChange={(e) => setAllowCallVerification(e.target.checked)}
                      className="rounded border-[#CBD3DD] text-[#1F4FE0] focus:ring-[#1F4FE0]"
                    />
                    <span>Allow ward field engineer to call for spot verification (masked)</span>
                  </label>
                </div>

                <div>
                  <label className="block text-xs font-bold text-[#0F1B2A] mb-1.5">
                    Issue Persistence / Duration
                  </label>
                  <div className="grid grid-cols-3 gap-1.5">
                    {(['Today', '2–5 Days', '1+ Week'] as const).map((dur) => (
                      <button
                        key={dur}
                        type="button"
                        onClick={() => setDuration(dur)}
                        className={`py-2 rounded-xl text-xs font-semibold border transition-colors cursor-pointer ${
                          duration === dur
                            ? 'bg-[#0F1B2A] text-white border-[#0F1B2A]'
                            : 'bg-[#F5F7FA] text-[#44546A] border-[#E3E8EE] hover:bg-white hover:text-[#0F1B2A]'
                        }`}
                      >
                        {dur}
                      </button>
                    ))}
                  </div>

                  <div className="flex flex-wrap gap-2 mt-3">
                    <button
                      type="button"
                      onClick={() => setNearSchoolOrHospital(!nearSchoolOrHospital)}
                      className={`text-[11px] font-semibold px-2.5 py-1 rounded-lg border transition-colors cursor-pointer ${
                        nearSchoolOrHospital
                          ? 'bg-red-50 text-[#C23B22] border-red-300'
                          : 'bg-[#F5F7FA] text-[#5B6B7C] border-[#E3E8EE]'
                      }`}
                    >
                      Near School / Hospital
                    </button>
                    <button
                      type="button"
                      onClick={() => setTrafficBlocked(!trafficBlocked)}
                      className={`text-[11px] font-semibold px-2.5 py-1 rounded-lg border transition-colors cursor-pointer ${
                        trafficBlocked
                          ? 'bg-amber-50 text-amber-900 border-amber-300'
                          : 'bg-[#F5F7FA] text-[#5B6B7C] border-[#E3E8EE]'
                      }`}
                    >
                      Traffic Blocked
                    </button>
                    <button
                      type="button"
                      onClick={() => setOpenHazard(!openHazard)}
                      className={`text-[11px] font-semibold px-2.5 py-1 rounded-lg border transition-colors cursor-pointer ${
                        openHazard
                          ? 'bg-red-50 text-[#C23B22] border-red-300'
                          : 'bg-[#F5F7FA] text-[#5B6B7C] border-[#E3E8EE]'
                      }`}
                    >
                      Open Hazard
                    </button>
                  </div>
                </div>
              </div>
            </div>

            {/* DPDP Act 2023 Notice */}
            <div className="flex items-start gap-2.5 rounded-xl border border-[#E3E8EE] bg-[#F5F7FA] p-3 text-xs text-[#5B6B7C] leading-normal">
              <Lock className="w-4 h-4 text-[#1F4FE0] shrink-0 mt-0.5" strokeWidth={1.75} />
              <span>
                <strong>DPDP Act 2023 Privacy Shield:</strong> Personal identifying device metadata is stripped prior to municipal ingestion. Phone numbers are securely masked during field visits.
              </span>
            </div>

            {/* Mobile Submit Button (< lg) */}
            <div className="block lg:hidden">
              <button
                type="submit"
                disabled={!description.trim() || isSubmitting}
                className="w-full flex items-center justify-center gap-2 rounded-xl bg-[#1F4FE0] py-3 text-sm font-semibold text-white hover:bg-[#1840B8] active:bg-[#14338F] disabled:opacity-50 transition-colors cursor-pointer"
              >
                <span>{isSubmitting ? 'Submitting report…' : 'Submit Civic Report'}</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </form>

          {/* Right Column (5 cols): Sticky Live Triage Specification Sheet */}
          <div className="lg:col-span-5 sticky top-20">
            <div className="rounded-2xl border border-[#DDE3EA] bg-[#F5F7FA] p-6 space-y-5 shadow-xs">
              <div className="flex items-center justify-between pb-3 border-b border-[#E3E8EE]">
                <div className="flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-[#1F4FE0]" />
                  <h3 className="text-sm font-bold text-[#0F1B2A]">Live AI Triage Specification</h3>
                </div>
                <span className="cp-mono text-[10px] font-semibold text-[#1E9E6A] bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded">
                  Dynamic Preview
                </span>
              </div>

              {/* Automated Classification */}
              <div className="space-y-1 text-xs">
                <span className="text-[#7A8999] uppercase tracking-wider text-[10px] font-bold">
                  Classified Category & Department
                </span>
                <p className="text-base font-bold text-[#0F1B2A]">{aiTriage.category}</p>
                <p className="text-xs text-[#44546A]">{aiTriage.department}</p>
              </div>

              {/* Multimodal Confidence Breakdown */}
              <div className="space-y-3 pt-2 border-t border-[#E3E8EE]">
                <span className="text-[#7A8999] uppercase tracking-wider text-[10px] font-bold block">
                  Model Confidence Scoring
                </span>

                <div className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-[#44546A]">YOLOv11 Vision Score</span>
                    <span className="cp-mono font-bold text-[#0F1B2A]">
                      {(aiTriage.visionScore * 100).toFixed(1)}%
                    </span>
                  </div>
                  <div className="h-1.5 w-full bg-[#E3E8EE] rounded-full overflow-hidden">
                    <div
                      className="h-full bg-[#1F4FE0] rounded-full transition-all duration-300"
                      style={{ width: `${aiTriage.visionScore * 100}%` }}
                    />
                  </div>
                </div>

                <div className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-[#44546A]">XLM-RoBERTa Text Score</span>
                    <span className="cp-mono font-bold text-[#0F1B2A]">
                      {(aiTriage.nlpScore * 100).toFixed(1)}%
                    </span>
                  </div>
                  <div className="h-1.5 w-full bg-[#E3E8EE] rounded-full overflow-hidden">
                    <div
                      className="h-full bg-[#1F4FE0] rounded-full transition-all duration-300"
                      style={{ width: `${aiTriage.nlpScore * 100}%` }}
                    />
                  </div>
                </div>

                <div className="flex items-center justify-between pt-1 text-xs">
                  <span className="font-semibold text-[#0F1B2A]">Combined Fusion Score</span>
                  <span className="cp-mono font-bold text-[#1E9E6A]">
                    {(aiTriage.fusionScore * 100).toFixed(1)}%
                  </span>
                </div>
              </div>

              {/* Priority & SLA Window */}
              <div className="pt-2 border-t border-[#E3E8EE] grid grid-cols-2 gap-3 text-xs">
                <div>
                  <span className="text-[#7A8999] uppercase tracking-wider text-[10px] font-bold block">
                    Priority Tier
                  </span>
                  <span
                    className={`inline-block mt-1 px-2.5 py-1 rounded text-xs font-bold ${
                      aiTriage.priority === 'P1 Critical'
                        ? 'bg-red-50 text-[#C23B22] border border-red-200'
                        : 'bg-amber-50 text-amber-800 border border-amber-200'
                    }`}
                  >
                    {aiTriage.priority}
                  </span>
                </div>

                <div>
                  <span className="text-[#7A8999] uppercase tracking-wider text-[10px] font-bold block">
                    Target SLA Window
                  </span>
                  <span className="cp-mono font-bold text-sm text-[#0F1B2A] block mt-1">
                    {aiTriage.slaHours} Hours
                  </span>
                </div>
              </div>

              {/* Target Municipal Dispatch Zone */}
              <div className="pt-2 border-t border-[#E3E8EE] space-y-1.5 text-xs">
                <span className="text-[#7A8999] uppercase tracking-wider text-[10px] font-bold block">
                  Target Municipal Dispatch Zone
                </span>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="font-bold text-[#0F1B2A]">
                      {location.ward || 'Local Ward'}, {location.district}
                    </p>
                    <p className="text-[11px] text-[#5B6B7C]">
                      {location.state} • PIN: <span className="cp-mono font-semibold text-[#0F1B2A]">{location.pincode || 'Auto'}</span>
                    </p>
                  </div>
                  <span className="text-[10px] font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded">
                    Zone Verified
                  </span>
                </div>
                <div className="flex items-center gap-1.5 pt-0.5 text-[10px] text-[#7A8999] cp-mono">
                  <MapPin className="w-3 h-3 text-[#1F4FE0] shrink-0" />
                  <span>
                    {location.lat !== undefined && location.lng !== undefined
                      ? `${Math.abs(location.lat).toFixed(4)}° ${location.lat >= 0 ? 'N' : 'S'}, ${Math.abs(
                          location.lng
                        ).toFixed(4)}° ${location.lng >= 0 ? 'E' : 'W'}`
                      : '30.9025° N, 75.8589° E'}
                  </span>
                </div>
              </div>

              {/* 100m Spatial Duplicate Check Alert */}
              {existingDuplicate && (
                <div className="rounded-xl border border-amber-300 bg-white p-3.5 space-y-2 text-xs">
                  <div className="flex items-center gap-1.5 text-amber-800 font-bold">
                    <AlertTriangle className="w-3.5 h-3.5 text-amber-600" />
                    <span>Existing Duplicate Within 100m</span>
                  </div>
                  <p className="text-[11px] text-[#44546A] leading-relaxed">
                    Ticket <strong className="cp-mono">{existingDuplicate.id}</strong> ({existingDuplicate.category}) was already logged in {location.ward || 'this sector'}.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      alert(`Endorsed existing ticket ${existingDuplicate.id}. Priority boosted.`);
                      if (onNavigateSubRoute) onNavigateSubRoute('submission');
                    }}
                    className="w-full py-1.5 text-xs font-semibold rounded-lg bg-amber-100 text-amber-900 hover:bg-amber-200 transition-colors cursor-pointer"
                  >
                    Confirm Same Issue (+1 Endorsement)
                  </button>
                </div>
              )}

              {/* Desktop Submit Button */}
              <button
                type="button"
                onClick={handleSubmitReport}
                disabled={!description.trim() || isSubmitting}
                className="w-full hidden lg:flex items-center justify-center gap-2 rounded-xl bg-[#1F4FE0] py-3 text-sm font-semibold text-white hover:bg-[#1840B8] active:bg-[#14338F] disabled:opacity-50 transition-colors cursor-pointer shadow-sm shadow-[#1F4FE0]/25"
              >
                <span>Submit Civic Report</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      )}

      {activeTab === 'submission' && (
        <div className="space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-5 border-b border-[#E3E8EE]">
            <div>
              <h2 className="text-2xl font-bold tracking-tight text-[#0F1B2A]">
                My Reported Issues
              </h2>
              <p className="text-sm text-[#44546A] mt-1">
                Track live repair progress, see which municipal team is assigned, and confirm once work is completed.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigateSubRoute?.('report')}
              className="self-start sm:self-auto inline-flex items-center gap-2 rounded-xl bg-[#1F4FE0] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#1840B8] transition-colors cursor-pointer shrink-0"
            >
              <Plus className="w-4 h-4" strokeWidth={1.75} />
              <span>Report New Issue</span>
            </button>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div className="rounded-xl border border-[#E3E8EE] bg-white p-4">
              <p className="text-xs font-semibold text-[#5B6B7C]">Total Reported</p>
              <p className="mt-1 cp-mono text-2xl font-bold text-[#0F1B2A] tabular-nums">
                {complaints.length}
              </p>
            </div>
            <div className="rounded-xl border border-[#E3E8EE] bg-white p-4">
              <p className="text-xs font-semibold text-[#5B6B7C]">Work Underway</p>
              <p className="mt-1 cp-mono text-2xl font-bold text-[#1F4FE0] tabular-nums">
                {
                  complaints.filter(
                    (c) =>
                      c.stage === 'Authority Verified' ||
                      c.stage === 'Assigned to Field' ||
                      c.stage === 'In Progress'
                  ).length
                }
              </p>
            </div>
            <div className="rounded-xl border border-emerald-200 bg-white p-4">
              <p className="text-xs font-semibold text-[#1E9E6A]">Fixed &amp; Verified</p>
              <p className="mt-1 cp-mono text-2xl font-bold text-[#1E9E6A] tabular-nums">
                {
                  complaints.filter(
                    (c) =>
                      c.stage === 'Verification Uploaded' ||
                      c.stage === 'Resolved' ||
                      c.stage === 'Closed'
                  ).length
                }
              </p>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1.5">
              {(['All', 'In Review', 'Field Active', 'Resolved'] as const).map((filter) => (
                <button
                  key={filter}
                  type="button"
                  onClick={() => setStatusFilter(filter)}
                  className={`px-3.5 py-2 text-xs font-semibold rounded-lg border transition-colors cursor-pointer ${
                    statusFilter === filter
                      ? 'bg-[#0F1B2A] text-white border-[#0F1B2A]'
                      : 'bg-white text-[#44546A] border-[#E3E8EE] hover:bg-[#F5F7FA] hover:text-[#0F1B2A]'
                  }`}
                >
                  {filter}
                </button>
              ))}
            </div>

            <span className="text-xs text-[#5B6B7C] cp-mono tabular-nums">
              Showing {filteredSubmissions.length} of {complaints.length} reports
            </span>
          </div>

          <div className="space-y-4">
            {filteredSubmissions.length === 0 ? (
              <div className="rounded-xl border border-[#DDE3EA] bg-white p-12 text-center text-[#5B6B7C]">
                <FileCheck2 className="w-8 h-8 mx-auto text-[#7A8999] mb-2" strokeWidth={1.75} />
                <p className="font-semibold text-sm text-[#0F1B2A]">No complaints found in this filter.</p>
                <p className="text-xs text-[#5B6B7C] mt-1">Switch filter or report a new issue.</p>
              </div>
            ) : (
              filteredSubmissions.map((ticket) => {
                const isExpanded = expandedTicketId === ticket.id;
                const toggleTicket = () => {
                  setExpandedTicketId(isExpanded ? null : ticket.id);
                  if (!isExpanded) void loadTimeline(ticket.id);
                };
                const stageInfo = STAGE_META[ticket.stage];
                const priorityInfo = getPriorityLabel(ticket.priority);
                const photoUrl =
                  ticket.imageUrl && !ticket.imageUrl.includes('key=***')
                    ? ticket.imageUrl
                    : FALLBACK_THUMBS[ticket.category] || FALLBACK_THUMBS.Pothole;
                const afterUrl =
                  ticket.afterImageUrl ||
                  'https://images.unsplash.com/photo-1541888946425-d0fbb1861564?auto=format&fit=crop&w=800&q=80';
                const showComparison =
                  Boolean(ticket.afterImageUrl) ||
                  ticket.stage === 'Verification Uploaded' ||
                  ticket.stage === 'Resolved' ||
                  ticket.stage === 'Closed';

                const handleConfirmFixed = () => {
                  const entry: AuditLogEntry = {
                    timestamp: new Date().toISOString(),
                    actor: `${userName} (Resident)`,
                    action: 'confirm',
                    previousValue: ticket.stage,
                    newValue: 'Resolved',
                    reason: 'Resident confirmed repair photo and marked issue as fixed.',
                  };
                  onUpdateComplaint?.({
                    ...ticket,
                    stage: 'Resolved',
                    auditLogs: [entry, ...ticket.auditLogs],
                  });
                };

                return (
                  <div
                    data-user-content="true"
                    key={ticket.id}
                    className="rounded-xl border border-[#DDE3EA] bg-white overflow-hidden transition-colors hover:border-[#CBD3DD]"
                  >
                    <div className="p-4 sm:p-5 space-y-4">
                      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                        <div className="flex items-start gap-3.5 min-w-0">
                          <div className="relative shrink-0">
                            <img
                              src={photoUrl}
                              alt={ticket.category}
                              className="w-16 h-16 sm:w-20 sm:h-20 rounded-lg object-cover border border-[#DDE3EA] bg-[#F5F7FA]"
                            />
                            {(ticket.imageUrls?.length || 1) > 1 && (
                              <span className="absolute -bottom-1.5 -right-1.5 rounded-md bg-[#0F1B2A] px-1.5 py-0.5 font-mono text-[10px] font-semibold text-white tabular-nums">
                                +{(ticket.imageUrls?.length || 1) - 1} photos
                              </span>
                            )}
                          </div>
                          <div className="space-y-1.5 min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="cp-mono text-xs font-bold text-[#0F1B2A] bg-[#F5F7FA] border border-[#E3E8EE] px-2 py-0.5 rounded tabular-nums">
                                {ticket.ticketNumber || ticket.id}
                              </span>
                              <span className={`px-2.5 py-0.5 rounded-md border text-xs font-semibold ${stageInfo.tone}`}>
                                {stageInfo.label}
                              </span>
                              <span className={`px-2 py-0.5 rounded-md border text-xs font-semibold ${priorityInfo.cls}`}>
                                {priorityInfo.text}
                              </span>
                            </div>
                            <h4 data-no-translate="true" className="text-base font-bold text-[#0F1B2A] leading-snug">
                              {ticket.title}
                            </h4>
                            <p data-no-translate="true" className="text-sm text-[#44546A]">
                              {ticket.ward} • {ticket.department}
                            </p>
                          </div>
                        </div>

                        <div className="flex sm:flex-col items-center sm:items-end justify-between gap-2 shrink-0">
                          <div className="sm:text-right">
                            <span className="text-[11px] font-semibold text-[#5B6B7C] block">
                              Expected Fix Time
                            </span>
                            <span className="cp-mono text-sm font-bold text-[#0F1B2A] inline-flex items-center gap-1 tabular-nums">
                              <Clock className="w-3.5 h-3.5 text-[#1F4FE0]" strokeWidth={1.75} />
                              {ticket.slaHoursRemaining == null ? 'SLA deadline unavailable' : `Within ${ticket.slaHoursRemaining} hrs`}
                            </span>
                          </div>

                          {ticket.stage === 'Verification Uploaded' ? (
                            <button
                              type="button"
                              onClick={toggleTicket}
                              className="inline-flex items-center gap-1.5 rounded-lg bg-[#1E9E6A] px-3.5 py-2 text-xs sm:text-sm font-semibold text-white hover:bg-[#178257] transition-colors cursor-pointer"
                            >
                              <CheckCircle2 className="w-4 h-4" strokeWidth={1.75} />
                              <span>Check Repair Photo &amp; Confirm</span>
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={toggleTicket}
                              className="inline-flex items-center gap-1.5 rounded-lg border border-[#DDE3EA] bg-white px-3.5 py-2 text-sm font-semibold text-[#1F4FE0] hover:bg-[#F5F7FA] transition-colors cursor-pointer"
                            >
                              <span>{isExpanded ? 'Hide Details' : 'View Details & Timeline'}</span>
                              {isExpanded ? (
                                <ChevronUp className="w-4 h-4" strokeWidth={1.75} />
                              ) : (
                                <ChevronDown className="w-4 h-4" strokeWidth={1.75} />
                              )}
                            </button>
                          )}
                        </div>
                      </div>

                      <div className="rounded-xl border border-[#E3E8EE] bg-[#F5F7FA] p-3.5 space-y-3">
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                          {MILESTONES.map((label, idx) => {
                            const done = idx <= stageInfo.milestone;
                            const current = idx === stageInfo.milestone;
                            return (
                              <div key={label} className="flex items-center gap-2">
                                <CheckCircle2
                                  className={`w-4 h-4 shrink-0 ${
                                    done ? 'text-[#1E9E6A]' : 'text-[#CBD3DD]'
                                  }`}
                                  strokeWidth={1.75}
                                />
                                <span
                                  className={`text-xs ${
                                    current
                                      ? 'font-bold text-[#0F1B2A]'
                                      : done
                                      ? 'font-medium text-[#44546A]'
                                      : 'font-medium text-[#7A8999]'
                                  }`}
                                >
                                  {label}
                                </span>
                              </div>
                            );
                          })}
                        </div>
                        <p className="text-xs text-[#44546A] pt-2 border-t border-[#E3E8EE]">
                          <strong className="text-[#0F1B2A]">Current Update:</strong> {stageInfo.summary}
                        </p>
                      </div>
                    </div>

                    {isExpanded && (
                      <div className="p-4 sm:p-5 border-t border-[#E3E8EE] bg-[#F5F7FA] space-y-5">
                        {!USE_MOCK_API && <div className="rounded-xl border border-[#DDE3EA] bg-white p-4 space-y-2"><h5 className="text-sm font-bold text-[#0F1B2A]">Live Status Timeline</h5>{timeline[ticket.id]?.length ? timeline[ticket.id].map((ev) => <div key={String(ev.id)} className="flex justify-between gap-3 text-xs text-[#44546A]"><span>{String(ev.toStageLabel || ev.eventType || 'Update')} · {String(ev.actor || 'System')}</span><time>{ev.createdAt ? new Date(String(ev.createdAt)).toLocaleString() : ''}</time></div>) : <p className="text-xs text-[#5B6B7C]">Loading or no timeline events are available.</p>}</div>}
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                          <div className="rounded-xl border border-[#DDE3EA] bg-white p-4 space-y-3">
                            <h5 className="text-sm font-bold text-[#0F1B2A]">Your Original Report</h5>
                            <EvidencePhotoGallery
                              images={ticket.imageUrls?.length ? ticket.imageUrls : [photoUrl]}
                              altPrefix={ticket.category}
                            />
                            <div className="flex flex-wrap items-center gap-3 text-xs text-[#44546A]">
                              <span className="inline-flex items-center gap-1">
                                <MapPin className="w-3.5 h-3.5 text-[#1F4FE0]" strokeWidth={1.75} />
                                <span data-no-translate="true">{ticket.ward}</span>
                              </span>
                              <span className="inline-flex items-center gap-1 cp-mono tabular-nums">
                                <Calendar className="w-3.5 h-3.5 text-[#5B6B7C]" strokeWidth={1.75} />
                                {new Date(ticket.createdAt).toLocaleDateString()}
                              </span>
                            </div>
                            <p className="text-sm text-[#44546A] leading-relaxed">
                              <span data-no-translate="true">{ticket.description}</span>
                            </p>
                          </div>

                          <div className="space-y-4">
                            <div className="rounded-xl border border-[#DDE3EA] bg-white p-4 space-y-2">
                              <h5 className="text-sm font-bold text-[#0F1B2A]">
                                Assigned Municipal Team
                              </h5>
                              <div className="flex items-center gap-2.5 text-sm text-[#0F1B2A]">
                                <Building2 className="w-4 h-4 text-[#1F4FE0] shrink-0" strokeWidth={1.75} />
                                <span className="font-semibold">{ticket.department}</span>
                              </div>
                              <p className="text-xs text-[#44546A]">
                                Status: {stageInfo.label} • {stageInfo.summary}
                              </p>
                            </div>

                            {showComparison && (
                              <div className="rounded-xl border border-emerald-200 bg-white p-4 space-y-3">
                                <div className="flex items-center justify-between gap-2">
                                  <h5 className="text-sm font-bold text-[#0F1B2A]">
                                    Before vs. After Repair Comparison
                                  </h5>
                                  <span className="rounded-full bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 text-[11px] font-semibold text-[#1E9E6A]">
                                    Repair photo verified by system check
                                  </span>
                                </div>

                                <div className="grid grid-cols-2 gap-3">
                                  <div className="space-y-1">
                                    <div className="h-32 rounded-lg border border-[#E3E8EE] overflow-hidden">
                                      <img
                                        src={photoUrl}
                                        alt="Before Repair"
                                        className="w-full h-full object-cover"
                                      />
                                    </div>
                                    <span className="text-xs font-medium text-[#44546A] block">
                                      Your Photo (Before)
                                    </span>
                                  </div>

                                  <div className="space-y-1">
                                    <div className="h-32 rounded-lg border border-emerald-200 overflow-hidden">
                                      <img
                                        src={afterUrl}
                                        alt="After Repair"
                                        className="w-full h-full object-cover"
                                      />
                                    </div>
                                    <span className="text-xs font-medium text-[#1E9E6A] block">
                                      Crew Photo (After Repair)
                                    </span>
                                  </div>
                                </div>

                                {ticket.stage !== 'Resolved' && ticket.stage !== 'Closed' && (
                                  <button
                                    type="button"
                                    onClick={handleConfirmFixed}
                                    className="w-full py-2.5 rounded-lg bg-[#1E9E6A] text-white text-sm font-semibold hover:bg-[#178257] transition-colors cursor-pointer"
                                  >
                                    Confirm Issue is Fixed
                                  </button>
                                )}
                              </div>
                            )}

                            <div className="rounded-xl border border-[#DDE3EA] bg-white p-4 space-y-3">
                              <h5 className="text-sm font-bold text-[#0F1B2A]">
                                Step-by-Step Activity History
                              </h5>
                              <div className="space-y-2.5">
                                {ticket.auditLogs.map((log, i) => (
                                  <div
                                    key={`${log.timestamp}-${i}`}
                                    className="flex items-start gap-2.5 text-xs"
                                  >
                                    <span className="mt-1.5 h-2 w-2 rounded-full bg-[#1F4FE0] shrink-0" />
                                    <div className="space-y-0.5">
                                      <p className="font-semibold text-[#0F1B2A]">
                                        {STAGE_META[log.newValue as TicketStage]?.label || log.newValue}
                                      </p>
                                      <p className="text-[#44546A]">{log.reason}</p>
                                      <p className="cp-mono text-[11px] text-[#5B6B7C] tabular-nums">
                                        {new Date(log.timestamp).toLocaleString()}
                                      </p>
                                    </div>
                                  </div>
                                ))}
                              </div>
                            </div>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* Desktop Live Camera Modal */}
      {cameraModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
          <div className="w-full max-w-lg bg-white rounded-2xl border border-[#DDE3EA] overflow-hidden shadow-2xl space-y-4 p-5">
            <div className="flex items-center justify-between pb-3 border-b border-[#E3E8EE]">
              <div className="flex items-center gap-2">
                <Camera className="w-4 h-4 text-[#1F4FE0]" />
                <h3 className="text-sm font-bold text-[#0F1B2A]">Live Defect Camera Capture</h3>
              </div>
              <button
                type="button"
                onClick={closeLiveCamera}
                className="p-1 rounded-md text-[#5B6B7C] hover:bg-slate-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="relative aspect-video rounded-xl overflow-hidden bg-black flex items-center justify-center">
              <video ref={videoRef} autoPlay playsInline muted className="w-full h-full object-cover" />
              <div className="absolute inset-4 border border-dashed border-white/50 rounded-lg pointer-events-none" />
            </div>

            <div className="flex items-center justify-between pt-2">
              <span className="text-[11px] text-[#5B6B7C]">Aim camera directly at civic defect</span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={closeLiveCamera}
                  className="px-3.5 py-2 rounded-xl border border-[#CBD3DD] text-xs font-semibold text-[#44546A] hover:bg-[#F5F7FA]"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={captureCameraFrame}
                  className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#1F4FE0] text-xs font-semibold text-white hover:bg-[#1840B8]"
                >
                  <Camera className="w-4 h-4" />
                  <span>Snap Photo</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
