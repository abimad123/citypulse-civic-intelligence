import React, { useState, useEffect, useRef } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { motion, AnimatePresence, MotionConfig } from 'framer-motion';
import type { CivicComplaint } from '../types/civic';
import { useAuth } from '../context/AuthContext';
import { AuthModal } from '../components/auth/AuthModal';
import { CityPulseLogo } from '../components/common/CityPulseLogo';
import { BhashiniLanguageMenu } from '../components/common/BhashiniLanguageMenu';
import { ArrowUpRight, Construction, Droplets, Lightbulb, Trash2, Waves } from 'lucide-react';
import { IndiaCivicNetwork3D } from '../components/landing/IndiaCivicNetwork3D';
import { WorkflowRoleDioramas3D } from '../components/landing/WorkflowRoleDioramas3D';
import './homeLanding.css';

export type PortalKey = 'authority' | 'map' | 'citizen' | 'worker';

export interface HomeLandingProps {
  complaints: CivicComplaint[];
  onNavigate?: (portal: PortalKey) => void;
  onSelectPortal?: (portal: PortalKey) => void;
}

/* ---------- small inline icons (no emoji, no ssssextra dependency0\) this is home ---------- */
const stroke = {
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.6,
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const,
};

const IconCitizen = () => (
  <svg viewBox="0 0 24 24" width="22" height="22" {...stroke}>
    <path d="M4 8a2 2 0 0 1 2-2h2l1.5-2h5L16 6h2a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V8Z" />
    <circle cx="12" cy="12.5" r="3.5" />
  </svg>
);
const IconAuthority = () => (
  <svg viewBox="0 0 24 24" width="22" height="22" {...stroke}>
    <path d="M3 9.5 12 4l9 5.5" />
    <path d="M5 10v8M9.5 10v8M14.5 10v8M19 10v8M3 20h18" />
  </svg>
);
const IconWorker = () => (
  <svg viewBox="0 0 24 24" width="22" height="22" {...stroke}>
    <path d="M14.5 6.5a4 4 0 0 0-5 5L4 17l3 3 5.5-5.5a4 4 0 0 0 5-5L15.5 12 12 8.5l2.5-2Z" />
  </svg>
);
const IconMap = () => (
  <svg viewBox="0 0 24 24" width="22" height="22" {...stroke}>
    <path d="m9 5-5 2v12l5-2 6 2 5-2V5l-5 2-6-2Z" />
    <path d="M9 5v12M15 7v12" />
  </svg>
);
const Chevron = () => (
  <svg viewBox="0 0 20 20" width="16" height="16" {...stroke} strokeWidth={1.8}>
    <path d="m8 5 5 5-5 5" />
  </svg>
);

const FONT_CSS = `
.cp-root { font-family: 'Hanken Grotesk', ui-sans-serif, system-ui, sans-serif; }
.cp-mono { font-family: 'JetBrains Mono', ui-monospace, monospace; }
`;

