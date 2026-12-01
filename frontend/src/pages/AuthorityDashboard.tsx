import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  BarChart3,
  Clock,
  Download,
  ListChecks,
  Search,
  ShieldCheck,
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
  CivicCategory,
  CivicComplaint,
  Department,
  PriorityTier,
  TicketStage,
} from '../types/civic';
import { HitlInspectionDrawer } from '../components/authority/HitlInspectionDrawer';

export interface AuthorityDashboardProps {
  complaints: CivicComplaint[];
  onUpdateComplaint: (updated: CivicComplaint) => void;
  officerName?: string;
  officerBadgeId?: string;
  selectedComplaintId: string | null;
  onSelectComplaint: (id: string | null) => void;
}

type QueueTab = 'needs_review' | 'urgent_p1' | 'ready_assign' | 'all';

const DEPARTMENTS: Department[] = [
  'Roads & Public Works',
  'Sanitation & Solid Waste',
  'Electrical & Street Lighting',
  'Water Supply & Pipelines',
  'Drainage & Sewerage',
];

const PRIORITIES: PriorityTier[] = ['P1 Critical', 'P2 High', 'P3 Medium', 'P4 Low'];

const FALLBACK_THUMBS: Record<CivicCategory, string> = {
  Pothole:
    'https://images.unsplash.com/photo-1515162816999-a0c47dc192f7?auto=format&fit=crop&w=200&q=70',
  'Garbage Accumulation':
    'https://images.unsplash.com/photo-1605600659908-0ef719419d41?auto=format&fit=crop&w=200&q=70',
  'Damaged Streetlight':
    'https://images.unsplash.com/photo-1509198397868-475647b2a1e5?auto=format&fit=crop&w=200&q=70',
  'Water Leakage':
    'https://images.unsplash.com/photo-1542013936693-884638332954?auto=format&fit=crop&w=200&q=70',
  'Drainage Problem':
    'https://images.unsplash.com/photo-1584467541268-b040f83be3fd?auto=format&fit=crop&w=200&q=70',
};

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
};

