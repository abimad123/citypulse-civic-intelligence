import React, { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { ArrowUpRight } from 'lucide-react';
import { motion } from 'framer-motion';
import { CityPulseLogo } from '../components/common/CityPulseLogo';
import { BhashiniLanguageMenu } from '../components/common/BhashiniLanguageMenu';
import { useAuth } from '../context/AuthContext';
import './homeLanding.css';

type Portal = 'authority' | 'map' | 'citizen' | 'worker';

type ChromeProps = {
  onSignIn?: () => void;
  onReport?: () => void;
  onPortal?: (portal: Portal) => void;
  userName?: string;
  userRole?: string;
  onSignOut?: () => void;
  videoRef?: React.RefObject<HTMLVideoElement | null>;
};

const focus = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1F4FE0]';

export const PublicHeader: React.FC<ChromeProps> = ({ onSignIn, onReport, userName, userRole, onSignOut }) => {
  const { pathname, hash } = useLocation();
  const navigate = useNavigate();
  const { user, logout } = useAuth();
  const [hover, setHover] = useState<string | null>(null);
  const active = (path: string) => pathname === path;
  const jump = (id: string) => pathname === '/' ? document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' }) : undefined;
  const role = user?.role || userRole || '';
  const roleKey = role.toLowerCase();
  const dashPath = roleKey === 'authority' || roleKey === 'officer' || roleKey === 'admin' ? '/authority' : roleKey === 'worker' || roleKey === 'crew' ? '/worker' : '/citizen';
  const isAuthority = roleKey === 'authority' || roleKey === 'officer' || roleKey === 'admin';
  const isWorker = roleKey === 'worker' || roleKey === 'crew';
  const signedIn = Boolean(user || userName);
  const name = user?.name || userName;
  const activeKey = pathname === '/about' ? 'about' : pathname === '/contact' ? 'contact' : pathname === dashPath || pathname.startsWith(`${dashPath}/`) ? 'dashboard' : hash === '#workspaces' ? 'workspaces' : hash === '#pipeline' ? 'pipeline' : null;
  const goCta = () => {
    if (!signedIn) {
      if (onReport) onReport();
      else navigate('/citizen');
      return;
    }
    navigate(isAuthority ? '/authority' : isWorker ? '/worker' : '/citizen/submission');
  };
  const navCls = (key: string) => `relative rounded-md px-3.5 py-1.5 text-xs font-semibold transition-colors ${focus} ${hover === key || (!hover && activeKey === key) ? 'text-white' : 'text-[#44546A]'}`;
  const navBg = (key: string) => hover === key || (!hover && activeKey === key) ? <motion.span layoutId="public-nav-pill" transition={{ type: 'spring', stiffness: 460, damping: 34 }} className="absolute inset-0 rounded-md bg-[#1F4FE0] shadow-sm shadow-[#1F4FE0]/25" /> : null;
  return (
    <header data-ui-translate="true" className="sticky top-0 z-50 border-b border-[#DDE3EA] bg-white/95 backdrop-blur-md">
      <div className="mx-auto flex min-h-16 max-w-7xl items-center justify-between gap-3 px-3 sm:gap-4 sm:px-6">
        <Link to="/" data-no-translate="true" aria-label="CityPulse home" className="flex shrink-0 items-center gap-2 text-left sm:gap-3">
          <CityPulseLogo size={36} />
          <span className="text-xl font-semibold tracking-tight text-[#0F1B2A] sm:text-2xl">CityPulse</span>
        </Link>
        <nav className="public-main-nav items-center rounded-lg border border-[#E3E8EE] bg-[#F5F7FA] p-1" aria-label="Main navigation" onMouseLeave={() => setHover(null)}>
          <Link to="/#workspaces" onMouseEnter={() => setHover('workspaces')} onClick={() => jump('workspaces')} aria-current={activeKey === 'workspaces' ? 'location' : undefined} className={navCls('workspaces')}>{navBg('workspaces')}<span className="relative z-10">Workspaces</span></Link>
          <Link to="/#pipeline" onMouseEnter={() => setHover('pipeline')} onClick={() => jump('pipeline')} aria-current={activeKey === 'pipeline' ? 'location' : undefined} className={navCls('pipeline')}>{navBg('pipeline')}<span className="relative z-10">Pipeline</span></Link>
          <Link to="/about" onMouseEnter={() => setHover('about')} aria-current={active('/about') ? 'page' : undefined} className={navCls('about')}>{navBg('about')}<span className="relative z-10">About</span></Link>
          <Link to="/contact" onMouseEnter={() => setHover('contact')} aria-current={active('/contact') ? 'page' : undefined} className={navCls('contact')}>{navBg('contact')}<span className="relative z-10">Contact</span></Link>
          {signedIn ? <Link to={dashPath} onMouseEnter={() => setHover('dashboard')} aria-current={activeKey === 'dashboard' ? 'page' : undefined} className={navCls('dashboard')}>{navBg('dashboard')}<span className="relative z-10">Dashboard</span></Link> : <button type="button" onMouseEnter={() => setHover('signin')} onClick={onSignIn ?? (() => navigate('/citizen'))} className={navCls('signin')}>{navBg('signin')}<span className="relative z-10">Sign in</span></button>}
        </nav>
        <div className="flex shrink-0 items-center gap-2">
          <BhashiniLanguageMenu />
          {signedIn && <button type="button" onClick={onSignOut ?? logout} className="rounded-lg border border-[#DDE3EA] bg-white px-3 py-2 text-xs font-semibold text-[#44546A] hover:bg-[#F5F7FA]">Sign out</button>}
          <button type="button" onClick={goCta} className={`inline-flex items-center gap-1.5 rounded-lg bg-[#1F4FE0] px-3 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#1940B8] ${focus}`}><span className="hidden sm:inline">{signedIn && isAuthority ? 'Open command center' : signedIn && isWorker ? 'Open field queue' : 'Report an issue'}</span><span className="sm:hidden">{signedIn && isAuthority ? 'Command' : signedIn && isWorker ? 'Field queue' : 'Report'}</span><ArrowUpRight aria-hidden="true" className="h-3.5 w-3.5" /></button>
        </div>
      </div>
      {signedIn && <p className="sr-only" data-user-content="true">Signed in as {name}, {role}</p>}
    </header>
  );
};

