import React, { useMemo, useState } from 'react';
import {
  Building2,
  CheckCircle2,
  Clock,
  Mail,
  MapPin,
  ShieldAlert,
  ShieldCheck,
  SlidersHorizontal,
  Users,
} from 'lucide-react';
import type { CivicComplaint } from '../types/civic';
import { useAuth } from '../context/AuthContext';

export interface AuthorityProfileProps {
  complaints: CivicComplaint[];
}

const BACKUP_OFFICERS = [
  { id: 'MC-OFF-12', name: 'Amandeep Kaur • Joint Commissioner (Zone-B)' },
  { id: 'MC-OFF-19', name: 'Vikramjit Gill • Superintending Engineer (Roads)' },
  { id: 'MC-OFF-24', name: 'Neha Sharma • Nodal Officer (Smart Cities)' },
];

export const AuthorityProfile: React.FC<AuthorityProfileProps> = ({ complaints }) => {
  const { user } = useAuth();
  const [dutyMode, setDutyMode] = useState<'active' | 'delegate'>('active');
  const [backupOfficer, setBackupOfficer] = useState<string>(BACKUP_OFFICERS[0].id);
  const [savedNotice, setSavedNotice] = useState(false);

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

    return { verified, overrides, dispatched, avgResponse: '1.4h' };
  }, [complaints]);

  const handleToggleDuty = (next: 'active' | 'delegate') => {
    setDutyMode(next);
    setSavedNotice(true);
    setTimeout(() => setSavedNotice(false), 2500);
  };

  return (
    <div className="max-w-5xl mx-auto px-4 py-6 sm:px-6 space-y-6 antialiased">
      <div className="pb-5 border-b border-[#E3E8EE]">
        <h1 className="text-2xl font-bold tracking-tight text-[#0F1B2A]">
          Officer Profile &amp; Jurisdiction Settings
        </h1>
        <p className="text-sm text-[#44546A] mt-1">
          Indian Urban Local Body posting, P1 escalation routing, and HITL governance telemetry
        </p>
      </div>

      <div className="rounded-xl border border-[#DDE3EA] bg-white p-5 sm:p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-[#E3E8EE]">
          <div className="flex items-center gap-4">
            <div className="flex h-14 w-14 items-center justify-center rounded-xl bg-[#0F1B2A] text-white font-bold text-lg shrink-0">
              {(user?.name || 'Harpreet Singh').slice(0, 2).toUpperCase()}
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-xl font-bold text-[#0F1B2A]">
                  {user?.name || 'Harpreet Singh'}
                </h2>
                <span className="font-mono text-xs font-bold px-2.5 py-0.5 rounded-md border border-[#DDE3EA] bg-[#F5F7FA] text-[#1F4FE0] tabular-nums">
                  {user?.badgeId || 'MC-OFF-08'}
                </span>
              </div>
              <p className="text-sm text-[#44546A] mt-0.5">
                Zonal Nodal Officer — Smart Cities Mission
              </p>
            </div>
          </div>

          <span className="self-start sm:self-auto inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-semibold text-[#1E9E6A]">
            <span className="h-2 w-2 rounded-full bg-[#1E9E6A]" />
            Verified Gov.in Session
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 text-sm">
          <div className="rounded-xl border border-[#E3E8EE] bg-[#F5F7FA] p-4 space-y-1">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#5B6B7C]">
              <Building2 className="w-3.5 h-3.5 text-[#1F4FE0]" strokeWidth={1.75} />
              Urban Local Body
            </span>
            <p className="font-semibold text-[#0F1B2A]">Municipal Corporation Ludhiana</p>
            <p className="text-xs text-[#5B6B7C]">State: Punjab</p>
          </div>

          <div className="rounded-xl border border-[#E3E8EE] bg-[#F5F7FA] p-4 space-y-1">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#5B6B7C]">
              <MapPin className="w-3.5 h-3.5 text-[#1F4FE0]" strokeWidth={1.75} />
              Assigned Jurisdiction
            </span>
            <p className="font-semibold text-[#0F1B2A]">Zone-D • 4 Wards</p>
            <p className="text-xs text-[#5B6B7C]">Gill Road, Sarabha Nagar, Model Town, Civil Lines</p>
          </div>

          <div className="rounded-xl border border-[#E3E8EE] bg-[#F5F7FA] p-4 space-y-1 sm:col-span-2 lg:col-span-1">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#5B6B7C]">
              <Mail className="w-3.5 h-3.5 text-[#1F4FE0]" strokeWidth={1.75} />
              Government ID Email
            </span>
            <p className="font-mono text-xs font-semibold text-[#0F1B2A] break-all">
              {user?.email || 'commissioner.roads@mc-citypulse.gov.in'}
            </p>
            <p className="text-xs text-[#5B6B7C]">Department: {user?.department || 'Roads & Public Works'}</p>
          </div>
        </div>
      </div>

      <div className="rounded-xl border border-[#DDE3EA] bg-white p-5 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h3 className="text-base font-bold text-[#0F1B2A]">
              Duty &amp; Escalation Routing
            </h3>
            <p className="text-xs text-[#5B6B7C]">
              Control whether urgent P1 alerts route directly to your console or a backup nodal officer
            </p>
          </div>
          {savedNotice && (
            <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#1E9E6A]">
              <CheckCircle2 className="w-3.5 h-3.5" strokeWidth={1.75} />
              Routing updated
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <button
            type="button"
            onClick={() => handleToggleDuty('active')}
            className={`min-h-[56px] flex items-center gap-3 rounded-xl border p-4 text-left transition-colors cursor-pointer ${
              dutyMode === 'active'
                ? 'border-[#1F4FE0] bg-[#EAF0FF]'
                : 'border-[#DDE3EA] bg-white hover:bg-[#F5F7FA]'
            }`}
          >
            <ShieldCheck
              className={`w-5 h-5 shrink-0 ${
                dutyMode === 'active' ? 'text-[#1F4FE0]' : 'text-[#5B6B7C]'
              }`}
              strokeWidth={1.75}
            />
            <div>
              <p className="text-sm font-bold text-[#0F1B2A]">Active Command Duty</p>
              <p className="text-xs text-[#44546A]">Receive all Zone-D P1 &amp; SLA breach alerts</p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => handleToggleDuty('delegate')}
            className={`min-h-[56px] flex items-center gap-3 rounded-xl border p-4 text-left transition-colors cursor-pointer ${
              dutyMode === 'delegate'
                ? 'border-[#C23B22] bg-red-50/70'
                : 'border-[#DDE3EA] bg-white hover:bg-[#F5F7FA]'
            }`}
          >
            <ShieldAlert
              className={`w-5 h-5 shrink-0 ${
                dutyMode === 'delegate' ? 'text-[#C23B22]' : 'text-[#5B6B7C]'
              }`}
              strokeWidth={1.75}
            />
            <div>
              <p className="text-sm font-bold text-[#0F1B2A]">Delegate Urgent P1 Alerts</p>
              <p className="text-xs text-[#44546A]">Forward critical escalations to backup officer</p>
            </div>
          </button>
        </div>

        {dutyMode === 'delegate' && (
          <div className="rounded-xl border border-[#E3E8EE] bg-[#F5F7FA] p-4 space-y-2">
            <label className="block text-xs font-semibold text-[#0F1B2A]">
              Backup Nodal Officer
            </label>
            <select
              value={backupOfficer}
              onChange={(e) => {
                setBackupOfficer(e.target.value);
                setSavedNotice(true);
                setTimeout(() => setSavedNotice(false), 2500);
              }}
              className="w-full sm:max-w-md rounded-lg border border-[#DDE3EA] bg-white px-3 py-2 text-sm text-[#0F1B2A] focus:border-[#1F4FE0] focus:outline-none"
            >
              {BACKUP_OFFICERS.map((off) => (
                <option key={off.id} value={off.id}>
                  {off.name} ({off.id})
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      <div className="space-y-3">
        <h3 className="text-base font-bold text-[#0F1B2A]">Officer HITL Governance Metrics</h3>
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
          <div className="rounded-xl border border-[#E3E8EE] bg-white p-4 space-y-1">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#5B6B7C]">
              <CheckCircle2 className="w-3.5 h-3.5 text-[#1E9E6A]" strokeWidth={1.75} />
              Tickets Verified
            </span>
            <p className="font-mono text-2xl font-bold text-[#0F1B2A] tabular-nums">
              {metrics.verified}
            </p>
          </div>

          <div className="rounded-xl border border-[#E3E8EE] bg-white p-4 space-y-1">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#5B6B7C]">
              <SlidersHorizontal className="w-3.5 h-3.5 text-[#1F4FE0]" strokeWidth={1.75} />
              AI Overrides Recorded
            </span>
            <p className="font-mono text-2xl font-bold text-[#0F1B2A] tabular-nums">
              {metrics.overrides}
            </p>
          </div>

          <div className="rounded-xl border border-[#E3E8EE] bg-white p-4 space-y-1">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#5B6B7C]">
              <Users className="w-3.5 h-3.5 text-[#1F4FE0]" strokeWidth={1.75} />
              Crews Dispatched
            </span>
            <p className="font-mono text-2xl font-bold text-[#0F1B2A] tabular-nums">
              {metrics.dispatched}
            </p>
          </div>

          <div className="rounded-xl border border-[#E3E8EE] bg-white p-4 space-y-1">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#5B6B7C]">
              <Clock className="w-3.5 h-3.5 text-[#1E9E6A]" strokeWidth={1.75} />
              Avg Response Time
            </span>
            <p className="font-mono text-2xl font-bold text-[#1E9E6A] tabular-nums">
              {metrics.avgResponse}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};
