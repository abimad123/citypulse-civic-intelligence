import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight, MessageSquareText } from 'lucide-react';
import { apiContactInquiry, type ContactInquiry } from '../services/api';
import { PublicPageLayout, PublicSection } from './PublicPageLayout';

const topics = [
  ['portal-account', 'Portal & Account Support'],
  ['sla-escalation', 'SLA Escalation / Unresolved Ticket Review'],
  ['privacy-request', 'DPDP Act 2023 Data & Privacy Request'],
  ['municipal-onboarding', 'Municipal Ward / Department Onboarding'],
] as const;

export const Contact: React.FC = () => {
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState('');
  const [form, setForm] = useState<ContactInquiry>({ name: '', email: '', topic: 'portal-account', ticketId: '', message: '' });
  const update = (field: keyof ContactInquiry, value: string) => setForm((current) => ({ ...current, [field]: value }));
  const submit = async (event: React.FormEvent) => {
    event.preventDefault(); setBusy(true); setError('');
    try { await apiContactInquiry(form); setSent(true); }
    catch (err) { setError(err instanceof Error ? err.message : 'Unable to send your message. Please try again.'); }
    finally { setBusy(false); }
  };
  return <PublicPageLayout eyebrow="Contact CityPulse" title="How can we help?" intro="Choose the channel that best matches your request. Our team will use your message to route it to the right support contact.">
    <div role="note" className="public-contact-note"><MessageSquareText className="mt-0.5 h-5 w-5 shrink-0 text-[#1F4FE0]" aria-hidden="true" /><div><h2>Reporting an active civic issue?</h2><p>Submit potholes, streetlights, sanitation, water and other active civic complaints using <Link to="/citizen">Report Issue</Link>. This creates a complaint with an automated SLA tracking ticket (TKT-...) so you can follow its progress.</p></div></div>
    <div className="grid gap-5 lg:grid-cols-2">
      <PublicSection title="Contact channels"><dl className="space-y-4"><div><dt className="font-semibold text-[#0F1B2A]">Portal & Account Support</dt><dd>Use the contact form and select Portal &amp; Account Support.</dd></div><div><dt className="font-semibold text-[#0F1B2A]">SLA Escalation / Unresolved Ticket Review</dt><dd>Include your TKT reference and select SLA Escalation.</dd></div><div><dt className="font-semibold text-[#0F1B2A]">DPDP Act 2023 Data &amp; Privacy Requests</dt><dd>Choose the DPDP topic to request access, correction, consent withdrawal or erasure. See our <Link className="text-[#1F4FE0] underline" to="/privacy-policy">Privacy Policy</Link>.</dd></div><div><dt className="font-semibold text-[#0F1B2A]">Municipal Ward / Department Onboarding</dt><dd>Choose Municipal Onboarding and include your ward or department details.</dd></div></dl></PublicSection>
      <PublicSection title="Send an inquiry">
        {sent ? <div role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 p-5 text-emerald-900"><h3 className="font-bold">Message received</h3><p className="mt-1">Thank you. Your inquiry has been sent to the CityPulse team.</p><button className="mt-3 font-semibold underline" onClick={() => { setSent(false); setForm({ name: '', email: '', topic: 'portal-account', ticketId: '', message: '' }); }}>Send another message</button></div> : <form onSubmit={submit} className="space-y-4">
          <label className="block text-sm font-semibold">Name<input required maxLength={100} value={form.name} onChange={(e) => update('name', e.target.value)} className="mt-1 block w-full rounded-lg border border-[#CBD3DD] px-3 py-2 font-normal" autoComplete="name" /></label>
          <label className="block text-sm font-semibold">Email<input required type="email" maxLength={254} value={form.email} onChange={(e) => update('email', e.target.value)} className="mt-1 block w-full rounded-lg border border-[#CBD3DD] px-3 py-2 font-normal" autoComplete="email" /></label>
          <label className="block text-sm font-semibold">Inquiry topic<select value={form.topic} onChange={(e) => update('topic', e.target.value)} className="mt-1 block w-full rounded-lg border border-[#CBD3DD] bg-white px-3 py-2 font-normal">{topics.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
          <label className="block text-sm font-semibold">Ticket ID <span className="font-normal text-[#718096]">(optional)</span><input maxLength={40} value={form.ticketId} onChange={(e) => update('ticketId', e.target.value)} className="mt-1 block w-full rounded-lg border border-[#CBD3DD] px-3 py-2 font-normal" placeholder="TKT-..." /></label>
          <label className="block text-sm font-semibold">Message<textarea required minLength={10} maxLength={4000} rows={5} value={form.message} onChange={(e) => update('message', e.target.value)} className="mt-1 block w-full rounded-lg border border-[#CBD3DD] px-3 py-2 font-normal" /></label>
          {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
          <button disabled={busy} className="rounded-lg bg-[#1F4FE0] px-5 py-3 font-semibold text-white disabled:opacity-60">{busy ? 'Sending…' : 'Send inquiry'}</button>
        </form>}
      </PublicSection>
    </div>
    <div className="grid gap-5 md:grid-cols-2"><PublicSection title="CityPulse helpdesk"><p>Helpdesk hours: Monday–Friday, 9:00 AM–5:00 PM IST, excluding public holidays. For portal questions, use the inquiry form above.</p><p>DPDP privacy grievances can be sent through the same form using the privacy request topic.</p></PublicSection><PublicSection title="Municipal Control Room — Ludhiana"><p>For municipal civic complaints in Ludhiana, contact the Municipal Corporation Ludhiana helpline at <a className="font-semibold text-[#1F4FE0] underline" href="tel:180018000172">1800 1800 0172 <ArrowUpRight className="inline h-3.5 w-3.5" aria-hidden="true" /></a>. Official office hours listed by MCL are Monday–Friday, 9:00 AM–5:00 PM, excluding public holidays.</p><p><a className="font-semibold text-[#1F4FE0] underline" href="https://mcludhiana.punjab.gov.in/Home/ContactUs?lng=en&amp;mcid=1010" target="_blank" rel="noreferrer">Municipal Corporation Ludhiana official contacts <ArrowUpRight className="inline h-3.5 w-3.5" aria-hidden="true" /></a></p></PublicSection></div>
  </PublicPageLayout>;
};
