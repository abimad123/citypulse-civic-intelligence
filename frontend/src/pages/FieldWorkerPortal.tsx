import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  Clock,
  Navigation,
  Search,
  Wrench,
} from 'lucide-react';
import type {
  CivicCategory,
  CivicComplaint,
  PriorityTier,
  TicketStage,
} from '../types/civic';
import { FieldExecutionDrawer } from '../components/worker/FieldExecutionDrawer';

export interface FieldWorkerPortalProps {
  complaints: CivicComplaint[];
  onUpdateComplaint: (updated: CivicComplaint) => void;
  crewLeadName?: string;
  crewBadgeId?: string;
  crewDepartment?: string;
  defaultTab?: 'assigned' | 'completed';
  initialFilter?: 'Assigned' | 'Completed';
}

type WorkerTab = 'assigned' | 'urgent_p1' | 'in_progress' | 'completed';

const PRIORITY_RANK: Record<PriorityTier, number> = {
  'P1 Critical': 1,
  'P2 High': 2,
  'P3 Medium': 3,
  'P4 Low': 4,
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
  Rejected: 'bg-red-50 text-[#C23B22] border-red-200',
  Reopened: 'bg-blue-50 text-[#1F4FE0] border-blue-200',
};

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

export const FieldWorkerPortal: React.FC<FieldWorkerPortalProps> = ({
  complaints,
  onUpdateComplaint,
  crewLeadName = 'Rajesh Kumar',
  crewBadgeId = 'CREW-RD-04',
  crewDepartment = 'Roads & Public Works',
  defaultTab = 'assigned',
  initialFilter,
}) => {
  const isArchiveMode = initialFilter === 'Completed' || defaultTab === 'completed';
  const [activeTab, setActiveTab] = useState<WorkerTab>(
    isArchiveMode ? 'completed' : 'assigned'
  );
  const [search, setSearch] = useState('');
  const [gpsActive, setGpsActive] = useState(true);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  useEffect(() => {
  setActiveTab(isArchiveMode ? 'completed' : 'assigned');
}, [isArchiveMode]);

const selectedTicket = useMemo(
  () => complaints.find((c) => c.id === selectedId) ?? null,
  [complaints, selectedId]
);

const metrics = useMemo(() => {
  const readyToStart = complaints.filter(
    (c) => c.stage === 'Authority Verified' || c.stage === 'Assigned to Field'
  ).length;
  const urgentP1 = complaints.filter(
    (c) =>
      c.priority === 'P1 Critical' &&
      c.stage !== 'Verification Uploaded' &&
      c.stage !== 'Resolved' &&
      c.stage !== 'Closed'
  ).length;
  const inProgress = complaints.filter((c) => c.stage === 'In Progress').length;
  const completed = complaints.filter(
    (c) =>
      c.stage === 'Verification Uploaded' ||
      c.stage === 'Resolved' ||
      c.stage === 'Closed'
  ).length;
  const assignedTotal = readyToStart + inProgress;
  return { readyToStart, urgentP1, inProgress, completed, assignedTotal };
}, [complaints]);

const filteredTasks = useMemo(() => {
  const q = search.trim().toLowerCase();
  const list = complaints.filter((c) => {
      if (isArchiveMode || activeTab === 'completed') {
        if (
          c.stage !== 'Verification Uploaded' &&
          c.stage !== 'Resolved' &&
          c.stage !== 'Closed'
        ) {
          return false;
        }
      } else if (activeTab === 'assigned') {
        if (
          c.stage !== 'Authority Verified' &&
          c.stage !== 'Assigned to Field' &&
          c.stage !== 'In Progress'
        ) {
          return false;
        }
      } else if (activeTab === 'urgent_p1') {
        if (
          c.priority !== 'P1 Critical' ||
          c.stage === 'Verification Uploaded' ||
          c.stage === 'Resolved' ||
          c.stage === 'Closed'
        ) {
          return false;
        }
      } else if (activeTab === 'in_progress') {
        if (c.stage !== 'In Progress') return false;
      }

      if (q) {
        const hay = `${c.id} ${c.title} ${c.ward} ${c.department} ${c.category}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

  return [...list].sort((a, b) => {
    const rankDiff = PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority];
    if (rankDiff !== 0) return rankDiff;
    return (a.slaHoursRemaining ?? Number.MAX_SAFE_INTEGER) - (b.slaHoursRemaining ?? Number.MAX_SAFE_INTEGER);
  });
  }, [complaints, activeTab, isArchiveMode, search]);

const getThumbUrl = (c: CivicComplaint) => {
  if (c.imageUrl && !c.imageUrl.includes('key=***')) return c.imageUrl;
  return FALLBACK_THUMBS[c.category] || FALLBACK_THUMBS.Pothole;
};

const renderAction = (c: CivicComplaint) => {
  if (c.stage === 'Authority Verified' || c.stage === 'Assigned to Field') {
    return (
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          setSelectedId(c.id);
        }}
        className="min-h-[40px] px-3.5 rounded-lg bg-[#0F1B2A] text-white text-sm font-semibold hover:bg-[#1F4FE0] transition-colors inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
      >
        <span>Start &amp; Inspect</span>
        <ArrowRight className="w-4 h-4" strokeWidth={1.75} />
      </button>
    );
  }

  if (c.stage === 'In Progress') {
    return (
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          setSelectedId(c.id);
        }}
        className="min-h-[40px] px-3.5 rounded-lg bg-[#1F4FE0] text-white text-sm font-semibold hover:bg-[#1840B8] transition-colors inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
      >
        <span>Upload Proof</span>
        <ArrowRight className="w-4 h-4" strokeWidth={1.75} />
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        setSelectedId(c.id);
      }}
      className="min-h-[40px] px-3.5 rounded-lg border border-[#DDE3EA] bg-white text-[#0F1B2A] text-sm font-semibold hover:bg-[#F5F7FA] transition-colors inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
    >
      <span>View Proof</span>
    </button>
  );
};

const tabs: { key: WorkerTab; label: string; count: number; badgeTone: string }[] = [
  {
    key: 'assigned',
    label: 'Assigned Queue',
    count: metrics.assignedTotal,
    badgeTone: 'bg-[#0F1B2A] text-white',
  },
  {
    key: 'urgent_p1',
    label: 'Urgent P1',
    count: metrics.urgentP1,
    badgeTone: 'bg-[#C23B22] text-white',
  },
  {
    key: 'in_progress',
    label: 'In Progress',
    count: metrics.inProgress,
    badgeTone: 'bg-[#1F4FE0] text-white',
  },
  {
    key: 'completed',
    label: 'Completed',
    count: metrics.completed,
    badgeTone: 'bg-[#E3E8EE] text-[#0F1B2A]',
  },
];

return (
    <div className="max-w-7xl mx-auto px-4 py-6 sm:px-6 space-y-6 antialiased">
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 pb-5 border-b border-[#E3E8EE]">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-2xl font-bold tracking-tight text-[#0F1B2A]">
              {isArchiveMode ? 'Completed Repairs Archive' : 'Field Crew Dispatch Queue'}
            </h1>
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full border border-[#DDE3EA] bg-[#F5F7FA] text-xs font-medium text-[#0F1B2A]">
              <Wrench className="w-3.5 h-3.5 text-[#1F4FE0]" strokeWidth={1.75} />
              <span data-user-content="true" className="font-mono text-[11px] tabular-nums">
                {crewLeadName} • {crewBadgeId}
              </span>
            </span>
          </div>
          <p className="text-sm text-[#44546A] mt-1">
            {isArchiveMode
              ? `Verified before/after photographic proofs and closed municipal work orders • ${crewDepartment}`
              : `On-site repair execution, GPS routing, and before/after photographic proof • ${crewDepartment}`}
          </p>
        </div>

        <button
          type="button"
          onClick={() => setGpsActive((v) => !v)}
          className={`self-start lg:self-auto inline-flex items-center gap-2 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
            gpsActive
              ? 'border-emerald-200 bg-emerald-50 text-[#1E9E6A]'
              : 'border-[#DDE3EA] bg-[#F5F7FA] text-[#5B6B7C]'
          }`}
        >
          <span
            className={`h-2 w-2 rounded-full ${
              gpsActive ? 'bg-[#1E9E6A] animate-pulse' : 'bg-[#7A8999]'
            }`}
          />
          <span>{gpsActive ? 'On Shift • GPS Active' : 'Shift Paused • GPS Off'}</span>
        </button>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="rounded-xl border border-[#E3E8EE] bg-white p-4">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-[#5B6B7C]">
            Ready to Start
          </p>
          <p className="mt-1.5 font-mono text-2xl font-bold text-[#0F1B2A] tabular-nums">
            {metrics.readyToStart}
          </p>
          <p className="mt-1 text-xs text-[#5B6B7C]">Verified &amp; dispatched</p>
        </div>

        <div
          className={`rounded-xl border bg-white p-4 ${
            metrics.urgentP1 > 0 ? 'border-[#C23B22]' : 'border-[#E3E8EE]'
          }`}
        >
          <p className="text-[11px] font-semibold uppercase tracking-wider text-[#5B6B7C]">
            Urgent P1 Tasks
          </p>
          <p
            className={`mt-1.5 font-mono text-2xl font-bold tabular-nums ${
              metrics.urgentP1 > 0 ? 'text-[#C23B22]' : 'text-[#0F1B2A]'
            }`}
          >
            {metrics.urgentP1}
          </p>
          <p className="mt-1 text-xs text-[#5B6B7C]">Immediate field dispatch</p>
        </div>

        <div className="rounded-xl border border-[#E3E8EE] bg-white p-4">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-[#5B6B7C]">
            Active In Progress
          </p>
          <p className="mt-1.5 font-mono text-2xl font-bold text-[#1F4FE0] tabular-nums">
            {metrics.inProgress}
          </p>
          <p className="mt-1 text-xs text-[#5B6B7C]">On-site repairs underway</p>
        </div>

        <div className="rounded-xl border border-[#E3E8EE] bg-white p-4">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-[#5B6B7C]">
            Proof Submitted / Resolved
          </p>
          <p className="mt-1.5 font-mono text-2xl font-bold text-[#1E9E6A] tabular-nums">
            {metrics.completed}
          </p>
          <p className="mt-1 text-xs text-[#5B6B7C]">Verified work orders</p>
        </div>
      </div>

      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
        {!isArchiveMode ? (
          <div className="flex flex-wrap items-center gap-2">
            {tabs.map((tab) => {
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
        ) : (
          <div className="text-sm font-semibold text-[#44546A]">
            Showing <span className="font-mono text-[#0F1B2A] tabular-nums">{filteredTasks.length}</span> completed &amp; proof-submitted repairs
          </div>
        )}

        <div className="relative w-full lg:w-72">
          <Search
            className="w-4 h-4 text-[#5B6B7C] absolute left-3 top-1/2 -translate-y-1/2"
            strokeWidth={1.75}
          />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search Ticket ID, ward, or issue..."
            className="w-full rounded-xl border border-[#DDE3EA] bg-white pl-9 pr-3 py-2.5 text-sm text-[#0F1B2A] placeholder:text-[#5B6B7C] focus:border-[#1F4FE0] focus:outline-none"
          />
        </div>
      </div>

      <div className="hidden md:block rounded-xl border border-[#DDE3EA] bg-white overflow-hidden">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="border-b border-[#E3E8EE] bg-[#F5F7FA] text-[11px] font-semibold uppercase tracking-wider text-[#5B6B7C]">
              <th className="py-3 px-3.5">Ticket ID</th>
              <th className="py-3 px-3.5">Work Order &amp; Location</th>
              <th className="py-3 px-3.5">Priority &amp; SLA</th>
              <th className="py-3 px-3.5">Stage</th>
              <th className="py-3 px-3.5">Route</th>
              <th className="py-3 px-3.5 text-right">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E3E8EE]">
            {filteredTasks.map((c) => {
              const isUrgent = c.slaHoursRemaining != null && c.slaHoursRemaining <= 6;
              const mapsUrl = `https://www.google.com/maps/search/?api=1&query=${c.lat},${c.lng}`;
              return (
                <tr
                  key={c.id}
                  onClick={() => setSelectedId(c.id)}
                  className="hover:bg-[#F5F7FA]/80 transition-colors cursor-pointer"
                >
                  <td className="py-3.5 px-3.5 font-mono text-xs font-bold text-[#0F1B2A] tabular-nums whitespace-nowrap">
                    {c.ticketNumber || c.id}
                  </td>
                  <td className="py-3.5 px-3.5">
                    <div className="flex items-center gap-3">
                      <img
                        src={getThumbUrl(c)}
                        alt={c.category}
                        className="w-12 h-12 rounded-lg object-cover border border-[#DDE3EA] bg-[#F5F7FA] shrink-0"
                      />
                      <div className="min-w-0">
                        <p data-no-translate="true" className="text-base font-semibold text-[#0F1B2A] line-clamp-1 max-w-[260px]">
                          {c.title}
                        </p>
                        <p data-no-translate="true" className="text-sm text-[#44546A] truncate max-w-[260px] mt-0.5">
                          {c.ward} • {c.category}
                        </p>
                      </div>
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
                          isUrgent ? 'text-[#C23B22]' : 'text-[#44546A]'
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
                  <td className="py-3.5 px-3.5 whitespace-nowrap text-xs">
                    <a
                      href={mapsUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={(e) => e.stopPropagation()}
                      className="inline-flex items-center gap-1 rounded-lg border border-[#DDE3EA] bg-white px-2.5 py-1.5 font-semibold text-[#1F4FE0] hover:bg-[#EAF0FF]"
                    >
                      <Navigation className="w-3.5 h-3.5" strokeWidth={1.75} />
                      <span>Maps</span>
                    </a>
                  </td>
                  <td className="py-3.5 px-3.5 text-right whitespace-nowrap">
                    {renderAction(c)}
                  </td>
                </tr>
              );
            })}
            {filteredTasks.length === 0 && (
              <tr>
                <td colSpan={6} className="py-12 text-center text-sm text-[#5B6B7C]">
                  No work orders match this queue filter.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <div className="md:hidden space-y-3">
        {filteredTasks.map((c) => {
          const isUrgent = c.slaHoursRemaining != null && c.slaHoursRemaining <= 6;
          const mapsUrl = `https://www.google.com/maps/search/?api=1&query=${c.lat},${c.lng}`;
          return (
            <div
              key={c.id}
              onClick={() => setSelectedId(c.id)}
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
                <img
                  src={getThumbUrl(c)}
                  alt={c.category}
                  className="w-12 h-12 rounded-lg object-cover border border-[#DDE3EA] bg-[#F5F7FA] shrink-0"
                />
                <div className="min-w-0">
                  <p data-no-translate="true" className="text-base font-semibold text-[#0F1B2A]">{c.title}</p>
                  <p data-no-translate="true" className="text-sm text-[#44546A] mt-0.5">
                    {c.ward} • {c.category}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span
                  data-ui-translate="true"
                  className={`rounded-md border px-2 py-0.5 font-medium ${STAGE_STYLES[c.stage]}`}
                >
                  {c.stage}
                </span>
                <span
                  className={`inline-flex items-center gap-1 font-mono font-semibold tabular-nums ${
                    isUrgent ? 'text-[#C23B22]' : 'text-[#44546A]'
                  }`}
                >
                  <Clock className="w-3.5 h-3.5" strokeWidth={1.75} />
                  {c.slaHoursRemaining == null ? 'SLA unavailable' : `${c.slaHoursRemaining}h left`}
                </span>
              </div>

              <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#E3E8EE]">
                <a
                  href={mapsUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={(e) => e.stopPropagation()}
                  className="inline-flex items-center gap-1 rounded-lg border border-[#DDE3EA] bg-white px-3 py-2 text-xs font-semibold text-[#1F4FE0]"
                >
                  <Navigation className="w-3.5 h-3.5" strokeWidth={1.75} />
                  <span>Maps</span>
                </a>
                {renderAction(c)}
              </div>
            </div>
          );
        })}
      </div>

      <FieldExecutionDrawer
        complaint={selectedTicket}
        onClose={() => setSelectedId(null)}
        onUpdateComplaint={onUpdateComplaint}
        crewLeadName={crewLeadName}
        crewBadgeId={crewBadgeId}
      />
    </div>
);
};
