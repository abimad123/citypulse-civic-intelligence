import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  Check,
  Lock,
  Save,
  ShieldCheck,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import type { CivicComplaint, TicketStage } from '../types/civic';
import { CivicMediaImage } from '../components/common/CivicMediaImage';
import {
  IndianLocationSelector,
  type IndianLocationValue,
} from '../components/common/IndianLocationSelector';

export interface CitizenProfileProps {
  complaints: CivicComplaint[];
  onViewSubmissions?: () => void;
}

type LanguageOption = 'English' | 'Hindi' | 'Punjabi' | 'Malayalam' | 'Tamil' | 'Marathi';

const LANGUAGE_OPTIONS: LanguageOption[] = [
  'English',
  'Hindi',
  'Punjabi',
  'Malayalam',
  'Tamil',
  'Marathi',
];

const STAGE_BADGES: Record<TicketStage, { label: string; cls: string }> = {
  Submitted: { label: 'Received', cls: 'bg-slate-100 text-[#44546A] border-[#DDE3EA]' },
  'AI Analyzed': { label: 'Under Officer Review', cls: 'bg-blue-50 text-[#1F4FE0] border-blue-200' },
  'Authority Verified': { label: 'Approved for Repair', cls: 'bg-indigo-50 text-indigo-800 border-indigo-200' },
  'Assigned to Field': { label: 'Team Assigned', cls: 'bg-amber-50 text-amber-800 border-amber-200' },
  'In Progress': { label: 'Repair Underway', cls: 'bg-amber-50 text-amber-900 border-amber-300' },
  'Verification Uploaded': { label: 'Ready for Your Check', cls: 'bg-emerald-50 text-[#1E9E6A] border-emerald-200' },
  Resolved: { label: 'Issue Fixed', cls: 'bg-emerald-50 text-[#1E9E6A] border-emerald-200' },
  Closed: { label: 'Issue Fixed', cls: 'bg-emerald-50 text-[#1E9E6A] border-emerald-200' },
  Rejected: { label: 'Report Rejected', cls: 'bg-red-50 text-[#C23B22] border-red-200' },
  Reopened: { label: 'Reopened', cls: 'bg-blue-50 text-[#1F4FE0] border-blue-200' },
};

