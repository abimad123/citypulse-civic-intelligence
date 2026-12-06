import React from 'react';
import { Link } from 'react-router-dom';
import { PublicPageLayout, PublicSection } from './PublicPageLayout';

const workflow = ['Citizen Report', 'AI + HITL Officer Triage', 'Field Crew Dispatch & Photo Verification', 'Closed-Loop Resolution'];
export const About: React.FC = () => <PublicPageLayout eyebrow="About CityPulse" title="Civic intelligence built for accountability" intro="CityPulse connects residents, municipal officers and field crews in one transparent workflow, helping civic issues move from a verified report to an accountable resolution.">
  <PublicSection title="How it works"><ol className="grid gap-3 sm:grid-cols-2">{workflow.map((step, i) => <li key={step} className="rounded-xl bg-[#F5F7FA] p-5"><span className="text-xs font-bold uppercase tracking-wider text-[#1F4FE0]">Step {i + 1}</span><h3 className="mt-2 font-bold">{step}</h3></li>)}</ol></PublicSection>
  <PublicSection title="Platform pillars"><div className="grid gap-4 md:grid-cols-3"><article><h3 className="font-bold text-[#0F1B2A]">SLA governance</h3><p>Track service deadlines and make progress visible from intake through closure.</p></article><article><h3 className="font-bold text-[#0F1B2A]">PostGIS ward routing</h3><p>Use spatial data to route reports to relevant municipal wards and departments.</p></article><article><h3 className="font-bold text-[#0F1B2A]">DPDP Act 2023 privacy</h3><p>Collect location only for an explicit action, protect access by role and provide a clear privacy request channel.</p></article></div></PublicSection>
  <div className="flex flex-wrap gap-3"><Link to="/authority/map" className="rounded-lg bg-[#1F4FE0] px-5 py-3 font-semibold text-white">Explore the live map</Link><Link to="/citizen" className="rounded-lg border border-[#CBD3DD] bg-white px-5 py-3 font-semibold text-[#0F1B2A]">Report an issue</Link></div>
</PublicPageLayout>;