export const HomeLanding: React.FC<HomeLandingProps> = ({
  onNavigate,
  onSelectPortal,
}) => {
  const navigate = useNavigate();
  const { user, logout, canAccessPortal } = useAuth();
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [pendingPortal, setPendingPortal] = useState<PortalKey | null>(null);
  const vid = useRef<HTMLVideoElement | null>(null);

  const navigateTo = (portal: PortalKey) => {
    // If user is not authenticated or not authorized, prompt sign-in
    if (!user || !canAccessPortal(portal)) {
      setPendingPortal(portal);
      setAuthModalOpen(true);
      return;
    }
    if (onNavigate) onNavigate(portal);
    else if (onSelectPortal) onSelectPortal(portal);
    else navigate(portal === 'map' ? '/authority/map' : `/${portal}`);
  };

  const navigateToPath = (path: string, portal: PortalKey) => {
    if (!user || !canAccessPortal(portal)) {
      setPendingPortal(portal);
      setAuthModalOpen(true);
      return;
    }
    navigate(path);
  };

  const handleAuthSuccess = () => {
    if (pendingPortal) {
      const target = pendingPortal;
      setPendingPortal(null);
      if (onNavigate) onNavigate(target);
      else if (onSelectPortal) onSelectPortal(target);
    }
  };

  const [activeStage, setActiveStage] = useState<number>(0);
  const [isScrolled, setIsScrolled] = useState<boolean>(false);
  const [hoveredNav, setHoveredNav] = useState<string | null>(null);
  const [mobileOpen, setMobileOpen] = useState<boolean>(false);

  useEffect(() => {
    const handleScroll = () => {
      setIsScrolled(window.scrollY > 10);
    };
    window.addEventListener('scroll', handleScroll, { passive: true });
    handleScroll();
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  useEffect(() => {
    const el = vid.current;
    if (!el) return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const sync = () => {
      if (mq.matches) el.pause();
      else void el.play().catch(() => { });
    };
    sync();
    mq.addEventListener('change', sync);
    return () => mq.removeEventListener('change', sync);
  }, []);

  const portals: {
    key: PortalKey;
    title: string;
    audience: string;
    description: string;
    points: string[];
    action: string;
    icon: React.ReactNode;
  }[] = [
      {
        key: 'citizen',
        title: 'Citizen portal',
        audience: 'Residents',
        description:
          'Report an issue with a photo and a voice note or a few words. Track it from submission to repair.',
        points: [
          'Share an issue in a language that feels natural',
          'Add a photo, a voice note, and a location',
          'Follow each step as the report moves forward',
        ],
        action: 'Report an issue',
        icon: <IconCitizen />,
      },
      {
        key: 'authority',
        title: 'Command center',
        audience: 'Commissioners and department heads',
        description:
          'Review what the AI triaged, confirm or override it, and watch for tickets about to breach their deadline.',
        points: [
          'Review issue details and suggested category',
          'Confirm or correct the priority and department',
          'Keep human decisions visible in the audit trail',
        ],
        action: 'Open command center',
        icon: <IconAuthority />,
      },
      {
        key: 'worker',
        title: 'Field app',
        audience: 'Repair crews',
        description:
          'A mobile work queue ordered by deadline, with routing and photo proof when the job is done.',
        points: [
          'See assigned work and its reported location',
          'Record progress from the field',
          'Add completion photos for review',
        ],
        action: 'Open field app',
        icon: <IconWorker />,
      },
      {
        key: 'map',
        title: 'Hotspot map',
        audience: 'Planners and analysts',
        description:
          'See where problems cluster across wards and where the next ones are likely to appear.',
        points: [
          'Explore issue patterns across wards',
          'Compare categories and priority levels',
          'Support city planning with a spatial view',
        ],
        action: 'Open hotspot map',
        icon: <IconMap />,
      },
    ];

  const stages = [
    {
      title: 'Citizen capture',
      model: 'HTML5 Geolocation, EXIF extractor',
      summary:
        'A resident can describe an issue, attach visual evidence, record a voice note, and provide a location.',
      technical:
        'The report brings its description, evidence, and location together as the starting point for municipal review.',
    },
    {
      title: 'Defect detection',
      model: 'Image-based issue review',
      summary:
        'Oriented bounding boxes mark the defect type, its size and how severe it looks.',
      technical:
        'Issue categories provide a consistent starting point for sorting common street and public-service reports.',
    },
    {
      title: 'Language understanding',
      model: 'Language-aware report triage',
      summary:
        'Reads code-mixed Hindi, Punjabi, Bengali, Marathi, Tamil and English to find the location and how urgent the report is.',
      technical:
        'Reports can be written in English or local languages, with context reviewed by an authorized officer.',
    },
    {
      title: 'Priority scoring',
      model: 'Priority and department review',
      summary:
        'Assigns a priority from P1 critical to P4 low, and a department.',
      technical:
        'A clear priority and department help local teams decide what needs attention and who should respond.',
    },
    {
      title: 'Officer review',
      model: 'Human-in-the-loop verification',
      summary:
        'A municipal officer reviews the triage and either confirms it or overrides it.',
      technical:
        'Officers can confirm or override the suggested classification. The decision and its reason are recorded for review.',
    },
    {
      title: 'Crew dispatch',
      model: 'Ward and department assignment',
      summary:
        'The work order goes to the nearest ward crew, ordered by priority.',
      technical:
        'Verified reports can be assigned to a field crew, keeping ownership visible from desk to street.',
    },
    {
      title: 'Repair proof',
      model: 'Field completion evidence',
      summary:
        'The crew uploads a photo after the repair and the system compares it with the original.',
      technical:
        'Crews can add after-work photos, and residents can review the reported outcome as the ticket progresses.',
    },
    {
      title: 'Seven-day forecast',
      model: 'Spatial issue patterns',
      summary:
        'Highlights sectors likely to see repeat failures so crews can act before complaints arrive.',
      technical:
        'A ward-level map gives city teams a spatial view of the reports they receive and where issues collect.',
    },
  ];

  const stage = stages[activeStage];

  const stats = [
    { label: 'Civic issue types', value: '05', note: 'One clear place to report' },
    { label: 'Ticket stages', value: '08', note: 'From report to resolution' },
    { label: 'Connected roles', value: '03', note: 'Residents, officers, crews' },
    { label: 'Built for', value: 'IN', note: 'India’s local city context' },
  ];

  const issueCards = [
    { name: 'Pothole', department: 'Roads & Public Works', description: 'Road damage that can turn an ordinary trip into a safety risk.', icon: <Construction /> },
    { name: 'Garbage Accumulation', department: 'Sanitation & Solid Waste', description: 'Uncollected waste affecting a footpath, street, or shared space.', icon: <Trash2 /> },
    { name: 'Damaged Streetlight', department: 'Electrical & Street Lighting', description: 'Dark stretches and broken lights that need a local response.', icon: <Lightbulb /> },
    { name: 'Water Leakage', department: 'Water Supply & Pipelines', description: 'Leaking pipes and water loss that residents should be able to flag.', icon: <Droplets /> },
    { name: 'Drainage Problem', department: 'Drainage & Sewerage', description: 'Blocked drains and overflow that can disrupt a whole neighbourhood.', icon: <Waves /> },
  ];

  type NavItem = {
    key: string;
    label: string;
    onClick: () => void;
  };

  type RoleConfig = {
    navItems: NavItem[];
    rightCtaLabel: string;
    rightCtaAction: () => void;
    heroPrimaryLabel: string;
    heroPrimaryAction: () => void;
    heroSecondaryLabel: string;
    heroSecondaryAction: () => void;
    visiblePortalKeys: PortalKey[];
    footerLinks: { label: string; onClick: () => void }[];
  };

  const roleConfig: RoleConfig = (() => {
    if (!user) {
      return {
        navItems: [
          {
            key: 'workspaces',
            label: 'Workspaces',
            onClick: () => document.getElementById('workspaces')?.scrollIntoView({ behavior: 'smooth' }),
          },
          {
            key: 'pipeline',
            label: 'Pipeline',
            onClick: () => document.getElementById('pipeline')?.scrollIntoView({ behavior: 'smooth' }),
          },
          {
            key: 'signin',
            label: 'Sign in',
            onClick: () => {
              setPendingPortal(null);
              setAuthModalOpen(true);
            },
          },
        ],
        rightCtaLabel: 'Report an issue',
        rightCtaAction: () => {
          setPendingPortal('citizen');
          setAuthModalOpen(true);
        },
        heroPrimaryLabel: 'Report an issue',
        heroPrimaryAction: () => navigateTo('citizen'),
        heroSecondaryLabel: 'Open command center',
        heroSecondaryAction: () => navigateTo('authority'),
        visiblePortalKeys: ['citizen', 'authority', 'worker', 'map'],
        footerLinks: [
          { label: 'Citizen portal', onClick: () => navigateTo('citizen') },
          { label: 'Command center', onClick: () => navigateTo('authority') },
          { label: 'Field app', onClick: () => navigateTo('worker') },
          { label: 'Hotspot map', onClick: () => navigateTo('map') },
        ],
      };
    }

    if (user.role === 'citizen') {
      return {
        navItems: [
          { key: 'report', label: 'Report Issue', onClick: () => navigateTo('citizen') },
          {
            key: 'submissions',
            label: 'My Submissions',
            onClick: () => navigateToPath('/citizen/submission', 'citizen'),
          },
          {
            key: 'profile',
            label: 'My Profile',
            onClick: () => navigateToPath('/citizen/profile', 'citizen'),
          },
          {
            key: 'pipeline',
            label: 'Pipeline',
            onClick: () => document.getElementById('pipeline')?.scrollIntoView({ behavior: 'smooth' }),
          },
        ],
        rightCtaLabel: 'Report issue',
        rightCtaAction: () => navigateTo('citizen'),
        heroPrimaryLabel: 'Report an issue',
        heroPrimaryAction: () => navigateTo('citizen'),
        heroSecondaryLabel: 'My submissions',
        heroSecondaryAction: () => navigateToPath('/citizen/submission', 'citizen'),
        visiblePortalKeys: ['citizen'],
        footerLinks: [
          { label: 'Report issue', onClick: () => navigateTo('citizen') },
          { label: 'My submissions', onClick: () => navigateToPath('/citizen/submission', 'citizen') },
          { label: 'My profile', onClick: () => navigateToPath('/citizen/profile', 'citizen') },
        ],
      };
    }

    if (user.role === 'authority') {
      return {
        navItems: [
          { key: 'authority', label: 'Command Center', onClick: () => navigateTo('authority') },
          { key: 'map', label: 'GIS Hotspot Map', onClick: () => navigateTo('map') },
          {
            key: 'pipeline',
            label: 'Pipeline',
            onClick: () => document.getElementById('pipeline')?.scrollIntoView({ behavior: 'smooth' }),
          },
        ],
        rightCtaLabel: 'Open command center',
        rightCtaAction: () => navigateTo('authority'),
        heroPrimaryLabel: 'Open command center',
        heroPrimaryAction: () => navigateTo('authority'),
        heroSecondaryLabel: 'Open GIS hotspot map',
        heroSecondaryAction: () => navigateTo('map'),
        visiblePortalKeys: ['authority', 'map'],
        footerLinks: [
          { label: 'Command center', onClick: () => navigateTo('authority') },
          { label: 'Hotspot map', onClick: () => navigateTo('map') },
        ],
      };
    }

    // worker
    return {
      navItems: [
        { key: 'worker', label: 'Active Work Queue', onClick: () => navigateTo('worker') },
        {
          key: 'completed',
          label: 'Completed Jobs',
          onClick: () => navigateToPath('/worker/completed', 'worker'),
        },
        {
          key: 'pipeline',
          label: 'Pipeline',
          onClick: () => document.getElementById('pipeline')?.scrollIntoView({ behavior: 'smooth' }),
        },
      ],
      rightCtaLabel: 'Open field queue',
      rightCtaAction: () => navigateTo('worker'),
      heroPrimaryLabel: 'Open field queue',
      heroPrimaryAction: () => navigateTo('worker'),
      heroSecondaryLabel: 'Completed jobs',
      heroSecondaryAction: () => navigateToPath('/worker/completed', 'worker'),
      visiblePortalKeys: ['worker'],
      footerLinks: [
        { label: 'Active work queue', onClick: () => navigateTo('worker') },
        { label: 'Completed jobs', onClick: () => navigateToPath('/worker/completed', 'worker') },
      ],
    };
  })();

  const visiblePortals = portals.filter((p) => roleConfig.visiblePortalKeys.includes(p.key));

  const focus =
    'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1F4FE0]';

  return (
    <MotionConfig reducedMotion="user">
      <div className="cp-root citypulse-home min-h-screen bg-white text-[#0F1B2A] antialiased selection:bg-[#1F4FE0] selection:text-white">
        <a className="a11y-skip" href="#main-content">Skip to Main Content</a>
        <style>{FONT_CSS}</style>

        {/* Header */}
        <header
          data-ui-translate="true"
          className={`sticky top-0 z-50 transition-all duration-200 backdrop-blur-md ${isScrolled
            ? 'border-b border-[#DDE3EA] bg-white/95 shadow-[0_1px_12px_rgba(15,27,42,0.05)]'
            : 'border-b border-[#E3E8EE] bg-white/85'
            }`}
        >
          <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-2 px-3 sm:gap-4 sm:px-6">
            <button
              data-no-translate="true"
              onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
              aria-label="CityPulse home"
              className={`flex items-center gap-3 text-left transition-opacity hover:opacity-90 ${focus}`}
            >
              <CityPulseLogo size={36} />
              <span className="text-2xl font-semibold tracking-tight text-[#0F1B2A] sm:text-[34px]">
                CityPulse
              </span>
            </button>

            {/* Desktop Centered Segmented Pill Bar with Smooth Sliding Hover */}
            <nav
              className="hidden md:flex items-center rounded-lg border border-[#E3E8EE] bg-[#F5F7FA] p-1"
              aria-label="Portals & navigation"
              onMouseLeave={() => setHoveredNav(null)}
            >
              {roleConfig.navItems.map((item) => {
                const isHovered = hoveredNav === item.key;
                return (
                  <button
                    key={item.key}
                    onMouseEnter={() => setHoveredNav(item.key)}
                    onClick={item.onClick}
                    className={`relative rounded-md px-3.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${focus} ${isHovered ? 'text-white' : 'text-[#44546A]'
                      }`}
                  >
                    {isHovered && (
                      <motion.span
                        layoutId="nav-sliding-pill"
                        transition={{ type: 'spring', stiffness: 460, damping: 34 }}
                        className="absolute inset-0 rounded-md bg-[#1F4FE0] shadow-sm shadow-[#1F4FE0]/25"
                      />
                    )}
                    <span className="relative z-10">{item.label}</span>
                  </button>
                );
              })}
              <Link to="/about" className={`rounded-md px-3.5 py-1.5 text-xs font-semibold text-[#44546A] hover:text-[#1F4FE0] ${focus}`}>About</Link>
              <Link to="/contact" className={`rounded-md px-3.5 py-1.5 text-xs font-semibold text-[#44546A] hover:text-[#1F4FE0] ${focus}`}>Contact</Link>
            </nav>

            {/* Right Status & Primary Action Group */}
            <div className="hidden md:flex items-center gap-3">


              {user ? (
                <div className="flex items-center gap-2 pl-1">
                  <span data-user-content="true" className="text-xs font-semibold text-[#0F1B2A]">{user.name}</span>
                  <span className="cp-mono text-[10px] px-2 py-0.5 rounded-full border border-[#DDE3EA] bg-[#F5F7FA] text-[#44546A] capitalize">
                    {user.role}
                  </span>
                  <button
                    onClick={logout}
                    className={`rounded-lg border border-[#CBD3DD] bg-white px-3 py-1.5 text-xs font-semibold text-[#C23B22] hover:bg-red-50 hover:border-[#C23B22]/40 transition-colors cursor-pointer ${focus}`}
                  >
                    Sign out
                  </button>
                </div>
              ) : (
                <button
                  onClick={() => {
                    setPendingPortal(null);
                    setAuthModalOpen(true);
                  }}
                  className={`rounded-lg border border-[#0F1B2A]/25 bg-white px-3.5 py-1.5 text-xs font-semibold text-[#0F1B2A] hover:border-[#0F1B2A] hover:bg-[#F5F7FA] transition-colors cursor-pointer ${focus}`}
                >
                  Sign in
                </button>
              )}

              <button
                onClick={roleConfig.rightCtaAction}
                className={`group inline-flex items-center gap-1.5 rounded-lg bg-[#1F4FE0] px-3.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[#1840B8] active:bg-[#14338F] cursor-pointer ${focus}`}
              >
                <span>{roleConfig.rightCtaLabel}</span>
                <span className="transition-transform duration-150 group-hover:translate-x-0.5">
                  <Chevron />
                </span>
              </button>
              <BhashiniLanguageMenu />
            </div>

            {/* Mobile Menu Toggle Button */}
            <div className="flex items-center md:hidden">
              <BhashiniLanguageMenu />
              <button
                onClick={() => setMobileOpen(!mobileOpen)}
                aria-label={mobileOpen ? 'Close menu' : 'Open menu'}
                aria-expanded={mobileOpen}
                className={`flex h-9 w-9 items-center justify-center rounded-lg border border-[#E3E8EE] bg-white text-[#0F1B2A] transition-colors hover:bg-[#F5F7FA] ${focus}`}
              >
                <svg viewBox="0 0 24 24" width="20" height="20" {...stroke} strokeWidth={2}>
                  <motion.line
                    x1="4"
                    y1={mobileOpen ? '4' : '7'}
                    x2="20"
                    y2={mobileOpen ? '20' : '7'}
                    animate={{
                      y1: mobileOpen ? 4 : 7,
                      y2: mobileOpen ? 20 : 7,
                    }}
                    transition={{ duration: 0.18 }}
                  />
                  <motion.line
                    x1="4"
                    y1="12"
                    x2="20"
                    y2="12"
                    animate={{ opacity: mobileOpen ? 0 : 1 }}
                    transition={{ duration: 0.15 }}
                  />
                  <motion.line
                    x1="4"
                    y1={mobileOpen ? '20' : '17'}
                    x2="20"
                    y2={mobileOpen ? '4' : '17'}
                    animate={{
                      y1: mobileOpen ? 20 : 17,
                      y2: mobileOpen ? 4 : 17,
                    }}
                    transition={{ duration: 0.18 }}
                  />
                </svg>
              </button>
            </div>
          </div>

          {/* Responsive Mobile Menu Drawer */}
          <AnimatePresence>
            {mobileOpen && (
              <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: 'auto' }}
                exit={{ opacity: 0, height: 0 }}
                transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
                className="overflow-hidden border-t border-[#E3E8EE] bg-white md:hidden"
              >
                <div className="p-4 space-y-3">
                  <div className="divide-y divide-[#E3E8EE] rounded-xl border border-[#E3E8EE] bg-[#F5F7FA] overflow-hidden">
                    {visiblePortals.map((p) => (
                      <button
                        key={p.key}
                        onClick={() => {
                          setMobileOpen(false);
                          navigateTo(p.key);
                        }}
                        className={`flex w-full items-center justify-between px-4 py-3 text-left transition-colors hover:bg-[#EAF0FF]/50 ${focus}`}
                      >
                        <div className="flex items-center gap-3">
                          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white text-[#1F4FE0] border border-[#E3E8EE]">
                            {p.icon}
                          </span>
                          <div>
                            <p className="text-sm font-semibold text-[#0F1B2A]">{p.title}</p>
                            <p className="text-xs text-[#5B6B7C]">{p.audience}</p>
                          </div>
                        </div>
                        <Chevron />
                      </button>
                    ))}
                  </div>

                  <div className="flex items-center justify-between px-2 py-1 text-xs text-[#5B6B7C]">
                    <div className="flex items-center gap-2">
                      <span className="h-2 w-2 rounded-full bg-[#1E9E6A]" />
                      <span>Five civic issue types</span>
                    </div>
                    <span className="cp-mono font-medium">Across India</span>
                  </div>

                  <div className="flex gap-4 px-1 text-sm font-semibold text-[#44546A]">
                    <Link to="/about" onClick={() => setMobileOpen(false)}>About</Link>
                    <Link to="/contact" onClick={() => setMobileOpen(false)}>Contact</Link>
                  </div>
                  <div className="flex flex-col gap-2">
                    <button
                      onClick={() => {
                        setMobileOpen(false);
                        roleConfig.rightCtaAction();
                      }}
                      className={`w-full flex items-center justify-center gap-2 rounded-lg bg-[#1F4FE0] py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#1840B8] active:bg-[#14338F] cursor-pointer ${focus}`}
                    >
                      <span>{roleConfig.rightCtaLabel}</span>
                      <Chevron />
                    </button>

                    {user ? (
                      <button
                        onClick={() => {
                          setMobileOpen(false);
                          logout();
                        }}
                        className={`w-full flex items-center justify-center rounded-lg border border-[#CBD3DD] bg-white py-2.5 text-sm font-semibold text-[#C23B22] hover:bg-red-50 hover:border-[#C23B22]/40 transition-colors cursor-pointer ${focus}`}
                      >
                        Sign out (<span data-user-content="true">{user.name}</span>)
                      </button>
                    ) : (
                      <button
                        onClick={() => {
                          setMobileOpen(false);
                          setPendingPortal(null);
                          setAuthModalOpen(true);
                        }}
                        className={`w-full flex items-center justify-center rounded-lg border border-[#0F1B2A]/25 bg-white py-2.5 text-sm font-semibold text-[#0F1B2A] hover:border-[#0F1B2A] hover:bg-[#F5F7FA] transition-colors cursor-pointer ${focus}`}
                      >
                        Sign in
                      </button>
                    )}
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </header>

        <main id="main-content" tabIndex={-1} data-ui-translate="true">
          {/* Hero */}
          <section className="home-hero" aria-labelledby="home-title">
            <div className="home-hero-inner">
              <motion.div
                className="home-hero-copy"
                initial={{ opacity: 0, y: 16 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.55, ease: [0.16, 1, 0.3, 1] }}
              >
                <p className="home-eyebrow"><span aria-hidden="true" /> Civic action, made visible</p>
                <h1 id="home-title">
                  Every city.<br />
                  <span>Every voice.</span><br /> <em>One pulse.</em>
                </h1>
                <p className="home-hero-description">
                  A pothole on one street. A blocked drain down the road. CityPulse gives people across India a clear way to report civic issues—and connects local teams to the work of resolving them.
                </p>

                <div className="home-hero-actions">
                  <button onClick={roleConfig.heroPrimaryAction} className={`home-primary-cta ${focus}`}>
                    {roleConfig.heroPrimaryLabel}<Chevron />
                  </button>
                  <button onClick={() => document.getElementById('workspaces')?.scrollIntoView({ behavior: 'smooth' })} className={`home-secondary-cta ${focus}`}>
                    Explore CityPulse <span aria-hidden="true">↘</span>
                  </button>
                </div>

                <div className="home-hero-note">
                  <span className="home-avatar-stack" aria-hidden="true"><i>R</i><i>O</i><i>F</i></span>
                  <p>Made for residents, municipal teams, and the people who keep a city moving.</p>
                </div>
              </motion.div>

              <motion.div
                className="home-hero-art"
                initial={{ opacity: 0, scale: 0.97, y: 10 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                transition={{ duration: 0.7, delay: 0.12, ease: [0.16, 1, 0.3, 1] }}
              >
                <div className="city-art" role="img" aria-label="Illustration of a city map connecting a resident report to a field repair">
                  <svg className="city-art-map" viewBox="0 0 720 590" aria-hidden="true" focusable="false">
                    <defs>
                      <pattern id="map-grid" width="34" height="34" patternUnits="userSpaceOnUse">
                        <circle cx="2" cy="2" r="1.2" fill="#b9c8db" opacity=".55" />
                      </pattern>
                      <linearGradient id="map-wash" x1="0" x2="1" y1="0" y2="1">
                        <stop offset="0" stopColor="#eaf1ff" />
                        <stop offset="1" stopColor="#f8eee1" />
                      </linearGradient>
                    </defs>
                    <rect width="720" height="590" rx="34" fill="url(#map-wash)" />
                    <rect width="720" height="590" rx="34" fill="url(#map-grid)" />
                    <path d="M-30 157C116 199 156 65 287 101s168 152 311 120 157-15 171-10M-12 419c111-55 171 27 285-8s152-118 261-89 133 102 206 67" fill="none" stroke="#fff" strokeWidth="48" strokeLinecap="round" />
                    <path d="M-30 157C116 199 156 65 287 101s168 152 311 120 157-15 171-10M-12 419c111-55 171 27 285-8s152-118 261-89 133 102 206 67" fill="none" stroke="#d9e1ee" strokeWidth="2" strokeDasharray="7 8" />
                    <path d="M147-20c-12 125 75 190 42 302s-5 178 76 328M474-14c-48 102-15 187 53 253s45 162 18 367" fill="none" stroke="#fff" strokeWidth="27" strokeLinecap="round" />
                    <path d="M147-20c-12 125 75 190 42 302s-5 178 76 328M474-14c-48 102-15 187 53 253s45 162 18 367" fill="none" stroke="#d9e1ee" strokeWidth="1.5" strokeDasharray="5 7" />
                    <g fill="#d7e2d4" opacity=".72">
                      <path d="M45 260h80v72H45zM223 38h76v43h-76zM342 161h68v43h-68zM523 55h85v63h-85zM77 476h110v54H77zM426 451h95v61h-95zM589 375h62v48h-62z" />
                    </g>
                    <g fill="#e8d9c6" opacity=".7">
                      <path d="M310 34h51v49h-51zM548 149h85v48h-85zM279 273h78v64h-78zM30 360h99v42H30zM557 483h73v51h-73z" />
                    </g>
                    <path d="M137 288c83-79 146-58 226-15s111 83 211 20" fill="none" stroke="#1f4fe0" strokeWidth="3" strokeDasharray="4 10" strokeLinecap="round" />
                    <g transform="translate(357 273)">
                      <circle r="35" fill="#1f4fe0" opacity=".12" />
                      <circle r="21" fill="#1f4fe0" />
                      <path d="M0-9c-6 0-10 4-10 9 0 8 10 17 10 17S10 8 10 0C10-5 6-9 0-9Zm0 12a3 3 0 1 1 0-6 3 3 0 0 1 0 6Z" fill="#fff" />
                    </g>
                    <g transform="translate(149 285)"><circle r="15" fill="#fff" stroke="#1f4fe0" strokeWidth="3" /><circle r="5" fill="#1f4fe0" /></g>
                    <g transform="translate(572 287)"><circle r="15" fill="#fff" stroke="#19a878" strokeWidth="3" /><path d="m-6 0 4 4 8-9" fill="none" stroke="#19a878" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" /></g>
                    <g transform="translate(281 396)" aria-hidden="true">
                      <ellipse cx="0" cy="24" rx="13" ry="4" fill="#8594aa" opacity=".22" />
                      <circle cx="0" cy="-2" r="6" fill="#9b6246" />
                      <path d="M-7 7q7-7 14 0l2 13H-9Z" fill="#1f4fe0" />
                      <path d="m-5 18-2 9m12-9 2 9" stroke="#c27c50" strokeWidth="4" strokeLinecap="round" />
                      <path d="m-6 9-7 8m19-8 6 5" stroke="#9b6246" strokeWidth="3" strokeLinecap="round" />
                      <path d="M-3-8q3-5 7 0" fill="none" stroke="#26354a" strokeWidth="3" strokeLinecap="round" />
                    </g>
                    <g transform="translate(475 361)" aria-hidden="true">
                      <ellipse cx="0" cy="26" rx="12" ry="4" fill="#8594aa" opacity=".22" />
                      <circle cx="0" cy="-1" r="5.5" fill="#704b3b" />
                      <path d="M-7 8q7-7 14 0l2 12H-9Z" fill="#19a878" />
                      <path d="m-5 19-1 8m11-8 2 8" stroke="#425775" strokeWidth="4" strokeLinecap="round" />
                      <path d="m-6 9-6 7m18-7 5 6" stroke="#704b3b" strokeWidth="3" strokeLinecap="round" />
                      <path d="M-5-5q5-7 10 0" fill="#26354a" />
                    </g>
                  </svg>
                  <div className="city-art-label"><span className="city-art-label-dot" /> INDIA <span>•</span> WARD-LEVEL VIEW</div>
                  <div className="city-art-card report-card">
                    <div className="report-card-image" aria-hidden="true"><span className="road-crack" /></div>
                    <div className="report-card-content">
                      <div className="report-card-top"><span>SAMPLE REPORT</span><span className="report-priority">P1</span></div>
                      <strong>Road needs attention</strong>
                      <p>Sample ward <span>•</span> Example</p>
                    </div>
                  </div>
                  <div className="city-art-card repair-card">
                    <span className="repair-icon" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="m5 12 4 4L19 6" /></svg></span>
                    <span><strong>Next step</strong><small>Shared with a local crew</small></span>
                    <span className="repair-arrow" aria-hidden="true">↗</span>
                  </div>
                  <div className="art-orbit orbit-one" aria-hidden="true" />
                  <div className="art-orbit orbit-two" aria-hidden="true" />
                </div>
                <p className="home-art-caption"><span>01 / 03</span> One report can move a whole response forward.</p>
              </motion.div>
            </div>
            <dl className="home-proof-strip" aria-label="CityPulse at a glance">
              {stats.map((item) => <div key={item.label}><dt>{item.label}</dt><dd>{item.value}</dd><span>{item.note}</span></div>)}
            </dl>
          </section>

          <div className="issue-ribbon" aria-label="Five civic issue categories">
            <div className="issue-ribbon-track">
              {[0, 1].map((copy) => <ul key={copy} aria-hidden={copy === 1}>
                {['Potholes', 'Streetlights', 'Water leaks', 'Drainage', 'Garbage'].map((label, index) => <li key={label}><span aria-hidden="true">{['✳', '◉', '〰', '⌁', '✣'][index]}</span>{label}</li>)}
              </ul>)}
            </div>
          </div>

          <section className="india-story" aria-labelledby="india-story-title">
            <div className="india-story-copy">
              <p className="section-kicker"><span>01</span> LOCAL BY NATURE. INDIA IN SCOPE.</p>
              <h2 id="india-story-title">One civic language.<br /><em>Every city’s own voice.</em></h2>
              <p>India’s cities don’t share one street, one language, or one set of priorities. CityPulse gives each report a local context—its ward, issue, department, and the people responsible for acting on it.</p>
              <p className="india-story-note">A civic workflow designed to adapt to municipal teams and neighbourhoods across India.</p>
            </div>
            <IndiaCivicNetwork3D />
          </section>

          <section className="issue-showcase" id="issues" aria-labelledby="issue-showcase-title">
            <div className="showcase-heading">
              <div>
                <p className="section-kicker"><span>02</span> THE EVERYDAY ISSUES</p>
                <h2 id="issue-showcase-title">Small signals.<br /><em>Meaningful change.</em></h2>
              </div>
              <p>Five clear starting points for the civic issues people encounter every day. Each one connects the report to the department best placed to review it.</p>
            </div>
            <div className="issue-card-grid">
              {issueCards.map((item, index) => (
                <article className={`issue-detail-card issue-tone-${index + 1}`} key={item.name}>
                  <div className="issue-detail-top"><span>0{index + 1}</span><span className="issue-card-icon" aria-hidden="true">{item.icon}</span></div>
                  <h3>{item.name}</h3>
                  <p>{item.description}</p>
                  <span className="issue-department">{item.department}</span>
                </article>
              ))}
            </div>
          </section>

          <section className="civic-journey" aria-labelledby="journey-title">
            <div className="journey-heading">
              <p className="section-kicker"><span>03</span> FROM FIRST SIGNAL TO STREET-LEVEL RESPONSE</p>
              <h2 id="journey-title">A report moves through <em>people.</em></h2>
              <p>Clear handoffs make the work easier to follow—from the person who notices an issue to the local team that can respond.</p>
            </div>
            <div className="journey-grid">
              <button type="button" className="journey-card journey-report" aria-label="Open resident workspace" onClick={() => navigateTo('citizen')}>
                <span className="journey-art"><WorkflowRoleDioramas3D role="resident" /></span>
                <span className="journey-copy"><span>01 / RESIDENT</span><span className="journey-title">Show what’s happening.</span><span className="journey-description">Describe the problem, add a photo or voice note, and share where it is.</span></span>
              </button>
              <button type="button" className="journey-card journey-review" aria-label="Open city team workspace" onClick={() => navigateTo('authority')}>
                <span className="journey-art"><WorkflowRoleDioramas3D role="city-team" /></span>
                <span className="journey-copy"><span>02 / CITY TEAM</span><span className="journey-title">Get it to the right desk.</span><span className="journey-description">Municipal staff review the details, adjust the classification, and assign the work.</span></span>
              </button>
              <button type="button" className="journey-card journey-repair" aria-label="Open field crew workspace" onClick={() => navigateTo('worker')}>
                <span className="journey-art"><WorkflowRoleDioramas3D role="field-crew" /></span>
                <span className="journey-copy"><span>03 / FIELD CREW</span><span className="journey-title">Bring the fix into view.</span><span className="journey-description">Crews update progress and add completion evidence for the report to move forward.</span></span>
              </button>
            </div>
          </section>

          {/* Workspaces */}
          <section id="workspaces" className="border-y border-[#E3E8EE] bg-[#F5F7FA] py-20 scroll-mt-16">
            <div className="mx-auto max-w-7xl px-6">
              <div className="max-w-2xl">
                <h2 className="text-3xl font-bold tracking-[-0.02em] sm:text-[2.1rem]">
                  One system, four workspaces
                </h2>
                <p className="mt-3 text-base leading-relaxed text-[#44546A]">
                  Each role sees only what it needs, with permissions set for citizens, officers,
                  crews and planners.
                </p>
              </div>

              <div className="mt-10 divide-y divide-[#DDE3EA] overflow-hidden rounded-xl border border-[#DDE3EA] bg-white">
                {visiblePortals.map((p) => (
                  <article
                    key={p.key}
                    className="group grid w-full gap-6 px-6 py-7 text-left transition-colors hover:bg-[#F9FAFC] md:grid-cols-12 md:items-start"
                  >
                    <div className="flex items-start gap-4 md:col-span-4">
                      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[#EAF0FF] text-[#1F4FE0]">
                        {p.icon}
                      </span>
                      <div>
                        <div className="flex items-center gap-2">
                          <h3 className="text-lg font-semibold tracking-tight">{p.title}</h3>
                          {user?.role === 'citizen' && p.key === 'citizen' && (
                            <span className="cp-mono text-[10px] font-semibold px-2 py-0.5 rounded-full bg-[#EAF0FF] text-[#1F4FE0]">
                              Active
                            </span>
                          )}
                        </div>
                        <p className="mt-0.5 text-sm text-[#5B6B7C]">{p.audience}</p>
                        {user?.role === 'citizen' && p.key === 'citizen' && (
                          <div className="mt-3 flex flex-wrap gap-2" onClick={(e) => e.stopPropagation()}>
                            <button
                              type="button"
                              onClick={() => navigateTo('citizen')}
                              className="rounded-md bg-[#1F4FE0] px-2.5 py-1 text-xs font-semibold text-white hover:bg-[#1840B8] cursor-pointer"
                            >
                              Report Incident
                            </button>
                            <button
                              type="button"
                              onClick={() => navigateToPath('/citizen/submission', 'citizen')}
                              className="rounded-md border border-[#CBD3DD] bg-white px-2.5 py-1 text-xs font-semibold text-[#0F1B2A] hover:bg-[#F5F7FA] cursor-pointer"
                            >
                              Track Submissions
                            </button>
                            <button
                              type="button"
                              onClick={() => navigateToPath('/citizen/profile', 'citizen')}
                              className="rounded-md border border-[#CBD3DD] bg-white px-2.5 py-1 text-xs font-semibold text-[#0F1B2A] hover:bg-[#F5F7FA] cursor-pointer"
                            >
                              Profile
                            </button>
                          </div>
                        )}
                      </div>
                    </div>

                    <p className="text-[15px] leading-relaxed text-[#44546A] md:col-span-4">
                      {p.description}
                    </p>

                    <div className="flex items-end justify-between gap-4 md:col-span-4">
                      <ul className="space-y-1.5 text-sm text-[#44546A]">
                        {p.points.map((pt) => (
                          <li key={pt} className="flex gap-2">
                            <span className="mt-[9px] h-1 w-1 shrink-0 rounded-full bg-[#1F4FE0]" />
                            <span>{pt}</span>
                          </li>
                        ))}
                      </ul>
                      <button type="button" onClick={() => navigateTo(p.key)} className={`flex shrink-0 items-center gap-1 whitespace-nowrap text-sm font-semibold text-[#1F4FE0] ${focus}`}>
                        {p.action}
                        <span aria-hidden="true" className="transition-transform group-hover:translate-x-0.5">
                          <Chevron />
                        </span>
                      </button>
                    </div>
                  </article>
                ))}
              </div>
            </div>
          </section>

          {/* Pipeline */}
          <section id="pipeline" className="py-20 scroll-mt-16">
            <div className="mx-auto max-w-7xl px-6">
              <div className="max-w-2xl">
                <h2 className="text-3xl font-bold tracking-[-0.02em] sm:text-[2.1rem]">
                  How a report becomes a repair
                </h2>
                <p className="mt-3 text-base leading-relaxed text-[#44546A]">
                  Eight steps, from the first photo to a forecast of where problems will appear next.
                  Select a step to see the models and checks behind it.
                </p>
              </div>

              <div className="mt-10 grid gap-8 lg:grid-cols-12">
                <ol className="lg:col-span-4" role="tablist" aria-label="Pipeline stages">
                  {stages.map((s, i) => {
                    const selected = i === activeStage;
                    return (
                      <li key={s.title}>
                        <button
                          role="tab"
                          aria-selected={selected}
                          onClick={() => setActiveStage(i)}
                          className={`flex w-full items-center gap-4 border-l-2 px-4 py-3 text-left transition-colors ${focus} ${selected
                            ? 'border-[#1F4FE0] bg-[#F1F5FF]'
                            : 'border-[#E3E8EE] hover:bg-[#F7F9FB]'
                            }`}
                        >
                          <span
                            className={`cp-mono w-5 text-xs tabular-nums ${selected ? 'text-[#1F4FE0]' : 'text-[#8795A5]'
                              }`}
                          >
                            {i + 1}
                          </span>
                          <span
                            className={`text-[15px] ${selected ? 'font-semibold text-[#0F1B2A]' : 'font-medium text-[#44546A]'
                              }`}
                          >
                            {s.title}
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ol>

                <div className="lg:col-span-8">
                  <AnimatePresence mode="wait">
                    <motion.div
                      key={activeStage}
                      role="tabpanel"
                      initial={{ opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0 }}
                      transition={{ duration: 0.18 }}
                      className="h-full rounded-xl border border-[#DDE3EA] bg-[#F5F7FA] p-7"
                    >
                      <p className="text-sm text-[#5B6B7C]">
                        Step {activeStage + 1} of {stages.length}
                      </p>
                      <h3 className="mt-1 text-2xl font-bold tracking-tight">{stage.title}</h3>
                      <p className="mt-4 max-w-xl text-[17px] leading-relaxed text-[#2B3A4D]">
                        {stage.summary}
                      </p>

                      <dl className="mt-8 grid gap-6 border-t border-[#DDE3EA] pt-6 md:grid-cols-2">
                        <div>
                          <dt className="text-sm font-semibold text-[#0F1B2A]">Model</dt>
                          <dd className="cp-mono mt-2 text-[13px] leading-relaxed text-[#44546A]">
                            {stage.model}
                          </dd>
                        </div>
                        <div>
                          <dt className="text-sm font-semibold text-[#0F1B2A]">What it checks</dt>
                          <dd className="mt-2 text-sm leading-relaxed text-[#44546A]">
                            {stage.technical}
                          </dd>
                        </div>
                      </dl>
                    </motion.div>
                  </AnimatePresence>
                </div>
              </div>
            </div>
          </section>

        </main>

        <footer data-ui-translate="true" className="city-footer">
          <video ref={vid} autoPlay loop muted playsInline preload="metadata" aria-hidden="true" tabIndex={-1} className="city-footer-video">
            <source src="https://assets.appitstudio.com/cooldock/d3ec9e209bedbef0/images/cooldock/hero/scene-optimized.mp4" type="video/mp4" />
          </video>
          <div className="city-footer-fade" aria-hidden="true" />
          <div className="city-footer-content">
            <div className="footer-grid">
              <div className="footer-brand">
                <a href="#main-content" data-no-translate="true" className="footer-brand-mark" aria-label="CityPulse AI home"><CityPulseLogo size={46} /><span>CityPulse AI</span></a>
                <p className="footer-brand-title">Your city’s live civic command.</p>
                <p className="footer-brand-copy">CityPulse brings street-level reporting, AI triage, ward heatmaps, and field crew verification into one unified civic workflow across India.</p>
                <button onClick={() => navigateTo('citizen')} className={`footer-primary ${focus}`}><ArrowUpRight aria-hidden="true" />Report an Issue</button>
              </div>

              <nav className="footer-column footer-menu" aria-label="Menu">
                <h3>Menu</h3>
                <a href="#main-content">Home</a>
                <a href="#issues">Issue Categories</a>
                <a href="#journey-title">How It Works</a>
                <a href="#pipeline">AI Pipeline</a>
                <a href="#workspaces">Live Demo</a>
                <Link to="/about">About Us</Link>
                <Link to="/contact">Contact Us</Link>
                <Link to="/privacy-policy">Privacy Policy</Link>
              </nav>

              <nav className="footer-column footer-navigation" aria-label="Navigation">
                <h3>Navigation</h3>
                <button onClick={() => navigateTo('citizen')}>Citizen Portal</button>
                <button onClick={() => navigateTo('authority')}>Authority Command</button>
                <button onClick={() => navigateTo('map')}>GIS Hotspot Map</button>
                <button onClick={() => navigateTo('worker')}>Field Crew App</button>
                <Link to="/privacy-policy">DPDP Act 2023 Privacy Policy</Link>
              </nav>

              <nav className="footer-column footer-regions" aria-label="Active municipal regions">
                <h3>Active Regions</h3>
                <button onClick={() => navigateTo('map')}>Ludhiana <span>• MCL</span></button>
                <button onClick={() => navigateTo('map')}>Kollam <span>• KMC</span></button>
                <button onClick={() => navigateTo('map')}>Delhi NCR <span>• MCD</span></button>
                <button onClick={() => navigateTo('map')}>Bengaluru <span>• BBMP</span></button>
                <button onClick={() => navigateTo('map')}>Mumbai <span>• BMC</span></button>
                <button onClick={() => navigateTo('map')}>Pan-India <span>28 States &amp; 8 UTs</span></button>
              </nav>
            </div>
          </div>
          <div className="footer-display" aria-hidden="true">CityPulse</div>
        </footer>

        {/* Role-Based Auth Modal */}
        <AuthModal
          isOpen={authModalOpen}
          onClose={() => setAuthModalOpen(false)}
          targetPortal={pendingPortal}
          onSuccess={handleAuthSuccess}
        />
      </div>
    </MotionConfig>
  );
};