export const AuthorityDashboard: React.FC<AuthorityDashboardProps> = ({
  complaints,
  onUpdateComplaint,
  officerName = 'Harpreet Singh',
  officerBadgeId = 'MC-OFF-08',
  selectedComplaintId,
  onSelectComplaint,
}) => {
  const [viewMode, setViewMode] = useState<'queue' | 'analytics'>('queue');
  const [activeTab, setActiveTab] = useState<QueueTab>('needs_review');
  const [search, setSearch] = useState('');

  const selectedTicket = useMemo(
    () => complaints.find((c) => c.id === selectedComplaintId) ?? null,
    [complaints, selectedComplaintId]
  );

  const metrics = useMemo(() => {
    const unverified = complaints.filter(
      (c) => c.stage === 'Submitted' || c.stage === 'AI Analyzed'
    ).length;
    const p1Count = complaints.filter((c) => c.priority === 'P1 Critical').length;
    const readyAssign = complaints.filter((c) => c.stage === 'Authority Verified').length;
    const lowConf = complaints.filter(
      (c) => c.fusionScore < 0.8 || c.visionConfidence < 0.8
    ).length;
    return { unverified, p1Count, readyAssign, lowConf, slaRate: '98.4%' };
  }, [complaints]);

  const filteredComplaints = useMemo(() => {
    const q = search.trim().toLowerCase();
    return complaints.filter((c) => {
      if (activeTab === 'needs_review') {
        if (c.stage !== 'Submitted' && c.stage !== 'AI Analyzed') return false;
      } else if (activeTab === 'urgent_p1') {
        if (c.priority !== 'P1 Critical') return false;
      } else if (activeTab === 'ready_assign') {
        if (c.stage !== 'Authority Verified') return false;
      }

      if (q) {
        const hay = `${c.id} ${c.title} ${c.ward} ${c.department} ${c.category}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [complaints, activeTab, search]);

  const departmentChartData = useMemo(
    () =>
      DEPARTMENTS.map((dept) => ({
        name: dept.split(' & ')[0],
        count: complaints.filter(
          (c) => c.department === dept && c.stage !== 'Resolved' && c.stage !== 'Closed'
        ).length,
      })),
    [complaints]
  );

  const priorityChartData = useMemo(
    () =>
      PRIORITIES.map((tier) => ({
        name: tier.split(' ')[0],
        count: complaints.filter((c) => c.priority === tier).length,
      })),
    [complaints]
  );

  const wardBreakdown = useMemo(() => {
    const wards = Array.from(new Set(complaints.map((c) => c.ward)));
    return wards.map((ward) => {
      const items = complaints.filter((c) => c.ward === ward);
      const p1 = items.filter((c) => c.priority === 'P1 Critical').length;
      const urgentSla = items.filter((c) => c.slaHoursRemaining <= 6).length;
      const avgFusion = items.length
        ? Math.round((items.reduce((acc, c) => acc + c.fusionScore, 0) / items.length) * 100)
        : 0;
      return { ward, total: items.length, p1, urgentSla, avgFusion };
    });
  }, [complaints]);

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
        `${Math.round(c.fusionScore * 100)}%`,
        c.slaHoursRemaining,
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

  const getThumbUrl = (c: CivicComplaint) => {
    if (c.imageUrl && !c.imageUrl.includes('key=***')) return c.imageUrl;
    return FALLBACK_THUMBS[c.category] || FALLBACK_THUMBS.Pothole;
  };

  const renderRowAction = (c: CivicComplaint) => {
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
          className="min-h-[40px] px-4 rounded-lg bg-[#1F4FE0] text-white text-sm font-semibold hover:bg-[#1840B8] transition-colors inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
        >
          <span>Review & Verify</span>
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
          className="min-h-[40px] px-4 rounded-lg bg-[#0F1B2A] text-white text-sm font-semibold hover:bg-[#1F4FE0] transition-colors inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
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
        className="min-h-[40px] px-4 rounded-lg border border-[#DDE3EA] bg-white text-[#0F1B2A] text-sm font-semibold hover:bg-[#F5F7FA] transition-colors inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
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
      key: 'all',
      label: 'All Tickets',
      count: complaints.length,
      badgeTone: 'bg-[#E3E8EE] text-[#0F1B2A]',
    },
  ];

  return (
    <div className="max-w-7xl mx-auto px-4 py-6 sm:px-6 space-y-6 antialiased">
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 pb-5 border-b border-[#E3E8EE]">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-2xl font-bold tracking-tight text-[#0F1B2A]">
              Authority Command Center
            </h1>
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full border border-[#DDE3EA] bg-[#F5F7FA] text-xs font-medium text-[#0F1B2A]">
              <ShieldCheck className="w-3.5 h-3.5 text-[#1F4FE0]" strokeWidth={1.75} />
              <span className="font-mono text-[11px] tabular-nums">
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
              onClick={() => setViewMode('analytics')}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                viewMode === 'analytics'
                  ? 'bg-white text-[#0F1B2A] border border-[#DDE3EA]'
                  : 'text-[#5B6B7C] hover:text-[#0F1B2A]'
              }`}
            >
              <BarChart3 className="w-3.5 h-3.5" strokeWidth={1.75} />
              <span>Department & SLA Analytics</span>
            </button>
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
          <p className="mt-1 text-xs text-[#5B6B7C]">Rolling 30-day window</p>
        </div>
      </div>

      {viewMode === 'queue' ? (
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
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#E3E8EE] bg-[#F5F7FA] text-[11px] font-semibold uppercase tracking-wider text-[#5B6B7C]">
                    <th className="py-3 px-4">Ticket ID</th>
                    <th className="py-3 px-4">Evidence & Issue</th>
                    <th className="py-3 px-4">AI Classification</th>
                    <th className="py-3 px-4">Priority</th>
                    <th className="py-3 px-4">Lifecycle Stage</th>
                    <th className="py-3 px-4">SLA Timer</th>
                    <th className="py-3 px-4 text-right">Next Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E3E8EE]">
                  {filteredComplaints.map((c) => {
                    const fusionPct = Math.round(c.fusionScore * 100);
                    const isLowConf = c.fusionScore < 0.8 || c.visionConfidence < 0.8;
                    const isUrgentSla = c.slaHoursRemaining <= 6;
                    return (
                      <tr
                        key={c.id}
                        onClick={() => onSelectComplaint(c.id)}
                        className="hover:bg-[#F5F7FA]/80 transition-colors cursor-pointer"
                      >
                        <td className="py-4 px-4 font-mono text-sm font-bold text-[#0F1B2A] tabular-nums whitespace-nowrap">
                          {c.id}
                        </td>
                        <td className="py-4 px-4 max-w-md">
                          <div className="flex items-center gap-3.5">
                            <img
                              src={getThumbUrl(c)}
                              alt={c.category}
                              className="w-12 h-12 rounded-lg object-cover border border-[#DDE3EA] bg-[#F5F7FA] shrink-0"
                            />
                            <div className="min-w-0">
                              <p className="text-base font-semibold text-[#0F1B2A] truncate">
                                {c.title}
                              </p>
                              <p className="text-sm text-[#44546A] truncate mt-0.5">
                                {c.ward} • {c.department}
                              </p>
                            </div>
                          </div>
                        </td>
                        <td className="py-4 px-4 whitespace-nowrap text-xs">
                          <div className="flex items-center gap-2">
                            <span className="rounded-md border border-[#E3E8EE] bg-[#F5F7FA] px-2.5 py-1 font-medium text-[#0F1B2A]">
                              {c.category}
                            </span>
                            <span
                              className={`font-mono font-semibold tabular-nums px-2 py-1 rounded border ${
                                isLowConf
                                  ? 'bg-amber-50 text-[#C23B22] border-amber-200'
                                  : 'bg-emerald-50 text-[#1E9E6A] border-emerald-200'
                              }`}
                            >
                              {fusionPct}%
                            </span>
                          </div>
                        </td>
                        <td className="py-4 px-4 whitespace-nowrap text-xs">
                          <span
                            className={`inline-flex items-center rounded-md border px-2.5 py-1 font-semibold ${PRIORITY_STYLES[c.priority]}`}
                          >
                            {c.priority}
                          </span>
                        </td>
                        <td className="py-4 px-4 whitespace-nowrap text-xs">
                          <span
                            className={`inline-flex items-center rounded-md border px-2.5 py-1 font-medium ${STAGE_STYLES[c.stage]}`}
                          >
                            {c.stage}
                          </span>
                        </td>
                        <td className="py-4 px-4 whitespace-nowrap text-sm">
                          <span
                            className={`inline-flex items-center gap-1.5 font-mono font-semibold tabular-nums ${
                              isUrgentSla ? 'text-[#C23B22]' : 'text-[#44546A]'
                            }`}
                          >
                            <Clock className="w-4 h-4" strokeWidth={1.75} />
                            {c.slaHoursRemaining}h
                          </span>
                        </td>
                        <td className="py-4 px-4 text-right whitespace-nowrap">
                          {renderRowAction(c)}
                        </td>
                      </tr>
                    );
                  })}
                  {filteredComplaints.length === 0 && (
                    <tr>
                      <td colSpan={7} className="py-12 text-center text-sm text-[#5B6B7C]">
                        No tickets match this queue view.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>

          <div className="md:hidden space-y-3">
            {filteredComplaints.map((c) => {
              const fusionPct = Math.round(c.fusionScore * 100);
              const isLowConf = c.fusionScore < 0.8 || c.visionConfidence < 0.8;
              const isUrgentSla = c.slaHoursRemaining <= 6;
              return (
                <div
                  key={c.id}
                  onClick={() => onSelectComplaint(c.id)}
                  className="rounded-xl border border-[#DDE3EA] bg-white p-4 space-y-3 cursor-pointer"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-xs font-bold text-[#0F1B2A] tabular-nums">
                      {c.id}
                    </span>
                    <span
                      className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-semibold ${PRIORITY_STYLES[c.priority]}`}
                    >
                      {c.priority}
                    </span>
                  </div>
                  <div className="flex items-start gap-3">
                    <img
                      src={getThumbUrl(c)}
                      alt={c.category}
                      className="w-12 h-12 rounded-lg object-cover border border-[#DDE3EA] bg-[#F5F7FA] shrink-0"
                    />
                    <div className="min-w-0">
                      <p className="text-base font-semibold text-[#0F1B2A]">{c.title}</p>
                      <p className="text-sm text-[#44546A] mt-0.5">
                        {c.ward} • {c.department}
                      </p>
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
                      {fusionPct}%
                    </span>
                    <span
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
                      {c.slaHoursRemaining}h remaining
                    </span>
                    {renderRowAction(c)}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ) : (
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
                        {row.avgFusion}%
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      <HitlInspectionDrawer
        complaint={selectedTicket}
        onClose={() => onSelectComplaint(null)}
        onUpdateComplaint={onUpdateComplaint}
        officerName={officerName}
        officerBadgeId={officerBadgeId}
      />
    </div>
  );
};
