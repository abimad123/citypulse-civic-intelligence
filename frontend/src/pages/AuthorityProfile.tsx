import React, { useMemo, useState } from 'react';
import {
  Building2,
  Check,
  CheckCircle2,
  Clock,
  Save,
  ShieldCheck,
  SlidersHorizontal,
  Users,
} from 'lucide-react';
import type { CivicComplaint } from '../types/civic';
import { useAuth } from '../context/AuthContext';

export interface AuthorityProfileProps {
  complaints: CivicComplaint[];
}

interface UlbEntry {
  id: string;
  label: string;
  zone: string;
  wards: string[];
  backupOfficers: string[];
}

const ULB_DIRECTORY: UlbEntry[] = [
  {
    id: 'mcl',
    label: 'Municipal Corporation Ludhiana (MCL) • Punjab',
    zone: 'Zone-D',
    wards: ['Gill Road', 'Sarabha Nagar', 'Model Town', 'Civil Lines', 'Dugri'],
    backupOfficers: ['Er. Gurpreet Kaur (MC-OFF-11)', 'Er. Manpreet Gill (MC-OFF-14)'],
  },
  {
    id: 'mcj',
    label: 'Municipal Corporation Jalandhar (MCJ) • Punjab',
    zone: 'Zone-B',
    wards: ['Model Town Jalandhar', 'Rama Mandi', 'Phagwara Gate', 'Cantt Road', 'Ladowali Road'],
    backupOfficers: ['Er. Navdeep Singh (MCJ-OFF-04)', 'Er. Simranjit Kaur (MCJ-OFF-09)'],
  },
  {
    id: 'kmc',
    label: 'Kollam Municipal Corporation (KMC) • Kerala',
    zone: 'Central Zone',
    wards: ['Chinnakada', 'Asramam', 'Kadappakada', 'Polayathode', 'Kottarakkara Town'],
    backupOfficers: ['Er. Anandakrishnan Nair (KMC-OFF-03)', 'Er. Lakshmi Menon (KMC-OFF-07)'],
  },
  {
    id: 'tmc',
    label: 'Thiruvananthapuram Municipal Corporation (TMC) • Kerala',
    zone: 'Technopark & Central',
    wards: ['Kazhakkoottam', 'Pattom', 'Vellayambalam', 'East Fort', 'Kowdiar'],
    backupOfficers: ['Er. Sreeraj Pillai (TMC-OFF-05)', 'Er. Meera Varma (TMC-OFF-12)'],
  },
  {
    id: 'mcd',
    label: 'Municipal Corporation of Delhi (MCD) • Delhi NCT',
    zone: 'South Zone',
    wards: ['Hauz Khas', 'Saket', 'Lajpat Nagar', 'Greater Kailash', 'Vasant Kunj'],
    backupOfficers: ['Er. Rajeshwari Sharma (MCD-OFF-19)', 'Er. Vikramaditya Rao (MCD-OFF-22)'],
  },
  {
    id: 'bbmp',
    label: 'Bruhat Bengaluru Mahanagara Palike (BBMP) • Karnataka',
    zone: 'East & Mahadevapura',
    wards: ['Indiranagar', 'Whitefield', 'Koramangala', 'HSR Layout', 'Marathahalli'],
    backupOfficers: ['Er. Karthik Hegde (BBMP-OFF-06)', 'Er. Divya Deshmukh (BBMP-OFF-15)'],
  },
  {
    id: 'bmc',
    label: 'Brihanmumbai Municipal Corporation (BMC) • Maharashtra',
    zone: 'H-West & K-West',
    wards: ['Bandra West', 'Andheri West', 'Juhu', 'Dadar', 'Powai'],
    backupOfficers: ['Er. Siddharth Kulkarni (BMC-OFF-08)', 'Er. Sneha Joshi (BMC-OFF-17)'],
  },
];

const ESCALATION_OPTIONS = [
  { id: 'lt_2h', label: 'Escalate P1 tickets when < 2 hours SLA remains' },
  { id: 'lt_4h', label: 'Escalate P1 tickets when < 4 hours SLA remains' },
  { id: 'immediate', label: 'Immediate on P1 arrival' },
];

const ACTION_TAG_STYLES: Record<string, { label: string; cls: string }> = {
  confirm: { label: 'VERIFIED', cls: 'bg-emerald-50 text-[#1E9E6A] border-emerald-200' },
  advance: { label: 'DISPATCHED', cls: 'bg-blue-50 text-[#1F4FE0] border-blue-200' },
  override: { label: 'OVERRIDE', cls: 'bg-red-50 text-[#C23B22] border-red-200' },
  revert: { label: 'REVERTED', cls: 'bg-amber-50 text-amber-800 border-amber-200' },
};

