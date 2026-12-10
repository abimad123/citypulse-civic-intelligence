import React, { useEffect, useMemo, useState } from 'react';
import { Loader2, Plus, RefreshCw, ShieldCheck, UserCog, Users, Wrench } from 'lucide-react';
import { createMunicipality, createStaffAccount, createWard, fetchStaffDirectory, USE_MOCK_API, type StaffCreateInput, type StaffDirectoryData, type StaffRole } from '../../services/api';
import type { UserRole } from '../../types/auth';

type Props = { role: UserRole };

const roles: { key: StaffRole; name: string }[] = [
  { key: 'AUTHORITY', name: 'Municipal Officer' },
  { key: 'WORKER', name: 'Field Worker' },
  { key: 'ADMIN', name: 'Admin' },
];

const roleName = (role: StaffRole) => roles.find((item) => item.key === role)?.name || role;

export const StaffDirectory: React.FC<Props> = ({ role }) => {
  const [data, setData] = useState<StaffDirectoryData | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [open, setOpen] = useState(false);
  const [err, setErr] = useState('');
  const [msg, setMsg] = useState('');
  const [stateFilter, setStateFilter] = useState('');
  const [addMode, setAddMode] = useState<'municipality' | 'ward' | null>(null);
  const [muni, setMuni] = useState({ code: '', name: '', state: '', district: '', centerLatitude: '', centerLongitude: '', serviceRadiusMetres: '25000' });
  const [ward, setWard] = useState({ code: '', name: '', pincode: '' });
  const [form, setForm] = useState<StaffCreateInput>({ name: '', email: '', password: '', role: 'AUTHORITY' });
  const isAdmin = role === 'admin';
  const states = useMemo(() => [...new Set(data?.options.municipalities.map((item) => item.state) || [])].sort(), [data]);
  const municipalities = useMemo(() => data?.options.municipalities.filter((item) => !stateFilter || item.state === stateFilter) || [], [data, stateFilter]);

  const load = async () => {
    if (USE_MOCK_API) {
      setErr('Staff directory requires a live backend. Set VITE_USE_MOCK_API=false and sign in with an Admin or Authority account.');
      setLoading(false);
      return;
    }
    setLoading(true);
    setErr('');
    try {
      setData(await fetchStaffDirectory());
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Unable to load staff accounts.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const deps = useMemo(() => data?.options.departments.filter((item) => !form.municipalityId || item.municipalityId === form.municipalityId) || [], [data, form.municipalityId]);
  const wards = useMemo(() => data?.options.wards.filter((item) => !form.municipalityId || item.municipalityId === form.municipalityId) || [], [data, form.municipalityId]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!data) return;
    setSaving(true);
    setErr('');
    setMsg('');
    try {
      const input = { ...form };
      if (form.role !== 'WORKER') delete input.departmentId;
      if (form.role === 'AUTHORITY') delete input.wardId;
      if (!input.municipalityId) delete input.municipalityId;
      if (!input.departmentId) delete input.departmentId;
      if (!input.wardId) delete input.wardId;
      if (!input.phone) delete input.phone;
      await createStaffAccount(input);
      setMsg(`${roleName(form.role)} account created. Share its initial password through your approved channel.`);
      setForm({ name: '', email: '', password: '', role: 'AUTHORITY' });
      setOpen(false);
      await load();
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Unable to create the staff account.');
    } finally {
      setSaving(false);
    }
  };

  const addMuni = async () => {
    setSaving(true);
    setErr('');
    try {
      const item = await createMunicipality({ ...muni, centerLatitude: Number(muni.centerLatitude), centerLongitude: Number(muni.centerLongitude), serviceRadiusMetres: Number(muni.serviceRadiusMetres) });
      setStateFilter(item.state);
      setForm({ ...form, municipalityId: item.id, departmentId: '', wardId: '' });
      setAddMode(null);
      await load();
      setMsg('Municipality created. Add its wards and departments through municipal setup.');
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Unable to create municipality.');
    } finally {
      setSaving(false);
    }
  };

  const addWard = async () => {
    if (!form.municipalityId) return;
    setSaving(true);
    setErr('');
    try {
      const item = await createWard({ municipalityId: form.municipalityId, ...ward, ...(ward.pincode ? { pincode: ward.pincode } : {}) });
      setForm({ ...form, wardId: item.id });
      setWard({ code: '', name: '', pincode: '' });
      setAddMode(null);
      await load();
      setMsg('Ward created and selected.');
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Unable to create ward.');
    } finally {
      setSaving(false);
    }
  };

  const badge = (role: StaffRole) => role === 'ADMIN'
    ? 'border-violet-200 bg-violet-50 text-violet-800'
    : role === 'WORKER'
      ? 'border-emerald-200 bg-emerald-50 text-[#147A54]'
      : 'border-blue-200 bg-blue-50 text-[#1F4FE0]';

  return (
    <section className="space-y-5" aria-labelledby="staff-title">
      <div className="flex flex-wrap items-end justify-between gap-3 border-b border-[#E3E8EE] pb-4">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#5B6B7C]">Access administration</p>
          <h2 id="staff-title" className="mt-1 text-xl font-bold tracking-tight text-[#0F1B2A]">Staff &amp; Roles</h2>
          <p className="mt-1 text-sm text-[#5B6B7C]">Provision municipal accounts with explicit ward and department assignments.</p>
        </div>
        <div className="flex gap-2">
          <button type="button" onClick={() => void load()} disabled={loading || USE_MOCK_API} className="inline-flex h-10 items-center gap-2 rounded-lg border border-[#DDE3EA] bg-white px-3 text-sm font-semibold text-[#44546A] hover:bg-[#F5F7FA] disabled:opacity-50">
            <RefreshCw className="h-4 w-4" /> Refresh
          </button>
          <button type="button" onClick={() => { setOpen((v) => !v); setErr(''); setMsg(''); }} disabled={!data} className="inline-flex h-10 items-center gap-2 rounded-lg bg-[#1F4FE0] px-4 text-sm font-semibold text-white hover:bg-[#1940B8] disabled:opacity-50">
            <Plus className="h-4 w-4" /> Provision Staff Account
          </button>
        </div>
      </div>

      {msg && <p role="status" className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-[#147A54]">{msg}</p>}
      {err && <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{err}</p>}

      {open && data && <form onSubmit={submit} className="rounded-xl border border-[#DDE3EA] bg-white p-4 sm:p-5">
        <div className="mb-4 flex items-center gap-2"><UserCog className="h-4 w-4 text-[#1F4FE0]" /><h3 className="text-sm font-bold text-[#0F1B2A]">New staff account</h3></div>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <label className="space-y-1 text-xs font-semibold text-[#44546A]">Full name<input required minLength={2} maxLength={100} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className="h-10 w-full rounded-lg border border-[#DDE3EA] bg-[#F5F7FA] px-3 text-sm font-normal text-[#0F1B2A] outline-none focus:border-[#1F4FE0]" /></label>
          <label className="space-y-1 text-xs font-semibold text-[#44546A]">Work email<input required type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className="h-10 w-full rounded-lg border border-[#DDE3EA] bg-[#F5F7FA] px-3 text-sm font-normal text-[#0F1B2A] outline-none focus:border-[#1F4FE0]" /></label>
          <label className="space-y-1 text-xs font-semibold text-[#44546A]">Initial password<input required type="password" autoComplete="new-password" minLength={8} maxLength={128} value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} className="h-10 w-full rounded-lg border border-[#DDE3EA] bg-[#F5F7FA] px-3 text-sm font-normal text-[#0F1B2A] outline-none focus:border-[#1F4FE0]" /><span className="block text-[10px] font-normal text-[#7A8999]">Must contain a letter and a number.</span></label>
          <label className="space-y-1 text-xs font-semibold text-[#44546A]">Account role<select value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value as StaffRole })} className="h-10 w-full rounded-lg border border-[#DDE3EA] bg-[#F5F7FA] px-3 text-sm font-normal text-[#0F1B2A] outline-none focus:border-[#1F4FE0]">{roles.filter((item) => item.key !== 'ADMIN' || isAdmin).map((item) => <option key={item.key} value={item.key}>{item.name}</option>)}</select></label>
          <label className="space-y-1 text-xs font-semibold text-[#44546A]">State / UT<select required={form.role !== 'ADMIN'} value={stateFilter} onChange={(e) => { setStateFilter(e.target.value); setForm({ ...form, municipalityId: '', departmentId: '', wardId: '' }); }} disabled={form.role === 'ADMIN'} className="h-10 w-full rounded-lg border border-[#DDE3EA] bg-[#F5F7FA] px-3 text-sm text-[#0F1B2A]"><option value="">Select State / UT</option>{states.map((item) => <option key={item} value={item}>{item}</option>)}</select></label>
          <label className="space-y-1 text-xs font-semibold text-[#44546A]">Municipality<select required={form.role !== 'ADMIN'} value={form.municipalityId || ''} onChange={(e) => setForm({ ...form, municipalityId: e.target.value, departmentId: '', wardId: '' })} disabled={form.role === 'ADMIN'} className="h-10 w-full rounded-lg border border-[#DDE3EA] bg-[#F5F7FA] px-3 text-sm font-normal text-[#0F1B2A] outline-none focus:border-[#1F4FE0]"><option value="">{form.role === 'ADMIN' ? 'Global Admin' : 'Select municipality'}</option>{municipalities.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
          {form.role === 'WORKER' && <label className="space-y-1 text-xs font-semibold text-[#44546A]">Department<select required value={form.departmentId || ''} onChange={(e) => setForm({ ...form, departmentId: e.target.value })} className="h-10 w-full rounded-lg border border-[#DDE3EA] bg-[#F5F7FA] px-3 text-sm font-normal text-[#0F1B2A] outline-none focus:border-[#1F4FE0]"><option value="">Select department</option>{deps.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>}
          {form.role !== 'ADMIN' && <label className="space-y-1 text-xs font-semibold text-[#44546A]">Ward<select required={form.role === 'WORKER'} value={form.wardId || ''} onChange={(e) => setForm({ ...form, wardId: e.target.value })} disabled={!form.municipalityId} className="h-10 w-full rounded-lg border border-[#DDE3EA] bg-[#F5F7FA] px-3 text-sm font-normal text-[#0F1B2A] outline-none focus:border-[#1F4FE0] disabled:opacity-60"><option value="">{form.role === 'AUTHORITY' ? 'All wards' : 'Select ward'}</option>{wards.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>}
        </div>
        {isAdmin && <div className="mt-3 flex flex-wrap gap-2"><button type="button" onClick={() => setAddMode('municipality')} className="text-xs font-semibold text-[#1F4FE0] hover:underline">+ Add New Municipality / State</button>{form.municipalityId && <button type="button" onClick={() => setAddMode('ward')} className="text-xs font-semibold text-[#1F4FE0] hover:underline">+ Add New Ward</button>}</div>}
        {addMode === 'municipality' && <div className="mt-4 rounded-lg border border-[#DDE3EA] bg-[#F5F7FA] p-4"><h4 className="mb-3 text-sm font-bold text-[#0F1B2A]">Add municipality</h4><div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">{(['code', 'name', 'state', 'district', 'centerLatitude', 'centerLongitude', 'serviceRadiusMetres'] as const).map((key) => <label key={key} className="text-xs font-semibold text-[#44546A]">{key}<input required={key !== 'district'} value={muni[key]} onChange={(e) => setMuni({ ...muni, [key]: e.target.value })} className="mt-1 h-9 w-full rounded border border-[#DDE3EA] bg-white px-2 text-sm font-normal" /></label>)}</div><div className="mt-3 flex justify-end gap-2"><button type="button" onClick={() => setAddMode(null)} className="rounded border border-[#DDE3EA] bg-white px-3 py-2 text-xs">Cancel</button><button type="button" onClick={() => void addMuni()} disabled={saving || !muni.code || !muni.name || !muni.state || !muni.centerLatitude || !muni.centerLongitude} className="rounded bg-[#1F4FE0] px-3 py-2 text-xs font-semibold text-white disabled:opacity-50">Create municipality</button></div></div>}
        {addMode === 'ward' && <div className="mt-4 rounded-lg border border-[#DDE3EA] bg-[#F5F7FA] p-4"><h4 className="mb-3 text-sm font-bold text-[#0F1B2A]">Add ward</h4><div className="grid gap-2 sm:grid-cols-3">{(['code', 'name', 'pincode'] as const).map((key) => <label key={key} className="text-xs font-semibold text-[#44546A]">{key}<input required={key !== 'pincode'} value={ward[key]} onChange={(e) => setWard({ ...ward, [key]: e.target.value })} className="mt-1 h-9 w-full rounded border border-[#DDE3EA] bg-white px-2 text-sm font-normal" /></label>)}</div><div className="mt-3 flex justify-end gap-2"><button type="button" onClick={() => setAddMode(null)} className="rounded border border-[#DDE3EA] bg-white px-3 py-2 text-xs">Cancel</button><button type="button" onClick={() => void addWard()} disabled={saving || !ward.code || !ward.name} className="rounded bg-[#1F4FE0] px-3 py-2 text-xs font-semibold text-white disabled:opacity-50">Create ward</button></div></div>}
        <div className="mt-4 flex justify-end gap-2">
          <button type="button" onClick={() => setOpen(false)} disabled={saving} className="h-10 rounded-lg border border-[#DDE3EA] bg-white px-4 text-sm font-semibold text-[#44546A] hover:bg-[#F5F7FA]">Cancel</button>
          <button type="submit" disabled={saving} className="inline-flex h-10 items-center gap-2 rounded-lg bg-[#1F4FE0] px-4 text-sm font-semibold text-white hover:bg-[#1940B8] disabled:opacity-60">{saving && <Loader2 className="h-4 w-4 animate-spin" />}Create account</button>
        </div>
      </form>}

      {loading ? <div className="flex items-center gap-2 rounded-xl border border-[#DDE3EA] bg-white p-6 text-sm text-[#5B6B7C]"><Loader2 className="h-4 w-4 animate-spin text-[#1F4FE0]" />Loading staff directory</div> : data && (
        <div className="overflow-hidden rounded-xl border border-[#DDE3EA] bg-white">
          <div className="grid grid-cols-[1fr_auto] gap-3 border-b border-[#E3E8EE] bg-[#F5F7FA] px-4 py-3 text-[11px] font-bold uppercase tracking-wide text-[#5B6B7C] sm:grid-cols-[1fr_1.2fr_1fr_1fr]">
            <span>Staff member</span><span className="hidden sm:block">Role</span><span className="hidden sm:block">Department</span><span className="hidden sm:block">Assigned ward</span>
          </div>
          {data.items.length ? data.items.map((row) => <div key={row.id} className="grid grid-cols-[1fr_auto] items-center gap-3 border-b border-[#E3E8EE] px-4 py-3 last:border-b-0 sm:grid-cols-[1fr_1.2fr_1fr_1fr]">
            <div className="min-w-0"><p className="truncate text-sm font-semibold text-[#0F1B2A]">{row.name}</p><p className="truncate text-xs text-[#5B6B7C]">{row.email}</p><p className="font-mono text-[10px] text-[#7A8999]">{row.badgeId}</p></div>
            <span className={`inline-flex w-fit items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold ${badge(row.role)}`}>{row.role === 'WORKER' ? <Wrench className="h-3 w-3" /> : row.role === 'ADMIN' ? <ShieldCheck className="h-3 w-3" /> : <Users className="h-3 w-3" />}{roleName(row.role)}</span>
            <span className="hidden text-xs text-[#44546A] sm:block">{row.department || 'All departments'}</span>
            <span className="hidden text-xs text-[#44546A] sm:block">{row.ward || 'All wards'}</span>
          </div>) : <p className="px-4 py-8 text-center text-sm text-[#5B6B7C]">No staff accounts are in your assigned municipality yet.</p>}
        </div>
      )}
    </section>
  );
};