export const PublicFooter: React.FC<ChromeProps> = ({ onReport, onPortal, videoRef }) => {
  const navigate = useNavigate();
  const go = (portal: Portal) => onPortal ? onPortal(portal) : navigate(portal === 'map' ? '/authority/map' : `/${portal}`);
  return (
    <footer data-ui-translate="true" className="city-footer">
      <video ref={videoRef} autoPlay loop muted playsInline preload="metadata" aria-hidden="true" tabIndex={-1} className="city-footer-video"><source src="https://assets.appitstudio.com/cooldock/d3ec9e209bedbef0/images/cooldock/hero/scene-optimized.mp4" type="video/mp4" /></video>
      <div className="city-footer-fade" aria-hidden="true" />
      <div className="city-footer-content">
        <div className="footer-grid">
          <div className="footer-brand">
            <Link to="/" data-no-translate="true" className="footer-brand-mark" aria-label="CityPulse AI home"><CityPulseLogo size={46} /><span>CityPulse AI</span></Link>
            <p className="footer-brand-title">Your city’s live civic command.</p>
            <p className="footer-brand-copy">CityPulse brings street-level reporting, AI triage, ward heatmaps, and field crew verification into one unified civic workflow across India.</p>
            <button type="button" onClick={onReport ?? (() => navigate('/citizen'))} className={`footer-primary ${focus}`}><ArrowUpRight aria-hidden="true" />Report an Issue</button>
          </div>
          <nav className="footer-column footer-menu" aria-label="Menu"><h3>Menu</h3><Link to="/">Home</Link><Link to="/#issues">Issue Categories</Link><Link to="/#journey-title">How It Works</Link><Link to="/#pipeline">AI Pipeline</Link><Link to="/#workspaces">Live Demo</Link><Link to="/about">About Us</Link><Link to="/contact">Contact Us</Link><Link to="/privacy-policy">Privacy Policy</Link></nav>
          <nav className="footer-column footer-navigation" aria-label="Navigation"><h3>Navigation</h3><button type="button" onClick={() => go('citizen')}>Citizen Portal</button><button type="button" onClick={() => go('authority')}>Authority Command</button><button type="button" onClick={() => go('map')}>GIS Hotspot Map</button><button type="button" onClick={() => go('worker')}>Field Crew App</button><Link to="/privacy-policy">DPDP Act 2023 Privacy Policy</Link></nav>
          <nav className="footer-column footer-regions" aria-label="Active municipal regions"><h3>Active Regions</h3>{['Ludhiana|MCL', 'Kollam|KMC', 'Delhi NCR|MCD', 'Bengaluru|BBMP', 'Mumbai|BMC', 'Pan-India|28 States & 8 UTs'].map((item) => { const [city, org] = item.split('|'); return <button key={city} type="button" onClick={() => go('map')}>{city} <span>• {org}</span></button>; })}</nav>
        </div>
      </div>
      <div className="footer-display" aria-hidden="true">CityPulse</div>
    </footer>
  );
};

export const PublicPageLayout: React.FC<React.PropsWithChildren<{ eyebrow: string; title: string; intro: string }>> = ({ eyebrow, title, intro, children }) => {
  const words = title.split(' ');
  const end = words.pop();
  return (
    <div className="cp-root citypulse-home public-page min-h-screen text-[#0F1B2A] antialiased selection:bg-[#1F4FE0] selection:text-white">
      <a className="a11y-skip" href="#main-content">Skip to Main Content</a>
      <style>{`@import url('https://fonts.googleapis.com/css2?family=Hanken+Grotesk:wght@400;500;600;700;800&family=JetBrains+Mono:wght@400;500;600&display=swap'); .cp-root { font-family: 'Hanken Grotesk', ui-sans-serif, system-ui, sans-serif; }`}</style>
      <PublicHeader />
      <main id="main-content" tabIndex={-1}>
        <section className="public-page-hero" aria-labelledby="public-title">
          <div className="public-page-hero-inner">
            <p className="public-page-kicker"><span aria-hidden="true" />{eyebrow}</p>
            <h1 id="public-title">{words.join(' ')}{words.length > 0 ? ' ' : ''}<em>{end}</em></h1>
            <p className="public-page-intro">{intro}</p>
          </div>
        </section>
        <div className="public-content">{children}</div>
      </main>
      <PublicFooter />
    </div>
  );
};

export const PublicSection: React.FC<React.PropsWithChildren<{ title: string }>> = ({ title, children }) => (
  <section className="public-section"><h2>{title}</h2><div className="public-section-body">{children}</div></section>
);
