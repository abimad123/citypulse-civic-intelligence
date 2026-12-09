import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  BarChart3,
  Building2,
  Clock,
  Download,
  ListChecks,
  Search,
  ShieldCheck,
  Users,
  UserCog,
  Wrench,
  X,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type {
  CivicComplaint,
  Department,
  PriorityTier,
  TicketStage,
} from '../types/civic';
import { HitlInspectionDrawer } from '../components/authority/HitlInspectionDrawer';
import { fetchAuthorityAnalytics, fetchAuthorityWorkers, fetchComplaintDetail, fetchSlaAnalytics, fetchWardAnalytics, USE_MOCK_API } from '../services/api';
import { CivicMediaImage } from '../components/common/CivicMediaImage';
import { StaffDirectory } from '../components/authority/StaffDirectory';
import { useAuth } from '../context/AuthContext';
import { useSearchParams } from 'react-router-dom';

export interface AuthorityDashboardProps {
  complaints: CivicComplaint[];
  onUpdateComplaint: (updated: CivicComplaint) => void;
  officerName?: string;
  officerBadgeId?: string;
  selectedComplaintId: string | null;
  onSelectComplaint: (id: string | null) => void;
}

type QueueTab = 'needs_review' | 'urgent_p1' | 'ready_assign' | 'completed' | 'all';

const DEPARTMENTS: Department[] = [
  'Roads & Public Works',
  'Sanitation & Solid Waste',
  'Electrical & Street Lighting',
  'Water Supply & Pipelines',
  'Drainage & Sewerage',
];

const PRIORITIES: PriorityTier[] = ['P1 Critical', 'P2 High', 'P3 Medium', 'P4 Low'];

const JURISDICTION_WARDS = [
  'ALL',
  'Gill Road',
  'Sarabha Nagar',
  'Model Town',
  'Civil Lines',
  'Dugri',
];

const FIELD_CREWS = [
  {
    badgeId: 'CREW-RD-04',
    lead: 'Rajesh Kumar',
    department: 'Roads & Public Works' as Department,
    wards: 'Model Town, Gill Road',
    status: 'On Shift',
  },
  {
    badgeId: 'CREW-SW-02',
    lead: 'Gurpreet Singh',
    department: 'Sanitation & Solid Waste' as Department,
    wards: 'Sarabha Nagar, Civil Lines',
    status: 'On Shift',
  },
  {
    badgeId: 'CREW-EL-01',
    lead: 'Manpreet Kaur',
    department: 'Electrical & Street Lighting' as Department,
    wards: 'Dugri, Model Town',
    status: 'On Shift',
  },
  {
    badgeId: 'CREW-WS-03',
    lead: 'Harjinder Lal',
    department: 'Water Supply & Pipelines' as Department,
    wards: 'Civil Lines, Focal Point',
    status: 'On Shift',
  },
];

const PRIORITY_STYLES: Record<PriorityTier, string> = {
  'P1 Critical': 'bg-red-50 text-[#C23B22] border-red-200',
  'P2 High': 'bg-amber-50 text-amber-800 border-amber-200',
  'P3 Medium': 'bg-[#F5F7FA] text-[#44546A] border-[#DDE3EA]',
  'P4 Low': 'bg-slate-50 text-[#5B6B7C] border-[#E3E8EE]',
};

const STAGE_STYLES: Record<TicketStage, string> = {
  Submitted: 'bg-slate-100 text-[#44546A] border-[#DDE3EA]',
  'AI Analyzed': 'bg-blue-50 text-[#1F4FE0] border-blue-200',
  'Authority Verified': 'bg-indigo-50 text-indigo-800 border-indigo-200',
  'Assigned to Field': 'bg-amber-50 text-amber-800 border-amber-200',
  'In Progress': 'bg-amber-50 text-amber-900 border-amber-300',
  'Verification Uploaded': 'bg-teal-50 text-teal-800 border-teal-200',
  Resolved: 'bg-emerald-50 text-[#1E9E6A] border-emerald-200',
  Closed: 'bg-slate-100 text-[#5B6B7C] border-[#DDE3EA]',
  Rejected: 'bg-red-50 text-[#C23B22] border-red-200',
  Reopened: 'bg-blue-50 text-[#1F4FE0] border-blue-200',
};