export const CitizenProfile: React.FC<CitizenProfileProps> = ({
  complaints,
  onViewSubmissions,
}) => {
  const { user, updateProfile } = useAuth();
  const prefs = user?.preferences || {};

  const [name, setName] = useState(user?.name || 'Arjun Sharma');
  const email = user?.email || 'arjun.sharma@gmail.com';
  const cleanPhone = (prefs.phone || user?.phone || '9876543210').replace(/\D/g, '').replace(/^91(?=\d{10}$)/, '');
  const [phone, setPhone] = useState(cleanPhone);
  const [preferredLanguage, setPreferredLanguage] = useState<LanguageOption>(
    LANGUAGE_OPTIONS.includes(prefs.preferredLanguage as LanguageOption)
      ? (prefs.preferredLanguage as LanguageOption)
      : 'English'
  );

  const [location, setLocation] = useState<IndianLocationValue>({
    state: prefs.state || 'Punjab',
    stateIso: 'PB',
    district: prefs.district || 'Ludhiana',
    city: prefs.city || 'Ludhiana Municipal Corporation',
    ward: prefs.ward || user?.ward || 'Model Town',
    pincode: prefs.pincode || '141002',
    landmark: prefs.landmark || 'Near Gol Market Chowk, opposite SBI branch',
  });

  const [smsWhatsappAlerts, setSmsWhatsappAlerts] = useState(prefs.smsWhatsappAlerts ?? true);
  const [autoStripMetadata, setAutoStripMetadata] = useState(prefs.autoStripMetadata ?? true);
  const [saved, setSaved] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState('');

  useEffect(() => {
    if (!user) return;
    const p = user.preferences || {};
    const lang = LANGUAGE_OPTIONS.includes(p.preferredLanguage as LanguageOption) ? p.preferredLanguage as LanguageOption : 'English';
    setName(user.name);
    setPhone((p.phone || user.phone || '').replace(/\D/g, '').replace(/^91(?=\d{10}$)/, ''));
    setPreferredLanguage(lang);
    setLocation({
      state: p.state || 'Punjab',
      district: p.district || 'Ludhiana',
      city: p.city || 'Ludhiana Municipal Corporation',
      ward: p.ward || user.ward || 'Model Town',
      pincode: p.pincode || '141002',
      landmark: p.landmark || '',
    });
    setSmsWhatsappAlerts(p.smsWhatsappAlerts ?? true);
    setAutoStripMetadata(p.autoStripMetadata ?? true);
  }, [user]);

  const initials = name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0].toUpperCase())
    .join('');

  const resolvedCount = useMemo(
    () =>
      complaints.filter(
        (c) => c.stage === 'Resolved' || c.stage === 'Closed'
      ).length,
    [complaints]
  );

  const recentSubmissions = useMemo(() => complaints.slice(0, 4), [complaints]);

  const handleSave = async () => {
    setSaving(true);
    setSaved(false);
    setSaveError('');
    try {
      await updateProfile({
        name: name.trim(),
        phone: phone.trim() || null,
        preferredLanguage,
        state: location.state,
        district: location.district,
        city: location.city,
        ward: location.ward,
        pincode: location.pincode,
        landmark: location.landmark || '',
        smsWhatsappAlerts,
        autoStripMetadata,
      });
      setSaved(true);
      setTimeout(() => setSaved(false), 2500);
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'Profile could not be saved. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="w-full max-w-7xl mx-auto px-4 pt-4 pb-8 sm:px-6 antialiased">
      <div className="bg-white border border-[#DDE3EA] rounded-xl px-5 py-3.5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3.5 min-w-0">
          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-[#0F1B2A] text-white font-bold text-sm shrink-0">
            {initials || 'AR'}
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 data-user-content="true" className="text-base font-bold text-[#0F1B2A]">{name}</h1>
              <span className="font-mono text-xs font-semibold px-2 py-0.5 rounded border border-[#DDE3EA] bg-[#F5F7FA] text-[#1F4FE0] tabular-nums">
                {user?.badgeId || 'CIT-1042'}
              </span>
              <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-[#1E9E6A]">
                <ShieldCheck className="w-3 h-3" strokeWidth={1.75} />
                Verified Resident
              </span>
            </div>
            <p data-user-content="true" className="text-xs text-[#44546A] truncate mt-0.5">
              {email} • {location.ward || 'Model Town'}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={handleSave}
          disabled={saving}
          aria-busy={saving}
          className={`h-9 px-4 rounded-lg text-sm font-semibold transition-colors inline-flex items-center gap-1.5 cursor-pointer shrink-0 ${
            saved
              ? 'bg-[#1E9E6A] text-white'
              : 'bg-[#1F4FE0] text-white hover:bg-[#1840B8]'
          }`}
        >
          {saving ? (
            <span>Saving…</span>
          ) : saved ? (
            <>
              <Check className="w-4 h-4" strokeWidth={1.75} />
              <span>Saved</span>
            </>
          ) : (
            <>
              <Save className="w-4 h-4" strokeWidth={1.75} />
              <span>Save Profile</span>
            </>
          )}
        </button>
      </div>
      {saved && <p role="status" aria-live="polite" className="mt-3 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-[#147A54]">Profile saved successfully.</p>}
      {saveError && <p role="alert" className="mt-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{saveError}</p>}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 mt-4 items-start">
        <div className="lg:col-span-7">
          <div className="bg-white border border-[#DDE3EA] rounded-xl p-5 space-y-4">
            <h2 className="text-sm font-bold text-[#0F1B2A]">Personal &amp; Contact Details</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label className="block text-xs font-semibold text-[#44546A] mb-1">
                  Full Name
                </label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full rounded-lg border border-[#DDE3EA] bg-[#F5F7FA] px-3 py-2 text-sm text-[#0F1B2A] focus:bg-white focus:border-[#1F4FE0] focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#44546A] mb-1">
                  Email Address
                </label>
                <input
                  type="email"
                  value={email}
                  readOnly
                  className="w-full rounded-lg border border-[#DDE3EA] bg-[#F5F7FA] px-3 py-2 text-sm text-[#0F1B2A] focus:bg-white focus:border-[#1F4FE0] focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#44546A] mb-1">
                  Phone (+91)
                </label>
                <div className="flex rounded-lg border border-[#DDE3EA] overflow-hidden focus-within:border-[#1F4FE0]">
                  <span className="inline-flex items-center px-3 bg-[#F5F7FA] font-mono text-xs font-bold text-[#44546A] border-r border-[#DDE3EA]">
                    +91
                  </span>
                  <input
                    type="tel"
                    maxLength={10}
                    value={phone}
                    onChange={(e) => setPhone(e.target.value.replace(/\D/g, ''))}
                    className="w-full px-3 py-2 font-mono text-sm tabular-nums text-[#0F1B2A] bg-white focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#44546A] mb-1">
                  Preferred Language
                </label>
                <select
                  value={preferredLanguage}
                  onChange={(e) => setPreferredLanguage(e.target.value as LanguageOption)}
                  className="w-full rounded-lg border border-[#DDE3EA] bg-[#F5F7FA] px-3 py-2 text-sm text-[#0F1B2A] focus:bg-white focus:border-[#1F4FE0] focus:outline-none"
                >
                  {LANGUAGE_OPTIONS.map((lang) => (
                    <option key={lang} value={lang}>
                      {lang}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          <div className="mt-4 bg-white border border-[#DDE3EA] rounded-xl p-5 space-y-3">
            <div>
              <h2 className="text-sm font-bold text-[#0F1B2A]">Default Municipal Address</h2>
              <p className="text-xs text-[#5B6B7C]">
                Auto-fills when filing a new incident
              </p>
            </div>
            <IndianLocationSelector
              value={location}
              onChange={setLocation}
              showLiveGps={true}
              showLandmark={true}
            />
          </div>

          <div className="mt-4 bg-white border border-[#DDE3EA] rounded-xl divide-y divide-[#E3E8EE]">
            <div className="p-4 sm:px-5 flex items-center justify-between gap-4">
              <div>
                <p className="text-sm font-semibold text-[#0F1B2A]">
                  Repair Status Notifications
                </p>
                <p className="text-xs text-[#5B6B7C]">
                  Instant SMS and email alerts when an officer approves or a crew resolves a ticket
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={smsWhatsappAlerts}
                onClick={() => setSmsWhatsappAlerts((v) => !v)}
                className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors cursor-pointer ${
                  smsWhatsappAlerts
                    ? 'bg-[#1F4FE0] border-[#1F4FE0]'
                    : 'bg-[#E3E8EE] border-[#DDE3EA]'
                }`}
              >
                <span
                  className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                    smsWhatsappAlerts ? 'translate-x-6' : 'translate-x-1'
                  }`}
                />
              </button>
            </div>

            <div className="p-4 sm:px-5 flex items-center justify-between gap-4">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <p className="text-sm font-semibold text-[#0F1B2A]">
                    Automatic EXIF &amp; GPS Privacy Scrubbing (DPDP Act 2023)
                  </p>
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 border border-emerald-200 px-2 py-0.5 text-[10px] font-semibold text-[#1E9E6A]">
                    <Lock className="w-3 h-3" strokeWidth={1.75} />
                    Active
                  </span>
                </div>
                <p className="text-xs text-[#5B6B7C]">
                  Personal camera metadata is stripped from uploaded photos before public indexing
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={autoStripMetadata}
                onClick={() => setAutoStripMetadata((v) => !v)}
                className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors cursor-pointer ${
                  autoStripMetadata
                    ? 'bg-[#1E9E6A] border-[#1E9E6A]'
                    : 'bg-[#E3E8EE] border-[#DDE3EA]'
                }`}
              >
                <span
                  className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                    autoStripMetadata ? 'translate-x-6' : 'translate-x-1'
                  }`}
                />
              </button>
            </div>
          </div>
        </div>

        <div className="lg:col-span-5">
          <div className="grid grid-cols-3 gap-3">
            <div className="rounded-xl border border-[#DDE3EA] bg-white p-3.5 space-y-1">
              <span className="text-[11px] font-semibold text-[#5B6B7C] block">
                Reports Filed
              </span>
              <span className="font-mono text-2xl font-bold text-[#0F1B2A] tabular-nums block">
                {complaints.length}
              </span>
            </div>

            <div className="rounded-xl border border-[#DDE3EA] bg-white p-3.5 space-y-1">
              <span className="text-[11px] font-semibold text-[#5B6B7C] block">
                Verified Resolved
              </span>
              <span className="font-mono text-2xl font-bold text-[#1E9E6A] tabular-nums block">
                {resolvedCount}
              </span>
            </div>

            <div className="rounded-xl border border-[#DDE3EA] bg-white p-3.5 space-y-1">
              <span className="text-[11px] font-semibold text-[#5B6B7C] block">
                Civic Trust Score
              </span>
              <span className="font-mono text-2xl font-bold text-[#1F4FE0] tabular-nums block">
                96.8%
              </span>
            </div>
          </div>

          <div className="mt-4 bg-white border border-[#DDE3EA] rounded-xl p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-bold text-[#0F1B2A]">Recent Submissions</h2>
              <button
                type="button"
                onClick={() => onViewSubmissions?.()}
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#1F4FE0] hover:underline cursor-pointer"
              >
                <span>View All in My Submissions</span>
                <ArrowRight className="w-3.5 h-3.5" strokeWidth={1.75} />
              </button>
            </div>

            <div className="divide-y divide-[#E3E8EE]">
              {recentSubmissions.map((ticket) => {
                const badge = STAGE_BADGES[ticket.stage];
                return (
                  <div
                    key={ticket.id}
                    className="py-2.5 first:pt-1 last:pb-0 flex items-center gap-3"
                  >
                    <CivicMediaImage
                      src={ticket.imageUrl}
                      alt={ticket.category}
                      className="w-10 h-10 rounded-lg object-cover border border-[#DDE3EA] bg-[#F5F7FA] shrink-0"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-[11px] font-bold text-[#0F1B2A] tabular-nums">
                          {ticket.id}
                        </span>
                        <span
                          className={`rounded border px-1.5 py-0.5 text-[10px] font-semibold shrink-0 ${badge.cls}`}
                        >
                          {badge.label}
                        </span>
                      </div>
                      <p data-no-translate="true" className="text-xs font-medium text-[#44546A] truncate mt-0.5">
                        {ticket.title}
                      </p>
                    </div>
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