const STORAGE_KEY = 'citypulse_authority_profile';

export const AuthorityProfile: React.FC<AuthorityProfileProps> = ({ complaints }) => {
  const { user } = useAuth();

  const initialSaved = (() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  })();

  const defaultUlb =
    ULB_DIRECTORY.find((u) => u.id === initialSaved?.ulbId) || ULB_DIRECTORY[0];

  const [selectedUlbId, setSelectedUlbId] = useState<string>(defaultUlb.id);
  const [activeWards, setActiveWards] = useState<string[]>(
    initialSaved?.activeWards?.length ? initialSaved.activeWards : defaultUlb.wards.slice(0, 4)
  );
  const [dutyMode, setDutyMode] = useState<'active' | 'delegate'>(
    initialSaved?.dutyMode || 'active'
  );
  const [backupOfficer, setBackupOfficer] = useState<string>(
    initialSaved?.backupOfficer || defaultUlb.backupOfficers[0]
  );
  const [escalationRule, setEscalationRule] = useState<string>(
    initialSaved?.escalationRule || ESCALATION_OPTIONS[0].id
  );
  const [requireHitlLowConf, setRequireHitlLowConf] = useState<boolean>(
    initialSaved?.requireHitlLowConf ?? true
  );
  const [saved, setSaved] = useState(false);

  const currentUlb = useMemo(
    () => ULB_DIRECTORY.find((u) => u.id === selectedUlbId) || ULB_DIRECTORY[0],
    [selectedUlbId]
  );

  const officerName = user?.name || 'Harpreet Singh';
  const officerBadge = user?.badgeId || 'MC-OFF-08';
  const officerEmail = user?.email || 'commissioner.roads@mc-citypulse.gov.in';
  const initials = officerName
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0].toUpperCase())
    .join('');

  const metrics = useMemo(() => {
    const verified = complaints.filter(
      (c) =>
        c.stage === 'Authority Verified' ||
        c.stage === 'Assigned to Field' ||
        c.stage === 'In Progress' ||
        c.stage === 'Verification Uploaded' ||
        c.stage === 'Resolved' ||
        c.stage === 'Closed'
    ).length;

    const overrides = complaints.reduce(
      (sum, c) => sum + c.auditLogs.filter((l) => l.action === 'override').length,
      0
    );

    const dispatched = complaints.filter(
      (c) =>
        c.stage === 'Assigned to Field' ||
        c.stage === 'In Progress' ||
        c.stage === 'Verification Uploaded' ||
        c.stage === 'Resolved' ||
        c.stage === 'Closed'
    ).length;

    return { verified, overrides, dispatched, avgTriage: '14m' };
  }, [complaints]);

  const recentActions = useMemo(() => {
    return complaints
      .flatMap((c) =>
        c.auditLogs.map((log) => ({
          ...log,
          ticketId: c.id,
        }))
      )
      .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime())
      .slice(0, 4);
  }, [complaints]);

  const handleUlbChange = (nextId: string) => {
    const nextUlb = ULB_DIRECTORY.find((u) => u.id === nextId);
    if (!nextUlb) return;
    setSelectedUlbId(nextUlb.id);
    setActiveWards(nextUlb.wards.slice(0, 4));
    setBackupOfficer(nextUlb.backupOfficers[0]);
  };

  const toggleWard = (ward: string) => {
    setActiveWards((prev) =>
      prev.includes(ward) ? prev.filter((w) => w !== ward) : [...prev, ward]
    );
  };

  const handleSave = () => {
    try {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({
          ulbId: selectedUlbId,
          activeWards,
          dutyMode,
          backupOfficer,
          escalationRule,
          requireHitlLowConf,
        })
      );
    } catch {
      // Safe fallback if storage is unavailable
    }
    setSaved(true);
    setTimeout(() => setSaved(false), 2500);
  };

  return (
    <div className="w-full max-w-7xl mx-auto px-4 pt-4 pb-8 sm:px-6 antialiased">
      <div className="bg-white border border-[#DDE3EA] rounded-xl px-5 py-3.5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3.5 min-w-0">
          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-[#0F1B2A] text-white font-bold text-sm shrink-0">
            {initials || 'HS'}
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 data-user-content="true" className="text-base font-bold text-[#0F1B2A]">{officerName}</h1>
              <span className="font-mono text-xs font-semibold px-2 py-0.5 rounded border border-[#DDE3EA] bg-[#F5F7FA] text-[#1F4FE0] tabular-nums">
                {officerBadge}
              </span>
              <span data-user-content="true" className="font-mono text-xs text-[#5B6B7C] truncate">{officerEmail}</span>
            </div>
            <p data-user-content="true" className="text-xs text-[#44546A] truncate mt-0.5">
              Zonal Nodal Officer • {currentUlb.label} ({currentUlb.zone})
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-semibold text-[#1E9E6A]">
            <span className="h-1.5 w-1.5 rounded-full bg-[#1E9E6A]" />
            Gov.in SSO Active
          </span>

          <button
            type="button"
            onClick={handleSave}
            className={`h-9 px-4 rounded-lg text-sm font-semibold transition-colors inline-flex items-center gap-1.5 cursor-pointer ${
              saved
                ? 'bg-[#1E9E6A] text-white'
                : 'bg-[#1F4FE0] text-white hover:bg-[#1840B8]'
            }`}
          >
            {saved ? (
              <>
                <Check className="w-4 h-4" strokeWidth={1.75} />
                <span>Saved</span>
              </>
            ) : (
              <>
                <Save className="w-4 h-4" strokeWidth={1.75} />
                <span>Save Changes</span>
              </>
            )}
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 mt-4 items-start">
        <div className="lg:col-span-7 bg-white border border-[#DDE3EA] rounded-xl divide-y divide-[#E3E8EE]">
          <div className="p-4 sm:px-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <p className="text-sm font-semibold text-[#0F1B2A]">
                Posted Urban Local Body &amp; State
              </p>
              <p className="text-xs text-[#5B6B7C]">
                Primary municipal corporation assignment
              </p>
            </div>
            <div className="flex items-center gap-2 min-w-0 sm:w-auto">
              <Building2 className="w-4 h-4 text-[#1F4FE0] shrink-0" strokeWidth={1.75} />
              <select
                value={selectedUlbId}
                onChange={(e) => handleUlbChange(e.target.value)}
                className="min-w-[290px] max-w-full truncate rounded-lg border border-[#DDE3EA] bg-[#F5F7FA] px-3 py-2 text-xs font-semibold text-[#0F1B2A] focus:bg-white focus:border-[#1F4FE0] focus:outline-none"
              >
                {ULB_DIRECTORY.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="p-4 sm:px-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="shrink-0">
              <p className="text-sm font-semibold text-[#0F1B2A]">Active Ward Jurisdiction</p>
              <p className="text-xs text-[#5B6B7C]">
                {activeWards.length} of {currentUlb.wards.length} wards supervised
              </p>
            </div>
            <div className="flex flex-wrap sm:justify-end gap-1.5">
              {currentUlb.wards.map((ward) => {
                const selected = activeWards.includes(ward);
                return (
                  <button
                    key={ward}
                    type="button"
                    onClick={() => toggleWard(ward)}
                    className={`rounded-full border px-3 py-1 text-xs font-semibold transition-colors cursor-pointer ${
                      selected
                        ? 'border-[#1F4FE0] bg-[#EAF0FF] text-[#1F4FE0]'
                        : 'border-[#DDE3EA] bg-[#F5F7FA] text-[#5B6B7C] hover:text-[#0F1B2A]'
                    }`}
                  >
                    {ward}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="p-4 sm:px-5 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <p className="text-sm font-semibold text-[#0F1B2A]">Command Duty Mode</p>
                <p className="text-xs text-[#5B6B7C]">
                  Route P1 critical escalations directly or to a backup officer
                </p>
              </div>
              <div className="inline-flex rounded-lg border border-[#E3E8EE] bg-[#F5F7FA] p-1 self-start sm:self-auto">
                <button
                  type="button"
                  onClick={() => setDutyMode('active')}
                  className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                    dutyMode === 'active'
                      ? 'bg-white text-[#0F1B2A] border border-[#DDE3EA]'
                      : 'text-[#5B6B7C] hover:text-[#0F1B2A]'
                  }`}
                >
                  Active Command Duty
                </button>
                <button
                  type="button"
                  onClick={() => setDutyMode('delegate')}
                  className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                    dutyMode === 'delegate'
                      ? 'bg-white text-[#C23B22] border border-red-200'
                      : 'text-[#5B6B7C] hover:text-[#0F1B2A]'
                  }`}
                >
                  Delegate Urgent P1 Alerts
                </button>
              </div>
            </div>

            {dutyMode === 'delegate' && (
              <div className="rounded-lg border border-[#E3E8EE] bg-[#F5F7FA] px-3.5 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <span className="text-xs font-semibold text-[#0F1B2A]">
                  Backup Nodal Officer
                </span>
                <select
                  value={backupOfficer}
                  onChange={(e) => setBackupOfficer(e.target.value)}
                  className="min-w-[260px] max-w-full truncate rounded-lg border border-[#DDE3EA] bg-white px-3 py-1.5 text-xs font-semibold text-[#0F1B2A] focus:border-[#1F4FE0] focus:outline-none"
                >
                  {currentUlb.backupOfficers.map((off) => (
                    <option key={off} value={off}>
                      {off}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>

          <div className="p-4 sm:px-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <p className="text-sm font-semibold text-[#0F1B2A]">Auto-Escalation Threshold</p>
              <p className="text-xs text-[#5B6B7C]">
                Trigger commissioner alert before SLA deadline breach
              </p>
            </div>
            <select
              value={escalationRule}
              onChange={(e) => setEscalationRule(e.target.value)}
              className="min-w-[290px] max-w-full truncate rounded-lg border border-[#DDE3EA] bg-[#F5F7FA] px-3 py-2 text-xs font-semibold text-[#0F1B2A] focus:bg-white focus:border-[#1F4FE0] focus:outline-none"
            >
              {ESCALATION_OPTIONS.map((opt) => (
                <option key={opt.id} value={opt.id}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          <div className="p-4 sm:px-5 flex items-center justify-between gap-4">
            <div>
              <p className="text-sm font-semibold text-[#0F1B2A]">
                Low-Confidence AI Review Rule
              </p>
              <p className="text-xs text-[#5B6B7C]">
                Force manual HITL approval whenever YOLOv11 or fusion score is below 80%
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={requireHitlLowConf}
              onClick={() => setRequireHitlLowConf((v) => !v)}
              className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors cursor-pointer ${
                requireHitlLowConf
                  ? 'bg-[#1F4FE0] border-[#1F4FE0]'
                  : 'bg-[#E3E8EE] border-[#DDE3EA]'
              }`}
            >
              <span
                className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                  requireHitlLowConf ? 'translate-x-6' : 'translate-x-1'
                }`}
              />
            </button>
          </div>
        </div>

        <div className="lg:col-span-5">
          <div className="grid grid-cols-2 gap-3">
            <div className="rounded-xl border border-[#DDE3EA] bg-white p-4 space-y-1">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#5B6B7C]">
                <CheckCircle2 className="w-3.5 h-3.5 text-[#1E9E6A]" strokeWidth={1.75} />
                Tickets Verified
              </span>
              <p className="font-mono text-2xl font-bold text-[#0F1B2A] tabular-nums">
                {metrics.verified}
              </p>
            </div>

            <div className="rounded-xl border border-[#DDE3EA] bg-white p-4 space-y-1">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#5B6B7C]">
                <SlidersHorizontal className="w-3.5 h-3.5 text-[#1F4FE0]" strokeWidth={1.75} />
                AI Overrides
              </span>
              <p className="font-mono text-2xl font-bold text-[#0F1B2A] tabular-nums">
                {metrics.overrides}
              </p>
            </div>

            <div className="rounded-xl border border-[#DDE3EA] bg-white p-4 space-y-1">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#5B6B7C]">
                <Users className="w-3.5 h-3.5 text-[#1F4FE0]" strokeWidth={1.75} />
                Crews Dispatched
              </span>
              <p className="font-mono text-2xl font-bold text-[#0F1B2A] tabular-nums">
                {metrics.dispatched}
              </p>
            </div>

            <div className="rounded-xl border border-[#DDE3EA] bg-white p-4 space-y-1">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#5B6B7C]">
                <Clock className="w-3.5 h-3.5 text-[#1E9E6A]" strokeWidth={1.75} />
                Avg Triage Time
              </span>
              <p className="font-mono text-2xl font-bold text-[#1E9E6A] tabular-nums">
                {metrics.avgTriage}
              </p>
            </div>
          </div>

          <div className="mt-4 bg-white border border-[#DDE3EA] rounded-xl p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-[#0F1B2A] inline-flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-[#1F4FE0]" strokeWidth={1.75} />
                Recent Officer Audit Actions
              </h2>
              <span className="font-mono text-[11px] text-[#5B6B7C] tabular-nums">
                Latest {recentActions.length}
              </span>
            </div>

            <div className="divide-y divide-[#E3E8EE]">
              {recentActions.map((act, idx) => {
                const tag = ACTION_TAG_STYLES[act.action] || ACTION_TAG_STYLES.confirm;
                return (
                  <div
                    key={`${act.ticketId}-${act.timestamp}-${idx}`}
                    className="py-2.5 first:pt-1 last:pb-0 space-y-1"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="font-mono text-xs font-bold text-[#0F1B2A] tabular-nums">
                          {act.ticketId}
                        </span>
                        <span
                          className={`rounded border px-1.5 py-0.5 font-mono text-[10px] font-bold ${tag.cls}`}
                        >
                          {tag.label}
                        </span>
                      </div>
                      <span className="font-mono text-[11px] text-[#5B6B7C] tabular-nums shrink-0">
                        {new Date(act.timestamp).toLocaleDateString()}
                      </span>
                    </div>
                    <p data-no-translate="true" className="text-xs text-[#44546A] truncate">{act.reason}</p>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