export const AuthorityDashboard: React.FC<AuthorityDashboardProps> = ({
  complaints,
  onUpdateComplaint,
  officerName = 'Harpreet Singh',
  officerBadgeId = 'MC-OFF-08',
  selectedComplaintId,
  onSelectComplaint,
}) => {
  const { user } = useAuth();
  const [params] = useSearchParams();
  const [viewMode, setViewMode] = useState<'queue' | 'crews' | 'analytics' | 'staff'>(() => params.get('tab') === 'staff' ? 'staff' : 'queue');
  const [activeTab, setActiveTab] = useState<QueueTab>('needs_review');
  const [wardFilter, setWardFilter] = useState<string>('ALL');
  const [departmentFilter, setDepartmentFilter] = useState<Department | null>(null);
  const [search, setSearch] = useState('');
  const [workers, setWorkers] = useState<Record<string, unknown>[]>([]);
  const [wardData, setWardData] = useState<{ wardId?: string | null; ward: string; total: number; open: number; overdueOpen: number }[]>([]);
  const [dashData, setDashData] = useState<Record<string, unknown> | null>(null);
  const [slaData, setSlaData] = useState<Record<string, unknown> | null>(null);
  const [analyticsErr, setAnalyticsErr] = useState('');
  const [proofTicket, setProofTicket] = useState<CivicComplaint | null>(null);

  useEffect(() => {
    if (USE_MOCK_API) return;
    let live = true;
    Promise.all([fetchAuthorityWorkers(), fetchAuthorityAnalytics(), fetchWardAnalytics(), fetchSlaAnalytics()]).then(([ws, ds, wr, sl]) => {
      if (!live) return;
      setWorkers(ws);
      setDashData(ds as Record<string, unknown>);
      setSlaData(sl as Record<string, unknown>);
      const data = wr && typeof wr === 'object' && 'wards' in wr ? (wr as { wards?: unknown[] }).wards : [];
      setWardData(Array.isArray(data) ? data as typeof wardData : []);
      setAnalyticsErr('');
    }).catch((e) => { if (live) setAnalyticsErr(e instanceof Error ? e.message : 'Unable to load live analytics.'); });
    return () => { live = false; };
  }, []);

  const selectedTicket = useMemo(
    () => complaints.find((c) => c.id === selectedComplaintId) ?? null,
    [complaints, selectedComplaintId]
  );

  const jurisdictionComplaints = useMemo(() => {
    if (wardFilter === 'ALL') return complaints;
    return complaints.filter((c) => c.ward === wardFilter);
  }, [complaints, wardFilter]);

  const metrics = useMemo(() => {
    const unverified = jurisdictionComplaints.filter(
      (c) => c.stage === 'Submitted' || c.stage === 'AI Analyzed'
    ).length;
    const p1Count = jurisdictionComplaints.filter((c) => c.priority === 'P1 Critical').length;
    const readyAssign = jurisdictionComplaints.filter(
      (c) => c.stage === 'Authority Verified'
    ).length;
    const lowConf = jurisdictionComplaints.filter(
      (c) => (c.fusionScore != null && c.fusionScore < 0.8) || (c.visionConfidence != null && c.visionConfidence < 0.8)
    ).length;
    const totals = dashData?.totals as Record<string, number> | undefined;
    const priorities = dashData?.openByPriority as Record<string, number> | undefined;
    const rate = slaData?.complianceRate;
    return {
      unverified: USE_MOCK_API || wardFilter !== 'ALL' ? unverified : Number(totals?.pendingTriageReview ?? 0),
      p1Count: USE_MOCK_API || wardFilter !== 'ALL' ? p1Count : Number(priorities?.P1_CRITICAL ?? 0),
      readyAssign: USE_MOCK_API || wardFilter !== 'ALL' ? readyAssign : Number(totals?.awaitingAssignment ?? 0),
      lowConf,
      slaRate: USE_MOCK_API ? '98.4%' : typeof rate === 'number' && Number.isFinite(rate) ? `${(rate * 100).toFixed(1)}%` : '—',
    };
  }, [jurisdictionComplaints, dashData, slaData, wardFilter]);

  const filteredComplaints = useMemo(() => {
    const q = search.trim().toLowerCase();
    return jurisdictionComplaints.filter((c) => {
      if (departmentFilter && c.department !== departmentFilter) return false;
      if (activeTab === 'needs_review') {
        if (c.stage !== 'Submitted' && c.stage !== 'AI Analyzed') return false;
      } else if (activeTab === 'urgent_p1') {
        if (c.priority !== 'P1 Critical') return false;
      } else if (activeTab === 'ready_assign') {
        if (c.stage !== 'Authority Verified') return false;
      } else if (activeTab === 'completed') {
        if (c.stage !== 'Resolved' && c.stage !== 'Closed') return false;
      }

      if (q) {
        const hay = `${c.id} ${c.title} ${c.ward} ${c.department} ${c.category}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [jurisdictionComplaints, activeTab, departmentFilter, search]);

  const departmentChartData = useMemo(
    () =>
      !USE_MOCK_API && wardFilter === 'ALL' && Array.isArray(dashData?.departmentWorkload)
        ? (dashData.departmentWorkload as { department: string; openComplaints: number }[]).map((d) => ({ name: d.department, count: Number(d.openComplaints) || 0 }))
        : DEPARTMENTS.map((dept) => ({
        name: dept.split(' & ')[0],
        count: jurisdictionComplaints.filter(
          (c) => c.department === dept && c.stage !== 'Resolved' && c.stage !== 'Closed'
        ).length,
      })),
    [jurisdictionComplaints, dashData, wardFilter]
  );

  const priorityChartData = useMemo(
    () =>
      !USE_MOCK_API && wardFilter === 'ALL' && dashData?.openByPriority && typeof dashData.openByPriority === 'object'
        ? PRIORITIES.map((tier, i) => {
          const keys = ['P1_CRITICAL', 'P2_HIGH', 'P3_MEDIUM', 'P4_LOW'];
          const vals = dashData.openByPriority as Record<string, number>;
          return { name: tier.split(' ')[0], count: Number(vals[keys[i]] ?? 0) || 0 };
        })
        : PRIORITIES.map((tier) => ({
        name: tier.split(' ')[0],
        count: jurisdictionComplaints.filter((c) => c.priority === tier).length,
      })),
    [jurisdictionComplaints, dashData, wardFilter]
  );

  const wardBreakdown = useMemo(() => {
    if (!USE_MOCK_API) return wardData.filter((w) => wardFilter === 'ALL' || w.ward === wardFilter).map((w) => {
      const items = jurisdictionComplaints.filter((c) => c.ward === w.ward);
      const scores = items.map((c) => c.fusionScore).filter((x): x is number => x != null && Number.isFinite(x) && x > 0);
      return {
        ward: w.ward,
        total: Number(w.total) || 0,
        p1: items.filter((c) => c.priority === 'P1 Critical').length,
        urgentSla: items.filter((c) => c.slaHoursRemaining != null && Number.isFinite(c.slaHoursRemaining) && c.slaHoursRemaining <= 6).length,
        avgFusion: scores.length ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length * 100) : null,
      };
    });
    const wards = Array.from(new Set(jurisdictionComplaints.map((c) => c.ward)));
    return wards.map((ward) => {
      const items = jurisdictionComplaints.filter((c) => c.ward === ward);
      const p1 = items.filter((c) => c.priority === 'P1 Critical').length;
      const urgentSla = items.filter((c) => c.slaHoursRemaining != null && c.slaHoursRemaining <= 6).length;
      const scores = items.map((c) => c.fusionScore).filter((x): x is number => x != null && Number.isFinite(x));
      const avgFusion = scores.length ? Math.round((scores.reduce((a, b) => a + b, 0) / scores.length) * 100) : null;
      return { ward, total: items.length, p1, urgentSla, avgFusion };
    });
  }, [jurisdictionComplaints, wardData, wardFilter]);

  const getDuplicateCount = (c: CivicComplaint) => {
    if (c.duplicateCount && c.duplicateCount > 1) return c.duplicateCount;
    const matches = complaints.filter(
      (other) => other.ward === c.ward && other.category === c.category
    ).length;
    return matches;
  };

  const handleExportCsv = () => {
    const headers = [
      'Ticket ID',
      'Title',
      'Ward',
      'Category',
      'Department',
      'Priority',
      'Stage',
      'Fusion Score',
      'SLA Hours Remaining',
      'Created At',
    ];
    const escape = (val: string | number) => `"${String(val).replace(/"/g, '""')}"`;
    const rows = filteredComplaints.map((c) =>
      [
        c.id,
        c.title,
        c.ward,
        c.category,
        c.department,
        c.priority,
        c.stage,
        c.fusionScore == null ? '' : `${Math.round(c.fusionScore * 100)}%`,
        c.slaHoursRemaining ?? '',
        c.createdAt,
      ]
        .map(escape)
        .join(',')
    );
    const csv = [headers.join(','), ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `citypulse-audit-queue-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const getThumbUrl = (c: CivicComplaint) => c.imageUrl;

  const renderRowAction = (c: CivicComplaint) => {
    if (activeTab === 'completed') return <button type="button" onClick={(e) => { e.stopPropagation(); setProofTicket(c); if (!USE_MOCK_API) void fetchComplaintDetail(c.id).then(setProofTicket).catch(() => setProofTicket(c)); }} className="min-h-[40px] rounded-lg border border-[#DDE3EA] bg-white px-3.5 text-sm font-semibold text-[#0F1B2A] hover:bg-[#F5F7FA]">View Proof &amp; Closure</button>;
    const needsReview = c.stage === 'Submitted' || c.stage === 'AI Analyzed';
    const readyAssign = c.stage === 'Authority Verified';

    if (needsReview) {
      return (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onSelectComplaint(c.id);
          }}
          className="min-h-[40px] px-3.5 rounded-lg bg-[#1F4FE0] text-white text-sm font-semibold hover:bg-[#1840B8] transition-colors inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
        >
          <span>Review &amp; Verify</span>
          <ArrowRight className="w-4 h-4" strokeWidth={1.75} />
        </button>
      );
    }

    if (readyAssign) {
      return (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onSelectComplaint(c.id);
          }}
          className="min-h-[40px] px-3.5 rounded-lg bg-[#0F1B2A] text-white text-sm font-semibold hover:bg-[#1F4FE0] transition-colors inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
        >
          <span>Assign Crew</span>
          <ArrowRight className="w-4 h-4" strokeWidth={1.75} />
        </button>
      );
    }

    return (
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          onSelectComplaint(c.id);
        }}
        className="min-h-[40px] px-3.5 rounded-lg border border-[#DDE3EA] bg-white text-[#0F1B2A] text-sm font-semibold hover:bg-[#F5F7FA] transition-colors inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
      >
        <span>View Details</span>
      </button>
    );
  };

  const quickTabs: {
    key: QueueTab;
    label: string;
    count: number;
    badgeTone: string;
  }[] = [
    {
      key: 'needs_review',
      label: 'Needs Review',
      count: metrics.unverified,
      badgeTone: 'bg-[#1F4FE0] text-white',
    },
    {
      key: 'urgent_p1',
      label: 'Urgent P1',
      count: metrics.p1Count,
      badgeTone: 'bg-[#C23B22] text-white',
    },
    {
      key: 'ready_assign',
      label: 'Ready to Assign',
      count: metrics.readyAssign,
      badgeTone: 'bg-[#0F1B2A] text-white',
    },
    {
      key: 'completed',
      label: 'Completed',
      count: jurisdictionComplaints.filter((c) => c.stage === 'Resolved' || c.stage === 'Closed').length,
      badgeTone: 'bg-emerald-600 text-white',
    },
    {
      key: 'all',
      label: 'All Tickets',
      count: jurisdictionComplaints.length,
      badgeTone: 'bg-[#E3E8EE] text-[#0F1B2A]',
    },
  ];
  const proofEvent = proofTicket?.auditLogs.find((x) => x.newValue === 'Resolved' || x.newValue === 'Closed');
  const proofSla = proofTicket?.metSla == null ? 'Unavailable' : proofTicket.metSla ? 'Met' : 'Breached';
  const proofTime = proofTicket?.resolvedAt || proofTicket?.closedAt || proofEvent?.timestamp;

  return (
    <div className="max-w-7xl mx-auto px-4 py-6 sm:px-6 space-y-5 antialiased">
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 pb-4 border-b border-[#E3E8EE]">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-2xl font-bold tracking-tight text-[#0F1B2A]">
              Authority Command Center
            </h1>
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full border border-[#DDE3EA] bg-[#F5F7FA] text-xs font-medium text-[#0F1B2A]">
              <ShieldCheck className="w-3.5 h-3.5 text-[#1F4FE0]" strokeWidth={1.75} />
              <span data-user-content="true" className="font-mono text-[11px] tabular-nums">
                {officerName} • {officerBadgeId}
              </span>
            </span>
          </div>
          <p className="text-sm text-[#44546A] mt-1">
            Human-In-The-Loop AI triage, SLA governance, and department dispatch
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="inline-flex rounded-lg border border-[#E3E8EE] bg-[#F5F7FA] p-1">
            <button
              type="button"
              onClick={() => setViewMode('queue')}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                viewMode === 'queue'
                  ? 'bg-white text-[#0F1B2A] border border-[#DDE3EA]'
                  : 'text-[#5B6B7C] hover:text-[#0F1B2A]'
              }`}
            >
              <ListChecks className="w-3.5 h-3.5" strokeWidth={1.75} />
              <span>Triage Queue</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('crews')}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                viewMode === 'crews'
                  ? 'bg-white text-[#0F1B2A] border border-[#DDE3EA]'
                  : 'text-[#5B6B7C] hover:text-[#0F1B2A]'
              }`}
            >
              <Wrench className="w-3.5 h-3.5" strokeWidth={1.75} />
              <span>Field Crews</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('analytics')}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                viewMode === 'analytics'
                  ? 'bg-white text-[#0F1B2A] border border-[#DDE3EA]'
                  : 'text-[#5B6B7C] hover:text-[#0F1B2A]'
              }`}
            >
              <BarChart3 className="w-3.5 h-3.5" strokeWidth={1.75} />
              <span>Department &amp; SLA Analytics</span>
            </button>
            {(user?.role === 'authority' || user?.role === 'admin') && <button
              type="button"
              onClick={() => setViewMode('staff')}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${viewMode === 'staff' ? 'bg-white text-[#0F1B2A] border border-[#DDE3EA]' : 'text-[#5B6B7C] hover:text-[#0F1B2A]'}`}
            >
              <UserCog className="w-3.5 h-3.5" strokeWidth={1.75} />
              <span>Staff &amp; Roles</span>
            </button>}
          </div>

          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#DDE3EA] bg-white px-3.5 py-2 text-xs font-semibold text-[#0F1B2A] hover:bg-[#F5F7FA] transition-colors cursor-pointer"
          >
            <Download className="w-3.5 h-3.5 text-[#1F4FE0]" strokeWidth={1.75} />
            <span>Export Audit CSV</span>
          </button>
        </div>
      </div>

      {analyticsErr && !USE_MOCK_API && <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">Live analytics are unavailable: {analyticsErr}</p>}

      <div className="rounded-xl border border-[#DDE3EA] bg-[#F5F7FA] px-4 py-3 flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-xs sm:text-sm text-[#0F1B2A]">
          <Building2 className="w-4 h-4 text-[#1F4FE0] shrink-0" strokeWidth={1.75} />
          <span className="font-semibold">Municipal Corporation Ludhiana (MCL) • Punjab</span>
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto whitespace-nowrap pb-0.5 md:pb-0">
          {JURISDICTION_WARDS.map((ward) => {
            const active = wardFilter === ward;
            return (
              <button
                key={ward}
                type="button"
                onClick={() => setWardFilter(ward)}
                className={`rounded-full border px-3 py-1 text-xs font-semibold transition-colors cursor-pointer shrink-0 ${
                  active
                    ? 'border-[#1F4FE0] bg-[#1F4FE0] text-white'
                    : 'border-[#DDE3EA] bg-white text-[#44546A] hover:text-[#0F1B2A]'
                }`}
              >
                {ward === 'ALL' ? 'Zone-D (All Wards)' : ward}
              </button>
            );
          })}
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="rounded-xl border border-[#E3E8EE] bg-white p-4">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-[#5B6B7C]">
            Unverified AI Queue
          </p>
          <p className="mt-1.5 font-mono text-2xl font-bold text-[#0F1B2A] tabular-nums">
            {metrics.unverified}
          </p>
          <p className="mt-1 text-xs text-[#5B6B7C]">Awaiting officer sign-off</p>
        </div>

        <div
          className={`rounded-xl border bg-white p-4 ${
            metrics.p1Count > 0 ? 'border-[#C23B22]' : 'border-[#E3E8EE]'
          }`}
        >
          <p className="text-[11px] font-semibold uppercase tracking-wider text-[#5B6B7C]">
            Critical P1 Exposure
          </p>
          <p
            className={`mt-1.5 font-mono text-2xl font-bold tabular-nums ${
              metrics.p1Count > 0 ? 'text-[#C23B22]' : 'text-[#0F1B2A]'
            }`}
          >
            {metrics.p1Count}
          </p>
          <p className="mt-1 text-xs text-[#5B6B7C]">12h response window</p>
        </div>

        <div className="rounded-xl border border-[#E3E8EE] bg-white p-4">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-[#5B6B7C]">
            Low-Confidence Flagged (&lt;80%)
          </p>
          <p className="mt-1.5 font-mono text-2xl font-bold text-amber-700 tabular-nums">
            {metrics.lowConf}
          </p>
          <p className="mt-1 text-xs text-[#5B6B7C]">Manual HITL review advised</p>
        </div>

        <div className="rounded-xl border border-[#E3E8EE] bg-white p-4">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-[#5B6B7C]">
            SLA Compliance Rate
          </p>
          <div className="mt-1.5 flex items-center gap-2">
            <p className="font-mono text-2xl font-bold text-[#0F1B2A] tabular-nums">
              {metrics.slaRate}
            </p>
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 border border-emerald-200 px-2 py-0.5 text-[11px] font-semibold text-[#1E9E6A]">
              <span className="h-1.5 w-1.5 rounded-full bg-[#1E9E6A]" />
              On Target
            </span>
          </div>
          <p className="mt-1 text-xs text-[#5B6B7C]">{USE_MOCK_API ? 'Rolling 30-day window' : 'Resolved complaints with recorded SLA deadlines'}</p>
        </div>
      </div>

      {viewMode === 'queue' && (
        <div className="space-y-4">
          <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              {quickTabs.map((tab) => {
                const isActive = activeTab === tab.key;
                return (
                  <button
                    key={tab.key}
                    type="button"
                    onClick={() => setActiveTab(tab.key)}
                    className={`inline-flex items-center gap-2 rounded-xl border px-3.5 py-2 text-sm font-semibold transition-colors cursor-pointer ${
                      isActive
                        ? 'border-[#0F1B2A] bg-white text-[#0F1B2A]'
                        : 'border-[#E3E8EE] bg-[#F5F7FA] text-[#44546A] hover:bg-white hover:text-[#0F1B2A]'
                    }`}
                  >
                    <span>{tab.label}</span>
                    <span
                      className={`font-mono text-xs px-2 py-0.5 rounded-full tabular-nums font-bold ${tab.badgeTone}`}
                    >
                      {tab.count}
                    </span>
                  </button>
                );
              })}

              {departmentFilter && (
                <button
                  type="button"
                  onClick={() => setDepartmentFilter(null)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[#1F4FE0]/30 bg-[#EAF0FF] px-3 py-2 text-xs font-semibold text-[#1F4FE0] cursor-pointer"
                >
                  <span>{departmentFilter}</span>
                  <X className="w-3.5 h-3.5" strokeWidth={1.75} />
                </button>
              )}
            </div>

            <div className="relative w-full lg:w-72">
              <Search
                className="w-4 h-4 text-[#5B6B7C] absolute left-3 top-1/2 -translate-y-1/2"
                strokeWidth={1.75}
              />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search ID, ward, or issue..."
                className="w-full rounded-xl border border-[#DDE3EA] bg-white pl-9 pr-3 py-2.5 text-sm text-[#0F1B2A] placeholder:text-[#5B6B7C] focus:border-[#1F4FE0] focus:outline-none"
              />
            </div>
          </div>

          <div className="hidden md:block rounded-xl border border-[#DDE3EA] bg-white overflow-hidden">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#E3E8EE] bg-[#F5F7FA] text-[11px] font-semibold uppercase tracking-wider text-[#5B6B7C]">
                  <th className="py-3 px-3.5">Ticket ID</th>
                  <th className="py-3 px-3.5">Evidence &amp; Issue</th>
                  <th className="py-3 px-3.5">AI Classification</th>
                  <th className="py-3 px-3.5">Priority &amp; SLA</th>
                  <th className="py-3 px-3.5">Stage</th>
                  <th className="py-3 px-3.5 text-right">Next Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E3E8EE]">
                {filteredComplaints.map((c) => {
                  const fusionPct = c.fusionScore == null ? null : Math.round(c.fusionScore * 100);
                  const isLowConf = (c.fusionScore != null && c.fusionScore < 0.8) || (c.visionConfidence != null && c.visionConfidence < 0.8);
                  const isUrgentSla = c.slaHoursRemaining != null && c.slaHoursRemaining <= 6;
                  const dupCount = getDuplicateCount(c);
                  return (
                    <tr
                      key={c.id}
                      onClick={() => onSelectComplaint(c.id)}
                      className="hover:bg-[#F5F7FA]/80 transition-colors cursor-pointer"
                    >
                      <td className="py-3.5 px-3.5 font-mono text-xs font-bold text-[#0F1B2A] tabular-nums whitespace-nowrap">
                        {c.ticketNumber || c.id}
                      </td>
                      <td className="py-3.5 px-3.5">
                        <div className="flex items-center gap-3">
                          <CivicMediaImage
                            src={getThumbUrl(c)}
                            alt={c.category}
                            className="w-12 h-12 rounded-lg object-cover border border-[#DDE3EA] bg-[#F5F7FA] shrink-0"
                          />
                          <div className="min-w-0">
                            <p data-no-translate="true" className="text-base font-semibold text-[#0F1B2A] line-clamp-1 max-w-[260px]">
                              {c.title}
                            </p>
                            <p data-no-translate="true" className="text-sm text-[#44546A] truncate max-w-[260px] mt-0.5">
                              {c.ward} • {c.department}
                            </p>
                            {activeTab === 'completed' && <p className="mt-1 text-[10px] leading-relaxed text-[#5B6B7C]">Resolved: {c.resolvedAt || c.closedAt ? new Date(c.resolvedAt || c.closedAt || '').toLocaleString() : 'Unavailable'} · SLA: {c.metSla == null ? 'Unavailable' : c.metSla ? 'Met' : 'Breached'} · Crew: {c.assignedWorkerName || c.assignedWorkerBadgeId || 'Unavailable'}</p>}
                            {dupCount > 1 && (
                              <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#1F4FE0] mt-0.5">
                                <Users className="w-3 h-3" strokeWidth={1.75} />
                                {dupCount} citizen reports
                              </span>
                            )}
                          </div>
                        </div>
                      </td>
                      <td className="py-3.5 px-3.5 whitespace-nowrap text-xs">
                        <div className="flex items-center gap-1.5">
                          <span className="rounded-md border border-[#E3E8EE] bg-[#F5F7FA] px-2 py-1 font-medium text-[#0F1B2A]">
                            {c.category}
                          </span>
                          <span
                            className={`font-mono font-semibold tabular-nums px-1.5 py-1 rounded border ${
                              isLowConf
                                ? 'bg-amber-50 text-[#C23B22] border-amber-200'
                                : 'bg-emerald-50 text-[#1E9E6A] border-emerald-200'
                            }`}
                          >
                            {fusionPct == null ? '—' : `${fusionPct}%`}
                          </span>
                        </div>
                      </td>
                      <td className="py-3.5 px-3.5 whitespace-nowrap">
                        <div className="flex flex-col items-start gap-1">
                          <span
                            className={`inline-flex items-center rounded-md border px-2 py-0.5 text-xs font-semibold ${PRIORITY_STYLES[c.priority]}`}
                          >
                            {c.priority}
                          </span>
                          <span
                            className={`inline-flex items-center gap-1 font-mono text-xs font-semibold tabular-nums ${
                              isUrgentSla ? 'text-[#C23B22]' : 'text-[#44546A]'
                            }`}
                          >
                            <Clock className="w-3 h-3" strokeWidth={1.75} />
                            {c.slaHoursRemaining == null ? 'SLA unavailable' : `${c.slaHoursRemaining}h left`}
                          </span>
                        </div>
                      </td>
                      <td className="py-3.5 px-3.5 whitespace-nowrap text-xs">
                        <span
                          data-ui-translate="true"
                          className={`inline-flex items-center rounded-md border px-2 py-1 font-medium ${STAGE_STYLES[c.stage]}`}
                        >
                          {c.stage}
                        </span>
                      </td>
                      <td className="py-3.5 px-3.5 text-right whitespace-nowrap">
                        {renderRowAction(c)}
                      </td>
                    </tr>
                  );
                })}
                {filteredComplaints.length === 0 && (
                  <tr>
                    <td colSpan={6} className="py-12 text-center text-sm text-[#5B6B7C]">
                      No tickets match this queue view.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          <div className="md:hidden space-y-3">
            {filteredComplaints.map((c) => {
              const fusionPct = c.fusionScore == null ? null : Math.round(c.fusionScore * 100);
              const isLowConf = (c.fusionScore != null && c.fusionScore < 0.8) || (c.visionConfidence != null && c.visionConfidence < 0.8);
              const isUrgentSla = c.slaHoursRemaining != null && c.slaHoursRemaining <= 6;
              const dupCount = getDuplicateCount(c);
              return (
                <div
                  key={c.id}
                  onClick={() => onSelectComplaint(c.id)}
                  className="rounded-xl border border-[#DDE3EA] bg-white p-4 space-y-3 cursor-pointer"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-xs font-bold text-[#0F1B2A] tabular-nums">
                      {c.ticketNumber || c.id}
                    </span>
                    <span
                      className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-semibold ${PRIORITY_STYLES[c.priority]}`}
                    >
                      {c.priority}
                    </span>
                  </div>
                  <div className="flex items-start gap-3">
                    <CivicMediaImage
                      src={getThumbUrl(c)}
                      alt={c.category}
                      className="w-12 h-12 rounded-lg object-cover border border-[#DDE3EA] bg-[#F5F7FA] shrink-0"
                    />
                    <div className="min-w-0">
                      <p data-no-translate="true" className="text-base font-semibold text-[#0F1B2A]">{c.title}</p>
                      <p data-no-translate="true" className="text-sm text-[#44546A] mt-0.5">
                        {c.ward} • {c.department}
                      </p>
                      {activeTab === 'completed' && <p className="mt-1 text-[11px] leading-relaxed text-[#5B6B7C]">Resolved: {c.resolvedAt || c.closedAt ? new Date(c.resolvedAt || c.closedAt || '').toLocaleString() : 'Unavailable'} · SLA: {c.metSla == null ? 'Unavailable' : c.metSla ? 'Met' : 'Breached'} · Crew: {c.assignedWorkerName || c.assignedWorkerBadgeId || 'Unavailable'}</p>}
                      {dupCount > 1 && (
                        <span className="inline-flex items-center gap-1 text-xs font-medium text-[#1F4FE0] mt-0.5">
                          <Users className="w-3 h-3" strokeWidth={1.75} />
                          {dupCount} citizen reports
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="rounded-md border border-[#E3E8EE] bg-[#F5F7FA] px-2 py-0.5 font-medium text-[#0F1B2A]">
                      {c.category}
                    </span>
                    <span
                      className={`font-mono font-semibold tabular-nums px-1.5 py-0.5 rounded border ${
                        isLowConf
                          ? 'bg-amber-50 text-[#C23B22] border-amber-200'
                          : 'bg-emerald-50 text-[#1E9E6A] border-emerald-200'
                      }`}
                    >
                      {fusionPct == null ? '—' : `${fusionPct}%`}
                    </span>
                    <span
                      data-ui-translate="true"
                      className={`rounded-md border px-2 py-0.5 font-medium ${STAGE_STYLES[c.stage]}`}
                    >
                      {c.stage}
                    </span>
                  </div>
                  <div className="flex items-center justify-between pt-2 border-t border-[#E3E8EE]">
                    <span
                      className={`inline-flex items-center gap-1 font-mono text-xs font-semibold tabular-nums ${
                        isUrgentSla ? 'text-[#C23B22]' : 'text-[#44546A]'
                      }`}
                    >
                      <Clock className="w-3.5 h-3.5" strokeWidth={1.75} />
                      {c.slaHoursRemaining == null ? 'SLA unavailable' : `${c.slaHoursRemaining}h left`}
                    </span>
                    {renderRowAction(c)}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {viewMode === 'crews' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {FIELD_CREWS.map((crew) => {
            const activeCount = complaints.filter(
              (c) =>
                c.department === crew.department &&
                c.stage !== 'Resolved' &&
                c.stage !== 'Closed'
            ).length;
            return (
              <div
                key={crew.badgeId}
                className="rounded-xl border border-[#DDE3EA] bg-white p-5 space-y-4"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="text-base font-bold text-[#0F1B2A]">{crew.lead}</h3>
                      <span className="font-mono text-xs font-semibold px-2 py-0.5 rounded border border-[#DDE3EA] bg-[#F5F7FA] text-[#44546A] tabular-nums">
                        {crew.badgeId}
                      </span>
                    </div>
                    <p className="text-sm text-[#44546A] mt-0.5">{crew.department}</p>
                    <p className="text-xs text-[#5B6B7C] mt-1">Assigned Wards: {crew.wards}</p>
                  </div>

                  <span data-ui-translate="true" className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-[#1E9E6A] shrink-0">
                    <span className="h-1.5 w-1.5 rounded-full bg-[#1E9E6A]" />
                    {crew.status}
                  </span>
                </div>

                <div className="flex items-center justify-between pt-3 border-t border-[#E3E8EE]">
                  <div>
                    <span className="text-xs text-[#5B6B7C] block">Active Department Tickets</span>
                    <span className="font-mono text-lg font-bold text-[#0F1B2A] tabular-nums">
                      {activeCount}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setDepartmentFilter(crew.department);
                      setActiveTab('all');
                      setViewMode('queue');
                    }}
                    className="min-h-[40px] px-4 rounded-lg border border-[#DDE3EA] bg-[#F5F7FA] text-sm font-semibold text-[#1F4FE0] hover:bg-[#EAF0FF] hover:border-[#1F4FE0] transition-colors inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <span>View Assigned Tickets</span>
                    <ArrowRight className="w-4 h-4" strokeWidth={1.75} />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {viewMode === 'analytics' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="rounded-xl border border-[#DDE3EA] bg-white p-5 space-y-4">
              <div>
                <h2 className="text-base font-bold text-[#0F1B2A]">
                  Open Tickets by Municipal Department
                </h2>
                <p className="text-xs text-[#5B6B7C]">
                  Active backlog excluding resolved and closed tickets
                </p>
              </div>
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={departmentChartData}
                    margin={{ top: 8, right: 8, left: -16, bottom: 0 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#E3E8EE" vertical={false} />
                    <XAxis
                      dataKey="name"
                      tick={{ fill: '#44546A', fontSize: 11 }}
                      axisLine={{ stroke: '#DDE3EA' }}
                      tickLine={false}
                    />
                    <YAxis
                      allowDecimals={false}
                      tick={{ fill: '#5B6B7C', fontSize: 11 }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#FFFFFF',
                        borderColor: '#DDE3EA',
                        borderRadius: '8px',
                        fontSize: '12px',
                      }}
                    />
                    <Bar dataKey="count" fill="#1F4FE0" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="rounded-xl border border-[#DDE3EA] bg-white p-5 space-y-4">
              <div>
                <h2 className="text-base font-bold text-[#0F1B2A]">
                  Ticket Volume by Priority Tier
                </h2>
                <p className="text-xs text-[#5B6B7C]">
                  Distribution across P1 Critical through P4 Low
                </p>
              </div>
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={priorityChartData}
                    margin={{ top: 8, right: 8, left: -16, bottom: 0 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#E3E8EE" vertical={false} />
                    <XAxis
                      dataKey="name"
                      tick={{ fill: '#44546A', fontSize: 11 }}
                      axisLine={{ stroke: '#DDE3EA' }}
                      tickLine={false}
                    />
                    <YAxis
                      allowDecimals={false}
                      tick={{ fill: '#5B6B7C', fontSize: 11 }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#FFFFFF',
                        borderColor: '#DDE3EA',
                        borderRadius: '8px',
                        fontSize: '12px',
                      }}
                    />
                    <Bar dataKey="count" radius={[6, 6, 0, 0]}>
                      {priorityChartData.map((entry) => (
                        <Cell
                          key={entry.name}
                          fill={
                            entry.name === 'P1'
                              ? '#C23B22'
                              : entry.name === 'P2'
                                ? '#D97706'
                                : '#1F4FE0'
                          }
                        />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          <div className="rounded-xl border border-[#DDE3EA] bg-white overflow-hidden">
            <div className="px-5 py-4 border-b border-[#E3E8EE]">
              <h2 className="text-base font-bold text-[#0F1B2A]">Ward-Level SLA Breakdown</h2>
              <p className="text-xs text-[#5B6B7C]">
                Municipal jurisdiction exposure, critical queue, and mean AI fusion confidence
              </p>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#E3E8EE] bg-[#F5F7FA] text-[11px] font-semibold uppercase tracking-wider text-[#5B6B7C]">
                    <th className="py-3 px-5">Ward</th>
                    <th className="py-3 px-5">Total Tickets</th>
                    <th className="py-3 px-5">P1 Critical</th>
                    <th className="py-3 px-5">SLA &le; 6h</th>
                    <th className="py-3 px-5">Mean Fusion Score</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E3E8EE] text-xs">
                  {wardBreakdown.map((row) => (
                    <tr key={row.ward} className="hover:bg-[#F5F7FA]/60">
                      <td className="py-3 px-5 font-semibold text-[#0F1B2A]">{row.ward}</td>
                      <td className="py-3 px-5 font-mono tabular-nums text-[#44546A]">
                        {row.total}
                      </td>
                      <td className="py-3 px-5 font-mono tabular-nums font-semibold text-[#C23B22]">
                        {row.p1}
                      </td>
                      <td className="py-3 px-5 font-mono tabular-nums text-[#44546A]">
                        {row.urgentSla}
                      </td>
                      <td className="py-3 px-5 font-mono tabular-nums font-semibold text-[#1E9E6A]">
                        {row.avgFusion == null ? '—' : `${row.avgFusion}%`}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {viewMode === 'staff' && user && <StaffDirectory role={user.role} />}

      {proofTicket && <div className="fixed inset-0 z-[70] flex items-center justify-center bg-[#0F1B2A]/45 p-4" onMouseDown={() => setProofTicket(null)}><section role="dialog" aria-modal="true" aria-labelledby="closure-title" onMouseDown={(e) => e.stopPropagation()} className="max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-2xl border border-[#DDE3EA] bg-white p-5"><div className="flex items-start justify-between gap-4 border-b border-[#E3E8EE] pb-4"><div><p className="font-mono text-xs text-[#5B6B7C]">{proofTicket.ticketNumber || proofTicket.id}</p><h2 id="closure-title" className="mt-1 text-lg font-bold text-[#0F1B2A]">View Proof &amp; Closure</h2><p className="mt-1 text-sm text-[#44546A]">{proofTicket.title}</p></div><button type="button" onClick={() => setProofTicket(null)} aria-label="Close proof details" className="rounded-lg border border-[#DDE3EA] p-2 text-[#5B6B7C] hover:bg-[#F5F7FA]"><X className="h-4 w-4" /></button></div><div className="mt-4 grid gap-3 sm:grid-cols-2"><div className="rounded-xl border border-[#DDE3EA] p-3"><h3 className="mb-2 text-xs font-bold text-[#0F1B2A]">Before evidence</h3><CivicMediaImage src={proofTicket.imageUrl} alt="Before repair evidence" className="h-48 w-full rounded-lg bg-[#F5F7FA] object-cover" /></div><div className="rounded-xl border border-emerald-200 p-3"><h3 className="mb-2 text-xs font-bold text-[#147A54]">After evidence</h3><CivicMediaImage src={proofTicket.afterImageUrl} alt="After repair evidence" className="h-48 w-full rounded-lg bg-[#F5F7FA] object-cover" /></div></div><div className="mt-4 grid gap-3 sm:grid-cols-3"><div className="rounded-lg bg-[#F5F7FA] p-3"><p className="text-[10px] font-bold uppercase text-[#5B6B7C]">Resolution time</p><p className="mt-1 text-xs font-semibold text-[#0F1B2A]">{proofTime ? new Date(proofTime).toLocaleString() : 'Timestamp unavailable'}</p></div><div className="rounded-lg bg-[#F5F7FA] p-3"><p className="text-[10px] font-bold uppercase text-[#5B6B7C]">SLA status</p><p className="mt-1 text-xs font-semibold text-[#0F1B2A]">{proofSla}</p></div><div className="rounded-lg bg-[#F5F7FA] p-3"><p className="text-[10px] font-bold uppercase text-[#5B6B7C]">Assigned worker</p><p className="mt-1 text-xs font-semibold text-[#0F1B2A]">{proofTicket.assignedWorkerName || proofTicket.assignedWorkerBadgeId || 'Unavailable'}</p></div></div><div className="mt-3 rounded-lg border border-[#DDE3EA] p-3"><h3 className="text-xs font-bold text-[#0F1B2A]">Closure notes</h3><p className="mt-1 whitespace-pre-wrap text-sm text-[#44546A]">{proofTicket.completionNotes || 'No closure notes were recorded.'}</p></div></section></div>}

      <HitlInspectionDrawer
        complaint={selectedTicket}
        onClose={() => onSelectComplaint(null)}
        onUpdateComplaint={onUpdateComplaint}
        officerName={officerName}
        officerBadgeId={officerBadgeId}
        workers={workers}
      />
    </div>
  );
};
