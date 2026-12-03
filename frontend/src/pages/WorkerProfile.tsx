import React, { useMemo, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Clock,
  HardHat,
  Save,
  ShieldCheck,
  Wrench,
} from 'lucide-react';
import type { CivicCategory, CivicComplaint } from '../types/civic';
import { useAuth } from '../context/AuthContext';

export interface WorkerProfileProps {
  complaints: CivicComplaint[];
}

const ALL_WARDS = ['Gill Road', 'Sarabha Nagar', 'Model Town', 'Civil Lines', 'Dugri'];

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

const STORAGE_KEY = 'citypulse_worker_profile';

export const WorkerProfile: React.FC<WorkerProfileProps> = ({ complaints }) => {
  const { user } = useAuth();

  const initialSaved = (() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  })();

  const [vehicleRadio, setVehicleRadio] = useState<string>(
    initialSaved?.vehicleRadio || 'PB-10-MC-4821 • VHF-CH-04'
  );
  const [assignedWards, setAssignedWards] = useState<string[]>(
    initialSaved?.assignedWards || ['Model Town', 'Sarabha Nagar', 'Gill Road']
  );
  const [shiftActive, setShiftActive] = useState<boolean>(
    initialSaved?.shiftActive ?? true
  );
  const [gpsSync, setGpsSync] = useState<boolean>(initialSaved?.gpsSync ?? true);
  const [ppeVerified, setPpeVerified] = useState<boolean>(
    initialSaved?.ppeVerified ?? true
  );
  const [saved, setSaved] = useState(false);

  const crewName = user?.name || 'Rajesh Kumar';
  const crewBadge = user?.badgeId || 'CREW-RD-04';
  const initials = crewName
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0].toUpperCase())
    .join('');

  const metrics = useMemo(() => {
    const completed = complaints.filter(
      (c) =>
        c.stage === 'Verification Uploaded' ||
        c.stage === 'Resolved' ||
        c.stage === 'Closed'
    ).length;

    const assigned = complaints.filter(
      (c) =>
        c.stage === 'Authority Verified' ||
        c.stage === 'Assigned to Field' ||
        c.stage === 'In Progress'
    ).length;

    return {
      completed,
      ssimMatch: '95.2%',
      assigned,
      avgResolution: '3.4h',
    };
  }, [complaints]);

  const recentVerified = useMemo(() => {
    const verified = complaints.filter(
      (c) =>
        c.stage === 'Verification Uploaded' ||
        c.stage === 'Resolved' ||
        c.stage === 'Closed'
    );
    return (verified.length > 0 ? verified : complaints).slice(0, 4);
  }, [complaints]);

  const toggleWard = (ward: string) => {
    setAssignedWards((prev) =>
      prev.includes(ward) ? prev.filter((w) => w !== ward) : [...prev, ward]
    );
  };

  const handleSave = () => {
    try {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({
          vehicleRadio,
          assignedWards,
          shiftActive,
          gpsSync,
          ppeVerified,
        })
      );
    } catch {
      // Safe fallback
    }
    setSaved(true);
    setTimeout(() => setSaved(false), 2500);
  };

  const getThumbUrl = (c: CivicComplaint) => {
    if (c.imageUrl && !c.imageUrl.includes('key=***')) return c.imageUrl;
    return FALLBACK_THUMBS[c.category] || FALLBACK_THUMBS.Pothole;
  };

  return (
    <div className="w-full max-w-7xl mx-auto px-4 pt-4 pb-8 sm:px-6 antialiased">
      <div className="bg-white border border-[#DDE3EA] rounded-xl px-5 py-3.5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3.5 min-w-0">
          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-[#0F1B2A] text-white font-bold text-sm shrink-0">
            {initials || 'RK'}
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 data-user-content="true" className="text-base font-bold text-[#0F1B2A]">{crewName}</h1>
              <span className="font-mono text-xs font-semibold px-2 py-0.5 rounded border border-[#DDE3EA] bg-[#F5F7FA] text-[#1F4FE0] tabular-nums">
                {crewBadge}
              </span>
              <span
                className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                  shiftActive
                    ? 'border-emerald-200 bg-emerald-50 text-[#1E9E6A]'
                    : 'border-[#DDE3EA] bg-[#F5F7FA] text-[#5B6B7C]'
                }`}
              >
                <span
                  className={`h-1.5 w-1.5 rounded-full ${
                    shiftActive ? 'bg-[#1E9E6A]' : 'bg-[#7A8999]'
                  }`}
                />
                {shiftActive ? 'On Shift • GPS Active' : 'Off Shift / Break'}
              </span>
            </div>
              <p data-user-content="true" className="text-xs text-[#44546A] truncate mt-0.5">
              Senior Field Technician • Roads &amp; Public Works (Zone-D)
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={handleSave}
          className={`h-9 px-4 rounded-lg text-sm font-semibold transition-colors inline-flex items-center gap-1.5 cursor-pointer shrink-0 ${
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
              <span>Save Shift Settings</span>
            </>
          )}
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 mt-4 items-start">
        <div className="lg:col-span-7 space-y-4">
          <div className="bg-white border border-[#DDE3EA] rounded-xl divide-y divide-[#E3E8EE]">
            <div className="p-4 sm:px-5 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <p className="text-sm font-semibold text-[#0F1B2A]">
                  Municipal Unit &amp; Trade
                </p>
                <p className="text-xs text-[#5B6B7C]">Assigned operational crew division</p>
              </div>
              <p className="text-xs sm:text-sm font-semibold text-[#0F1B2A]">
                Roads &amp; Public Works • Asphalt &amp; Civil Patching Crew #4
              </p>
            </div>

            <div className="p-4 sm:px-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <p className="text-sm font-semibold text-[#0F1B2A]">
                  Service Vehicle &amp; Radio ID
                </p>
                <p className="text-xs text-[#5B6B7C]">Active fleet registration &amp; VHF channel</p>
              </div>
              <input
                type="text"
                value={vehicleRadio}
                onChange={(e) => setVehicleRadio(e.target.value)}
                className="sm:w-72 rounded-lg border border-[#DDE3EA] bg-[#F5F7FA] px-3 py-2 font-mono text-xs font-semibold text-[#0F1B2A] focus:bg-white focus:border-[#1F4FE0] focus:outline-none"
              />
            </div>

            <div className="p-4 sm:px-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="shrink-0">
                <p className="text-sm font-semibold text-[#0F1B2A]">
                  Assigned Ward Coverage
                </p>
                <p className="text-xs text-[#5B6B7C]">
                  {assignedWards.length} of {ALL_WARDS.length} wards active
                </p>
              </div>
              <div className="flex flex-wrap sm:justify-end gap-1.5">
                {ALL_WARDS.map((ward) => {
                  const selected = assignedWards.includes(ward);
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

            <div className="p-4 sm:px-5 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <p className="text-sm font-semibold text-[#0F1B2A]">
                  Reporting Nodal Officer
                </p>
                <p className="text-xs text-[#5B6B7C]">Escalation &amp; sign-off authority</p>
              </div>
              <p className="text-xs sm:text-sm font-semibold text-[#0F1B2A]">
                <span data-no-translate="true">Harpreet Singh (<span className="font-mono">MC-OFF-08</span>) • Municipal Corporation Ludhiana</span>
              </p>
            </div>
          </div>

          <div className="bg-white border border-[#DDE3EA] rounded-xl divide-y divide-[#E3E8EE]">
            <div className="p-4 sm:px-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <p className="text-sm font-semibold text-[#0F1B2A]">
                  Active Dispatch Availability
                </p>
                <p className="text-xs text-[#5B6B7C]">
                  Receive automated P1/P2 work order dispatches
                </p>
              </div>
              <div className="inline-flex rounded-lg border border-[#E3E8EE] bg-[#F5F7FA] p-1 self-start sm:self-auto">
                <button
                  type="button"
                  onClick={() => setShiftActive(true)}
                  className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                    shiftActive
                      ? 'bg-white text-[#1E9E6A] border border-emerald-200'
                      : 'text-[#5B6B7C] hover:text-[#0F1B2A]'
                  }`}
                >
                  On Shift • Ready for Dispatch
                </button>
                <button
                  type="button"
                  onClick={() => setShiftActive(false)}
                  className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                    !shiftActive
                      ? 'bg-white text-[#0F1B2A] border border-[#DDE3EA]'
                      : 'text-[#5B6B7C] hover:text-[#0F1B2A]'
                  }`}
                >
                  Off Shift / Break
                </button>
              </div>
            </div>

            <div className="p-4 sm:px-5 flex items-center justify-between gap-4">
              <div>
                <p className="text-sm font-semibold text-[#0F1B2A]">
                  GPS Geotagging &amp; Offline Proof Sync
                </p>
                <p className="text-xs text-[#5B6B7C]">
                  Stamp Before/After photos with coordinates and queue offline if signal drops
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={gpsSync}
                onClick={() => setGpsSync((v) => !v)}
                className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors cursor-pointer ${
                  gpsSync
                    ? 'bg-[#1F4FE0] border-[#1F4FE0]'
                    : 'bg-[#E3E8EE] border-[#DDE3EA]'
                }`}
              >
                <span
                  className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                    gpsSync ? 'translate-x-6' : 'translate-x-1'
                  }`}
                />
              </button>
            </div>

            <div className="p-4 sm:px-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <p className="text-sm font-semibold text-[#0F1B2A]">
                  Pre-Shift PPE &amp; Road Safety Gear Check
                </p>
                <p className="text-xs text-[#5B6B7C]">
                  Mandatory municipal safety verification before field dispatch
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPpeVerified((v) => !v)}
                className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer self-start sm:self-auto ${
                  ppeVerified
                    ? 'border-emerald-200 bg-emerald-50 text-[#1E9E6A]'
                    : 'border-[#DDE3EA] bg-[#F5F7FA] text-[#44546A]'
                }`}
              >
                <HardHat className="w-3.5 h-3.5" strokeWidth={1.75} />
                <span>High-Vis Vests, Barricade Cones &amp; First-Aid Verified</span>
              </button>
            </div>
          </div>
        </div>

        <div className="lg:col-span-5">
          <div className="grid grid-cols-2 gap-3">
            <div className="rounded-xl border border-[#DDE3EA] bg-white p-4 space-y-1">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#5B6B7C]">
                <CheckCircle2 className="w-3.5 h-3.5 text-[#1E9E6A]" strokeWidth={1.75} />
                Jobs Completed
              </span>
              <p className="font-mono text-2xl font-bold text-[#0F1B2A] tabular-nums">
                {metrics.completed}
              </p>
            </div>

            <div className="rounded-xl border border-[#DDE3EA] bg-white p-4 space-y-1">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#5B6B7C]">
                <ShieldCheck className="w-3.5 h-3.5 text-[#1E9E6A]" strokeWidth={1.75} />
                Avg SSIM Match
              </span>
              <p className="font-mono text-2xl font-bold text-[#1E9E6A] tabular-nums">
                {metrics.ssimMatch}
              </p>
            </div>

            <div className="rounded-xl border border-[#DDE3EA] bg-white p-4 space-y-1">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#5B6B7C]">
                <Wrench className="w-3.5 h-3.5 text-[#1F4FE0]" strokeWidth={1.75} />
                Active Assigned
              </span>
              <p className="font-mono text-2xl font-bold text-[#0F1B2A] tabular-nums">
                {metrics.assigned}
              </p>
            </div>

            <div className="rounded-xl border border-[#DDE3EA] bg-white p-4 space-y-1">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#5B6B7C]">
                <Clock className="w-3.5 h-3.5 text-[#1F4FE0]" strokeWidth={1.75} />
                Avg Resolution Time
              </span>
              <p className="font-mono text-2xl font-bold text-[#0F1B2A] tabular-nums">
                {metrics.avgResolution}
              </p>
            </div>
          </div>

          <div className="mt-4 bg-white border border-[#DDE3EA] rounded-xl p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-[#0F1B2A]">Recent Verified Repairs</h2>
              <span className="font-mono text-[11px] text-[#5B6B7C] tabular-nums">
                Latest {recentVerified.length}
              </span>
            </div>

            <div className="divide-y divide-[#E3E8EE]">
              {recentVerified.map((ticket) => (
                <div
                  key={ticket.id}
                  className="py-2.5 first:pt-1 last:pb-0 flex items-center gap-3"
                >
                  <img
                    src={getThumbUrl(ticket)}
                    alt={ticket.category}
                    className="w-10 h-10 rounded-lg object-cover border border-[#DDE3EA] bg-[#F5F7FA] shrink-0"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-xs font-bold text-[#0F1B2A] tabular-nums">
                        {ticket.id}
                      </span>
                      <span className="rounded-full bg-emerald-50 border border-emerald-200 px-2 py-0.5 text-[10px] font-semibold text-[#1E9E6A] shrink-0">
                        SSIM Verified
                      </span>
                    </div>
                      <p data-no-translate="true" className="text-xs text-[#44546A] truncate mt-0.5">{ticket.ward}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
