import React from 'react';
import { Link } from 'react-router-dom';

export const PublicPageLayout: React.FC<React.PropsWithChildren<{ eyebrow: string; title: string; intro: string }>> = ({ eyebrow, title, intro, children }) => (
  <div className="min-h-screen bg-[#F5F7FA] text-[#0F1B2A]">
    <header className="border-b border-[#DDE3EA] bg-white">
      <div className="mx-auto flex max-w-6xl items-center justify-between px-5 py-4">
        <Link to="/" className="text-lg font-bold tracking-tight text-[#0F1B2A]">CityPulse</Link>
        <nav aria-label="Main navigation" className="flex gap-4 text-sm font-semibold text-[#44546A]">
          <Link to="/about" className="hover:text-[#1F4FE0]">About</Link><Link to="/contact" className="hover:text-[#1F4FE0]">Contact</Link>
          <Link to="/privacy-policy" className="hover:text-[#1F4FE0]">Privacy</Link>
        </nav>
      </div>
    </header>
    <main id="main-content" className="mx-auto max-w-5xl px-5 py-12 sm:py-16">
      <p className="text-xs font-bold uppercase tracking-[0.18em] text-[#1F4FE0]">{eyebrow}</p>
      <h1 className="mt-3 text-4xl font-bold tracking-tight sm:text-5xl">{title}</h1>
      <p className="mt-5 max-w-3xl text-lg leading-relaxed text-[#526276]">{intro}</p>
      <div className="mt-10 space-y-6">{children}</div>
    </main>
    <footer className="border-t border-[#DDE3EA] bg-white">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-5 py-6 text-sm text-[#526276]">
        <span>CityPulse Civic Intelligence</span><div className="flex gap-4"><Link to="/privacy-policy">Privacy Policy</Link><Link to="/contact">Contact Us</Link><Link to="/about">About Us</Link></div>
      </div>
    </footer>
  </div>
);

export const PublicSection: React.FC<React.PropsWithChildren<{ title: string }>> = ({ title, children }) => (
  <section className="rounded-2xl border border-[#DDE3EA] bg-white p-6 shadow-sm sm:p-8"><h2 className="text-xl font-bold">{title}</h2><div className="mt-3 space-y-3 leading-relaxed text-[#526276]">{children}</div></section>
);
