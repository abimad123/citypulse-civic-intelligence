// Updated AppShell with responsive mobile layout, slide‑over drawer, and bottom tab bar.
import React, { useState } from 'react';
import {
  Megaphone,
  ShieldCheck,
  MapPin,
  Wrench,
  ArrowLeft,
  LogOut,
  ChevronRight,
  PanelLeftClose,
  PanelLeftOpen,
  PlusCircle,
  FileCheck2,
  UserCog,
  CheckCircle2,
  UserCheck,
  Loader2,
  Bell,
} from 'lucide-react';
import type { CivicComplaint } from '../../types/civic';
import { useAuth } from '../../context/AuthContext';
import { CitizenPortal } from '../../pages/CitizenPortal';
import { CitizenProfile } from '../../pages/CitizenProfile';
import { AuthorityDashboard } from '../../pages/AuthorityDashboard';
import { AuthorityProfile } from '../../pages/AuthorityProfile';
import { FieldWorkerPortal } from '../../pages/FieldWorkerPortal';
import { WorkerProfile } from '../../pages/WorkerProfile';
import { GisHotspotMap } from '../../pages/GisHotspotMap';
import { CityPulseLogo } from '../common/CityPulseLogo';
import { BhashiniLanguageMenu } from '../common/BhashiniLanguageMenu';
import { useLanguage } from '../../context/LanguageContext';
import { usePushNotifications } from '../../hooks/usePushNotifications';

export type TabKey = 'authority' | 'map' | 'citizen' | 'worker';
export type CitizenSubRoute = 'report' | 'submission' | 'profile';
export type WorkerSubRoute = 'queue' | 'completed' | 'profile';
export type AuthoritySubRoute = 'dashboard' | 'profile' | 'staff';

interface AppShellProps {
  complaints: CivicComplaint[];
  activeTab: TabKey;
  subRoute?: CitizenSubRoute;
  workerSubRoute?: WorkerSubRoute;
  authoritySubRoute?: AuthoritySubRoute;
  onTabChange: (tab: TabKey) => void;
  onNavigateHome: () => void;
  onNavigateSubRoute?: (subRoute: CitizenSubRoute) => void;
  onNavigateWorkerSubRoute?: (subRoute: WorkerSubRoute) => void;
  onNavigateAuthoritySubRoute?: (subRoute: AuthoritySubRoute) => void;
  onAddComplaint?: (newComplaint: CivicComplaint) => void;
  onUpdateComplaint?: (updatedComplaint: CivicComplaint) => void;
}

export const AppShell: React.FC<AppShellProps> = ({
  complaints,
  activeTab,
  subRoute = 'report',
  workerSubRoute = 'queue',
  authoritySubRoute = 'dashboard',
  onTabChange,
  onNavigateHome,
  onNavigateSubRoute,
  onNavigateWorkerSubRoute,
  onNavigateAuthoritySubRoute,
  onAddComplaint,
  onUpdateComplaint,
}) => {
  const { user, logout, canAccessPortal } = useAuth();
  const { isTranslating } = useLanguage();
  const push = usePushNotifications(user?.id);
  const [isCollapsed, setIsCollapsed] = useState(false);
  const [selectedComplaintId, setSelectedComplaintId] = useState<string | null>(null);
  const complaintCount = complaints.length;

  const allTabs: { key: TabKey; label: string; icon: React.ReactNode }[] = [
    { key: 'citizen', label: 'Citizen Portal', icon: <Megaphone className="w-4 h-4" strokeWidth={1.75} /> },
    { key: 'authority', label: 'Authority Command', icon: <ShieldCheck className="w-4 h-4" strokeWidth={1.75} /> },
    { key: 'map', label: 'GIS Hotspot Map', icon: <MapPin className="w-4 h-4" strokeWidth={1.75} /> },
    { key: 'worker', label: 'Field Worker App', icon: <Wrench className="w-4 h-4" strokeWidth={1.75} /> },
  ];

  const visibleTabs = allTabs.filter((tab) => {
    if (user?.role === 'authority') {
      return tab.key === 'authority' || tab.key === 'map';
    }
    return canAccessPortal(tab.key);
  });
  const isCitizenMode = activeTab === 'citizen';

  const renderContent = () => {
    switch (activeTab) {
      case 'citizen':
        if (subRoute === 'profile') {
          return (
            <CitizenProfile
              complaints={complaints}
              onViewSubmissions={() => onNavigateSubRoute?.('submission')}
            />
          );
        }
        return (
          <CitizenPortal
            complaints={complaints}
            onAddComplaint={onAddComplaint}
            onUpdateComplaint={onUpdateComplaint}
            userName={user?.name}
            userWard={user?.ward}
            userPhone={user?.phone}
            defaultSubTab={subRoute === 'submission' ? 'submission' : 'report'}
            onNavigateSubRoute={(sub) => onNavigateSubRoute?.(sub)}
          />
        );
      case 'authority':
        if (authoritySubRoute === 'profile') {
          return <AuthorityProfile complaints={complaints} />;
        }
        return (
          <AuthorityDashboard
            complaints={complaints}
            onUpdateComplaint={(updated) => onUpdateComplaint?.(updated)}
            officerName={user?.name}
            officerBadgeId={user?.badgeId}
            selectedComplaintId={selectedComplaintId}
            onSelectComplaint={setSelectedComplaintId}
          />
        );
      case 'map':
        return (
          <GisHotspotMap
            complaints={complaints}
            onInspectComplaint={(id) => {
              setSelectedComplaintId(id);
              onTabChange('authority');
            }}
          />
        );
      case 'worker':
        if (workerSubRoute === 'profile') {
          return <WorkerProfile complaints={complaints} />;
        }
        return (
          <FieldWorkerPortal
            complaints={complaints}
            onUpdateComplaint={(updated) => onUpdateComplaint?.(updated)}
            crewLeadName={user?.name}
            crewBadgeId={user?.badgeId}
            crewDepartment={user?.department}
            defaultTab={workerSubRoute === 'completed' ? 'completed' : 'assigned'}
            initialFilter={workerSubRoute === 'completed' ? 'Completed' : 'Assigned'}
          />
        );
      default:
        return null;
    }
  };

  // Mobile drawer state
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const handleNavigate = (callback: () => void) => {
    callback();
    setIsDrawerOpen(false);
  };

  return (
    <div className="flex flex-col h-screen bg-[#F8FAFC] text-[#0F1B2A] antialiased selection:bg-[#1F4FE0] selection:text-white">
      <a className="a11y-skip" href="#main-content">Skip to Main Content</a>
      {/* Header */}
      <header data-ui-translate="true" className="flex h-14 items-center justify-between px-4 sm:px-6 border-b border-[#E3E8EE] bg-white shrink-0 z-50">
        <div className="flex items-center gap-3">
          {/* Mobile menu */}
          <button
            className="md:hidden p-1.5 rounded-lg bg-[#F5F7FA] border border-[#E3E8EE] text-[#5B6B7C] hover:text-[#0F1B2A] hover:bg-[#F5F7FA] transition-colors"
            onClick={() => setIsDrawerOpen(true)}
            aria-label="Open navigation drawer"
          >
            <PanelLeftOpen className="w-5 h-5" strokeWidth={1.75} />
          </button>
          <button
            type="button"
            onClick={() => setIsCollapsed((v) => !v)}
            aria-label={isCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            title={isCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            className="hidden md:flex h-9 w-9 items-center justify-center rounded-lg border border-[#DDE3EA] bg-white hover:bg-[#F5F7FA] text-[#44546A] transition-colors cursor-pointer"
          >
            {isCollapsed ? (
              <PanelLeftOpen className="w-4 h-4" strokeWidth={1.75} />
            ) : (
              <PanelLeftClose className="w-4 h-4" strokeWidth={1.75} />
            )}
          </button>
          <button data-no-translate="true" onClick={onNavigateHome} className="flex items-center gap-2.5 text-left group cursor-pointer focus:outline-none">
            <CityPulseLogo size={34} className="shrink-0" />
            <div>
              <div className="flex items-center gap-1.5">
                <h1 className="text-sm font-bold tracking-tight text-[#0F1B2A] transition-colors group-hover:text-[#1F4FE0] sm:text-lg">
                  CityPulse AI
                </h1>
                <ChevronRight className="w-3.5 h-3.5 text-[#7A8999]" strokeWidth={1.75} />
              </div>
              <p className="hidden text-[10px] leading-none text-[#5B6B7C] sm:block">Smart Cities Mission • India</p>
            </div>
          </button>
        </div>
        <div className="flex items-center gap-3">
          <div className="hidden sm:flex items-center gap-2 rounded-full border border-emerald-200 bg-emerald-50/70 px-3 py-1 text-xs font-semibold text-emerald-800">
            <span className="h-1.5 w-1.5 rounded-full bg-[#1E9E6A] animate-pulse" />
            <span className="inline-flex items-center gap-1.5"><span>AI Pipeline: Online • 98.4% SLA</span>{isTranslating && <Loader2 className="h-3 w-3 animate-spin" aria-label="Translating page" />}</span>
          </div>
          {!push.mock && push.supported && push.state !== 'subscribed' && push.state !== 'disabled' && <button type="button" onClick={() => void push.enable()} disabled={push.busy} className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#DDE3EA] bg-white px-2.5 text-xs font-semibold text-[#44546A] hover:bg-[#F5F7FA] disabled:opacity-50"><Bell className="h-3.5 w-3.5 text-[#1F4FE0]" />{push.busy ? 'Enabling' : 'Enable alerts'}</button>}
          {!push.mock && push.state === 'subscribed' && <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-[#147A54]"><Bell className="h-3 w-3" />Alerts on</span>}
          <BhashiniLanguageMenu />
          <button onClick={onNavigateHome} className="flex items-center gap-1.5 rounded-lg border border-[#E3E8EE] px-2 py-1.5 text-xs font-semibold text-[#44546A] transition-colors hover:bg-[#F5F7FA] hover:text-[#0F1B2A] sm:px-3">
            <ArrowLeft className="w-3.5 h-3.5 text-[#5B6B7C]" strokeWidth={1.75} />
            <span className="hidden sm:inline">Home</span>
          </button>
        </div>
      </header>

      {/* Main layout */}
      <div className="flex flex-1 overflow-hidden">
        {/* Desktop sidebar */}
        <aside
          data-ui-translate="true"
          className={`${isCollapsed ? 'w-[72px]' : 'w-64'} hidden md:flex border-r border-[#E3E8EE] bg-white flex-col justify-between shrink-0 overflow-x-hidden transition-[width] duration-200 ease-in-out`}
        >
          {/* Sidebar content (unchanged) */}
          <div className="p-3 space-y-1">
            <div className="flex items-center justify-between gap-1 mb-2">
              {!isCollapsed ? (
                <>
                  <button
                    onClick={onNavigateHome}
                    className="flex-1 flex items-center justify-between px-3 py-2 rounded-lg text-xs font-semibold text-[#5B6B7C] hover:bg-[#F5F7FA] hover:text-[#0F1B2A] transition-colors border border-dashed border-[#CBD3DD] cursor-pointer"
                  >
                    <div className="flex items-center gap-2">
                      <ArrowLeft className="w-3.5 h-3.5 text-[#7A8999]" strokeWidth={1.75} />
                      <span>Home & Overview</span>
                    </div>
                    <span className="text-[10px] text-[#7A8999] font-mono">ESC</span>
                  </button>
                  <button onClick={() => setIsCollapsed(true)} title="Collapse sidebar" className="p-2 rounded-lg text-[#7A8999] hover:text-[#0F1B2A] hover:bg-[#F5F7FA] transition-colors cursor-pointer shrink-0">
                    <PanelLeftClose className="w-4 h-4" strokeWidth={1.75} />
                  </button>
                </>
              ) : (
                <button onClick={onNavigateHome} title="Return to Home" className="w-full flex items-center justify-center p-2 rounded-lg text-[#5B6B7C] hover:bg-[#F5F7FA] hover:text-[#0F1B2A] transition-colors border border-dashed border-[#CBD3DD] cursor-pointer">
                  <ArrowLeft className="w-4 h-4 text-[#7A8999]" strokeWidth={1.75} />
                </button>
              )}
            </div>
            {isCitizenMode ? (
              <div className="space-y-1">
                {!isCollapsed && <div className="px-3 pt-2 pb-1 text-[11px] font-bold text-[#7A8999] uppercase tracking-wider">Citizen Services</div>}
                <button
                  onClick={() => onNavigateSubRoute?.('report')}
                  className={`w-full flex items-center ${isCollapsed ? 'justify-center px-2' : 'justify-between px-3'} py-2.5 rounded-lg text-xs font-semibold ${subRoute === 'report' ? 'bg-[#F5F7FA] text-[#0F1B2A] border border-[#DDE3EA] shadow-2xs' : 'text-[#44546A] hover:bg-[#F5F7FA]/70 hover:text-[#0F1B2A]'}`}
                >
                  <div className="flex items-center gap-2.5">
                    <PlusCircle className="w-4 h-4" strokeWidth={1.75} />
                    {!isCollapsed && <span>Report Incident</span>}
                  </div>
                  {!isCollapsed && subRoute === 'report' && <span className="h-1.5 w-1.5 rounded-full bg-[#1F4FE0]" />}
                </button>
                <button
                  onClick={() => onNavigateSubRoute?.('submission')}
                  className={`w-full flex items-center ${isCollapsed ? 'justify-center px-2' : 'justify-between px-3'} py-2.5 rounded-lg text-xs font-semibold ${subRoute === 'submission' ? 'bg-[#F5F7FA] text-[#0F1B2A] border border-[#DDE3EA] shadow-2xs' : 'text-[#44546A] hover:bg-[#F5F7FA]/70 hover:text-[#0F1B2A]'}`}
                >
                  <div className="flex items-center gap-2.5">
                    <FileCheck2 className="w-4 h-4" strokeWidth={1.75} />
                    {!isCollapsed && <span>My Submissions</span>}
                  </div>
                  {!isCollapsed && (
                    <span className="font-mono text-[10px] px-1.5 py-0.2 rounded-full bg-[#E3E8EE] text-[#0F1B2A] font-bold">{complaintCount}</span>
                  )}
                </button>
                <button
                  onClick={() => onNavigateSubRoute?.('profile')}
                  className={`w-full flex items-center ${isCollapsed ? 'justify-center px-2' : 'justify-between px-3'} py-2.5 rounded-lg text-xs font-semibold ${subRoute === 'profile' ? 'bg-[#F5F7FA] text-[#0F1B2A] border border-[#DDE3EA] shadow-2xs' : 'text-[#44546A] hover:bg-[#F5F7FA]/70 hover:text-[#0F1B2A]'}`}
                >
                  <div className="flex items-center gap-2.5">
                    <UserCog className="w-4 h-4" strokeWidth={1.75} />
                    {!isCollapsed && <span>Citizen Profile</span>}
                  </div>
                  {!isCollapsed && subRoute === 'profile' && <span className="h-1.5 w-1.5 rounded-full bg-[#1F4FE0]" />}
                </button>
                {visibleTabs.filter((t) => t.key !== 'citizen').length > 0 && (
                  <div className="pt-3">
                    {!isCollapsed && <div className="px-3 pt-2 pb-1 text-[11px] font-bold text-[#7A8999] uppercase tracking-wider">Other Workspaces</div>}
                    {visibleTabs.filter((t) => t.key !== 'citizen').map((tab) => (
                      <button key={tab.key} onClick={() => onTabChange(tab.key)} className={`w-full flex items-center ${isCollapsed ? 'justify-center px-2' : 'justify-between px-3'} py-2 rounded-lg text-xs font-medium text-[#5B6B7C] hover:bg-[#F5F7FA] hover:text-[#0F1B2A]`}>
                        <div className="flex items-center gap-2.5">
                          <span className="text-[#7A8999]">{tab.icon}</span>
                          {!isCollapsed && <span>{tab.label}</span>}
                        </div>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            ) : user?.role === 'worker' ? (
              <div className="space-y-1">
                {!isCollapsed && <div className="px-3 pt-2 pb-1 text-[11px] font-bold text-[#7A8999] uppercase tracking-wider">Field Crew</div>}
                <button
                  onClick={() => onNavigateWorkerSubRoute?.('queue')}
                  className={`w-full flex items-center ${isCollapsed ? 'justify-center px-2' : 'justify-between px-3'} py-2.5 rounded-lg text-xs font-semibold ${workerSubRoute === 'queue' ? 'bg-[#F5F7FA] text-[#0F1B2A] border border-[#DDE3EA] shadow-2xs' : 'text-[#44546A] hover:bg-[#F5F7FA]/70 hover:text-[#0F1B2A]'}`}
                >
                  <div className="flex items-center gap-2.5">
                    <span className={workerSubRoute === 'queue' ? 'text-[#1F4FE0]' : 'text-[#7A8999]'}><Wrench className="w-4 h-4" strokeWidth={1.75} /></span>
                    {!isCollapsed && <span>Active Queue</span>}
                  </div>
                  {!isCollapsed && workerSubRoute === 'queue' && <span className="h-1.5 w-1.5 rounded-full bg-[#1F4FE0]" />}
                </button>
                <button
                  onClick={() => onNavigateWorkerSubRoute?.('completed')}
                  className={`w-full flex items-center ${isCollapsed ? 'justify-center px-2' : 'justify-between px-3'} py-2.5 rounded-lg text-xs font-semibold ${workerSubRoute === 'completed' ? 'bg-[#F5F7FA] text-[#0F1B2A] border border-[#DDE3EA] shadow-2xs' : 'text-[#44546A] hover:bg-[#F5F7FA]/70 hover:text-[#0F1B2A]'}`}
                >
                  <div className="flex items-center gap-2.5">
                    <span className={workerSubRoute === 'completed' ? 'text-[#1F4FE0]' : 'text-[#7A8999]'}><CheckCircle2 className="w-4 h-4" strokeWidth={1.75} /></span>
                    {!isCollapsed && <span>Completed Jobs</span>}
                  </div>
                  {!isCollapsed && workerSubRoute === 'completed' && <span className="h-1.5 w-1.5 rounded-full bg-[#1F4FE0]" />}
                </button>
                <button
                  onClick={() => onNavigateWorkerSubRoute?.('profile')}
                  className={`w-full flex items-center ${isCollapsed ? 'justify-center px-2' : 'justify-between px-3'} py-2.5 rounded-lg text-xs font-semibold ${workerSubRoute === 'profile' ? 'bg-[#F5F7FA] text-[#0F1B2A] border border-[#DDE3EA] shadow-2xs' : 'text-[#44546A] hover:bg-[#F5F7FA]/70 hover:text-[#0F1B2A]'}`}
                >
                  <div className="flex items-center gap-2.5">
                    <span className={workerSubRoute === 'profile' ? 'text-[#1F4FE0]' : 'text-[#7A8999]'}><UserCheck className="w-4 h-4" strokeWidth={1.75} /></span>
                    {!isCollapsed && <span>Crew Profile</span>}
                  </div>
                  {!isCollapsed && workerSubRoute === 'profile' && <span className="h-1.5 w-1.5 rounded-full bg-[#1F4FE0]" />}
                </button>
              </div>
            ) : (
              <div className="space-y-1">
                {!isCollapsed && <div className="px-3 pt-2 pb-1 text-[11px] font-bold text-[#7A8999] uppercase tracking-wider">Authorized Portals</div>}
                {visibleTabs.map((tab) => {
                  const isActive = activeTab === tab.key && !(tab.key === 'authority' && authoritySubRoute === 'profile');
                  return (
                    <button key={tab.key} onClick={() => onTabChange(tab.key)} className={`w-full flex items-center ${isCollapsed ? 'justify-center px-2' : 'justify-between px-3'} py-2.5 rounded-lg text-xs font-semibold ${isActive ? 'bg-[#F5F7FA] text-[#0F1B2A] border border-[#DDE3EA] shadow-2xs' : 'text-[#44546A] hover:bg-[#F5F7FA]/70 hover:text-[#0F1B2A]'}`}>
                      <div className="flex items-center gap-2.5">
                        <span className={isActive ? 'text-[#1F4FE0]' : 'text-[#7A8999]'}>{tab.icon}</span>
                        {!isCollapsed && <span>{tab.label}</span>}
                      </div>
                      {!isCollapsed && isActive && <span className="h-1.5 w-1.5 rounded-full bg-[#1F4FE0]" />}
                    </button>
                  );
                })}
                {user?.role === 'authority' && (
                  <button
                    onClick={() => onNavigateAuthoritySubRoute?.('profile')}
                    className={`w-full flex items-center ${isCollapsed ? 'justify-center px-2' : 'justify-between px-3'} py-2.5 rounded-lg text-xs font-semibold ${activeTab === 'authority' && authoritySubRoute === 'profile' ? 'bg-[#F5F7FA] text-[#0F1B2A] border border-[#DDE3EA] shadow-2xs' : 'text-[#44546A] hover:bg-[#F5F7FA]/70 hover:text-[#0F1B2A]'}`}
                  >
                    <div className="flex items-center gap-2.5">
                      <span className={activeTab === 'authority' && authoritySubRoute === 'profile' ? 'text-[#1F4FE0]' : 'text-[#7A8999]'}>
                        <UserCheck className="w-4 h-4" strokeWidth={1.75} />
                      </span>
                      {!isCollapsed && <span>Officer Profile</span>}
                    </div>
                    {!isCollapsed && activeTab === 'authority' && authoritySubRoute === 'profile' && <span className="h-1.5 w-1.5 rounded-full bg-[#1F4FE0]" />}
                  </button>
                )}
              {(user?.role === 'authority' || user?.role === 'admin') && (
                <button
                  onClick={() => onNavigateAuthoritySubRoute?.('staff')}
                  className={`w-full flex items-center ${isCollapsed ? 'justify-center px-2' : 'justify-between px-3'} py-2.5 rounded-lg text-xs font-semibold ${activeTab === 'authority' && authoritySubRoute === 'staff' ? 'bg-[#F5F7FA] text-[#0F1B2A] border border-[#DDE3EA] shadow-2xs' : 'text-[#44546A] hover:bg-[#F5F7FA]/70 hover:text-[#0F1B2A]'}`}
                  title={isCollapsed ? 'Staff & Roles' : undefined}
                >
                  <div className="flex items-center gap-2.5"><UserCog className="w-4 h-4" strokeWidth={1.75} />{!isCollapsed && <span>Staff &amp; Roles</span>}</div>
                  {!isCollapsed && activeTab === 'authority' && authoritySubRoute === 'staff' && <span className="h-1.5 w-1.5 rounded-full bg-[#1F4FE0]" />}
                </button>
              )}
              </div>
            )}
          </div>
          <div className="border-t border-[#E3E8EE] bg-[#F5F7FA]/60">
            {user ? (
              isCollapsed ? (
                <div className="flex flex-col items-center gap-2.5 py-3">
                  <div
                    data-user-content="true"
                    title={`${user.name} (${user.badgeId})`}
                    className="h-9 w-9 rounded-lg bg-[#0F1B2A] text-white text-xs font-semibold flex items-center justify-center shrink-0"
                  >
                    {user.name
                      .split(' ')
                      .filter(Boolean)
                      .slice(0, 2)
                      .map((p) => p[0].toUpperCase())
                      .join('')}
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      logout();
                      onNavigateHome();
                    }}
                    title="Sign out"
                    aria-label="Sign out"
                    className="h-9 w-9 rounded-lg border border-[#DDE3EA] bg-white text-[#C23B22] hover:bg-[#C23B22]/5 flex items-center justify-center transition-colors cursor-pointer shrink-0"
                  >
                    <LogOut className="h-4 w-4" strokeWidth={1.75} />
                  </button>
                </div>
              ) : (
                <div className="p-3 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p data-no-translate="true" className="text-xs font-bold text-[#0F1B2A] truncate">{user.name}</p>
                      <p data-user-content="true" className="text-[11px] text-[#5B6B7C] capitalize truncate">
                        {user.role} {user.ward ? <>• <span data-no-translate="true">{user.ward}</span></> : ''}
                      </p>
                    </div>
                    <span data-no-translate="true" className="font-mono text-[10px] px-1.5 py-0.5 rounded border border-[#DDE3EA] bg-white text-[#44546A] font-medium truncate max-w-[92px] shrink-0">
                      {user.badgeId}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      logout();
                      onNavigateHome();
                    }}
                    className="w-full flex items-center justify-center gap-1.5 py-1.5 rounded-md border border-[#CBD3DD] bg-white text-xs font-semibold text-[#C23B22] hover:bg-red-50 hover:border-red-200 transition-colors cursor-pointer"
                  >
                    <LogOut className="w-3.5 h-3.5" strokeWidth={1.75} />
                    <span>Sign out</span>
                  </button>
                </div>
              )
            ) : isCollapsed ? (
              <div className="py-3 flex justify-center">
                <span className="font-mono text-[10px] text-[#7A8999]">GST</span>
              </div>
            ) : (
              <div className="p-3 flex items-center justify-between text-xs text-[#5B6B7C]">
                <span>Guest Viewer</span>
                <span className="font-mono text-[11px] text-[#7A8999]">#IND-2026</span>
              </div>
            )}
          </div>
        </aside>

        {/* Mobile drawer */}
        {isDrawerOpen && (
          <div className="fixed inset-0 z-40 flex">
            <div className="fixed inset-0 bg-[#0F1B2A]/40" onClick={() => setIsDrawerOpen(false)} />
            <aside data-ui-translate="true" className="relative w-64 max-w-xs bg-white border-r border-[#E3E8EE] transform transition-transform duration-200 ease-in-out">
              <div className="p-3 space-y-1">
                <div className="flex items-center justify-between mb-2">
                  <button onClick={() => { onNavigateHome(); setIsDrawerOpen(false); }} className="flex-1 flex items-center justify-between px-3 py-2 rounded-lg text-xs font-semibold text-[#5B6B7C] hover:bg-[#F5F7FA] hover:text-[#0F1B2A] border border-dashed border-[#CBD3DD]">
                    <div className="flex items-center gap-2"><ArrowLeft className="w-3.5 h-3.5 text-[#7A8999]" strokeWidth={1.75} /><span>Home & Overview</span></div>
                    <span className="text-[10px] text-[#7A8999] font-mono">ESC</span>
                  </button>
                  <button onClick={() => setIsDrawerOpen(false)} className="p-2 rounded-lg text-[#7A8999] hover:text-[#0F1B2A] hover:bg-[#F5F7FA] transition-colors" aria-label="Close navigation drawer">
                    <PanelLeftClose className="w-4 h-4" strokeWidth={1.75} />
                  </button>
                </div>
                {isCitizenMode ? (
                  <div className="space-y-1">
                    <div className="px-3 pt-2 pb-1 text-[11px] font-bold text-[#7A8999] uppercase tracking-wider">Citizen Services</div>
                    <button onClick={() => handleNavigate(() => onNavigateSubRoute?.('report'))} className="w-full flex items-center justify-between px-3 py-2.5 rounded-lg text-xs font-semibold text-[#44546A] hover:bg-[#F5F7FA] hover:text-[#0F1B2A]">
                      <div className="flex items-center gap-2.5"><PlusCircle className="w-4 h-4 text-[#1F4FE0]" strokeWidth={1.75} /><span>Report Incident</span></div>
                    </button>
                    <button onClick={() => handleNavigate(() => onNavigateSubRoute?.('submission'))} className="w-full flex items-center justify-between px-3 py-2.5 rounded-lg text-xs font-semibold text-[#44546A] hover:bg-[#F5F7FA] hover:text-[#0F1B2A]">
                      <div className="flex items-center gap-2.5"><FileCheck2 className="w-4 h-4 text-[#1F4FE0]" strokeWidth={1.75} /><span>My Submissions</span></div>
                    </button>
                    <button onClick={() => handleNavigate(() => onNavigateSubRoute?.('profile'))} className="w-full flex items-center justify-between px-3 py-2.5 rounded-lg text-xs font-semibold text-[#44546A] hover:bg-[#F5F7FA] hover:text-[#0F1B2A]">
                      <div className="flex items-center gap-2.5"><UserCog className="w-4 h-4 text-[#1F4FE0]" strokeWidth={1.75} /><span>Citizen Profile</span></div>
                    </button>
                    {visibleTabs.filter((t) => t.key !== 'citizen').length > 0 && (
                      <div className="pt-3">
                        <div className="px-3 pt-2 pb-1 text-[11px] font-bold text-[#7A8999] uppercase tracking-wider">Other Workspaces</div>
                        {visibleTabs.filter((t) => t.key !== 'citizen').map((tab) => (
                          <button key={tab.key} onClick={() => handleNavigate(() => onTabChange(tab.key))} className="w-full flex items-center justify-between px-3 py-2.5 rounded-lg text-xs font-medium text-[#44546A] hover:bg-[#F5F7FA] hover:text-[#0F1B2A]">
                            <div className="flex items-center gap-2.5">{tab.icon}<span>{tab.label}</span></div>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                ) : user?.role === 'worker' ? (
                  <div className="space-y-1">
                    <div className="px-3 pt-2 pb-1 text-[11px] font-bold text-[#7A8999] uppercase tracking-wider">Field Crew</div>
                    <button
                      onClick={() => handleNavigate(() => onNavigateWorkerSubRoute?.('queue'))}
                      className={`w-full flex items-center justify-between px-3 py-2.5 rounded-lg text-xs font-semibold ${workerSubRoute === 'queue' ? 'bg-[#F5F7FA] text-[#0F1B2A]' : 'text-[#44546A] hover:bg-[#F5F7FA] hover:text-[#0F1B2A]'}`}
                    >
                      <div className="flex items-center gap-2.5"><Wrench className="w-4 h-4 text-[#1F4FE0]" strokeWidth={1.75} /><span>Active Queue</span></div>
                    </button>
                    <button
                      onClick={() => handleNavigate(() => onNavigateWorkerSubRoute?.('completed'))}
                      className={`w-full flex items-center justify-between px-3 py-2.5 rounded-lg text-xs font-semibold ${workerSubRoute === 'completed' ? 'bg-[#F5F7FA] text-[#0F1B2A]' : 'text-[#44546A] hover:bg-[#F5F7FA] hover:text-[#0F1B2A]'}`}
                    >
                      <div className="flex items-center gap-2.5"><CheckCircle2 className="w-4 h-4 text-[#1F4FE0]" strokeWidth={1.75} /><span>Completed Jobs</span></div>
                    </button>
                    <button
                      onClick={() => handleNavigate(() => onNavigateWorkerSubRoute?.('profile'))}
                      className={`w-full flex items-center justify-between px-3 py-2.5 rounded-lg text-xs font-semibold ${workerSubRoute === 'profile' ? 'bg-[#F5F7FA] text-[#0F1B2A]' : 'text-[#44546A] hover:bg-[#F5F7FA] hover:text-[#0F1B2A]'}`}
                    >
                      <div className="flex items-center gap-2.5"><UserCheck className="w-4 h-4 text-[#1F4FE0]" strokeWidth={1.75} /><span>Crew Profile</span></div>
                    </button>
                  </div>
                ) : (
                  <div className="space-y-1">
                    <div className="px-3 pt-2 pb-1 text-[11px] font-bold text-[#7A8999] uppercase tracking-wider">Authorized Portals</div>
                    {visibleTabs.map((tab) => {
                      const isActive = activeTab === tab.key && !(tab.key === 'authority' && authoritySubRoute === 'profile');
                      return (
                        <button key={tab.key} onClick={() => handleNavigate(() => onTabChange(tab.key))} className={`w-full flex items-center justify-between px-3 py-2.5 rounded-lg text-xs font-semibold ${isActive ? 'bg-[#F5F7FA] text-[#0F1B2A]' : 'text-[#44546A] hover:bg-[#F5F7FA] hover:text-[#0F1B2A]'}`}>
                          <div className="flex items-center gap-2.5">{tab.icon}<span>{tab.label}</span></div>
                        </button>
                      );
                    })}
                    {user?.role === 'authority' && (
                      <button
                        onClick={() => handleNavigate(() => onNavigateAuthoritySubRoute?.('profile'))}
                        className={`w-full flex items-center justify-between px-3 py-2.5 rounded-lg text-xs font-semibold ${activeTab === 'authority' && authoritySubRoute === 'profile' ? 'bg-[#F5F7FA] text-[#0F1B2A]' : 'text-[#44546A] hover:bg-[#F5F7FA] hover:text-[#0F1B2A]'}`}
                      >
                        <div className="flex items-center gap-2.5">
                          <UserCheck className="w-4 h-4" strokeWidth={1.75} />
                          <span>Officer Profile</span>
                        </div>
                      </button>
                    )}
                  </div>
                )}
              </div>
              {/* User card in drawer */}
              <div className="p-3 border-t border-[#E3E8EE] bg-[#F5F7FA]/60 space-y-2 mt-auto">
                {user ? (
                  <>
                    <div className="flex items-center justify-between">
                      <div className="min-w-0 pr-2">
                        <p data-no-translate="true" className="text-xs font-bold text-[#0F1B2A] truncate">{user.name}</p>
                        <p data-user-content="true" className="text-[11px] text-[#5B6B7C] capitalize truncate">{user.role} {user.ward ? `• ${user.ward}` : ''}</p>
                      </div>
                      <span data-no-translate="true" className="font-mono text-[10px] px-1.5 py-0.5 rounded border border-[#DDE3EA] bg-white text-[#44546A] font-medium shrink-0">{user.badgeId}</span>
                    </div>
                    <button onClick={() => { logout(); onNavigateHome(); setIsDrawerOpen(false); }} className="w-full flex items-center justify-center py-1.5 rounded-md border border-[#CBD3DD] bg-white text-xs font-semibold text-[#C23B22] hover:bg-red-50 hover:border-red-200 transition-colors">
                      <LogOut className="w-3.5 h-3.5 mr-1" strokeWidth={1.75} /> Sign out
                    </button>
                  </>
                ) : (
                  <div className="flex items-center justify-between text-xs text-[#5B6B7C]"><span>Guest Viewer</span><span className="font-mono text-[11px] text-[#7A8999]">#IND-2026</span></div>
                )}
              </div>
            </aside>
          </div>
        )}

        {/* Content */}
        <main id="main-content" tabIndex={-1} className="min-w-0 flex-1 overflow-x-hidden overflow-y-auto p-4 pb-20 sm:p-6 md:p-8 md:pb-8">
          <div className="max-w-7xl mx-auto space-y-6">{renderContent()}</div>
        </main>
      </div>

      {/* Mobile bottom tab bar */}
      <nav data-ui-translate="true" className="md:hidden fixed inset-x-0 bottom-0 z-40 h-14 bg-white/95 backdrop-blur border-t border-[#E3E8EE] flex justify-around items-center">
        <button onClick={onNavigateHome} className="flex flex-col items-center text-[#5B6B7C] hover:text-[#0F1B2A]">
          <ArrowLeft className="w-5 h-5" strokeWidth={1.75} />
          <span className="text-xs">Home</span>
        </button>
        {user?.role === 'authority' ? (
          <>
            <button
              onClick={() => handleNavigate(() => onTabChange('authority'))}
              className={`flex flex-col items-center ${activeTab === 'authority' && authoritySubRoute !== 'profile' ? 'text-[#1F4FE0]' : 'text-[#5B6B7C] hover:text-[#0F1B2A]'}`}
            >
              <ShieldCheck className="w-5 h-5" strokeWidth={1.75} />
              <span className="text-xs">Authority</span>
            </button>
            <button
              onClick={() => handleNavigate(() => onTabChange('map'))}
              className={`flex flex-col items-center ${activeTab === 'map' ? 'text-[#1F4FE0]' : 'text-[#5B6B7C] hover:text-[#0F1B2A]'}`}
            >
              <MapPin className="w-5 h-5" strokeWidth={1.75} />
              <span className="text-xs">Hotspot Map</span>
            </button>
            <button
              onClick={() => handleNavigate(() => onNavigateAuthoritySubRoute?.('profile'))}
              className={`flex flex-col items-center ${activeTab === 'authority' && authoritySubRoute === 'profile' ? 'text-[#1F4FE0]' : 'text-[#5B6B7C] hover:text-[#0F1B2A]'}`}
            >
              <UserCheck className="w-5 h-5" strokeWidth={1.75} />
              <span className="text-xs">Profile</span>
            </button>
          </>
        ) : user?.role === 'worker' ? (
          <>
            <button
              onClick={() => handleNavigate(() => onNavigateWorkerSubRoute?.('queue'))}
              className={`flex flex-col items-center ${workerSubRoute === 'queue' ? 'text-[#1F4FE0]' : 'text-[#5B6B7C] hover:text-[#0F1B2A]'}`}
            >
              <Wrench className="w-5 h-5" strokeWidth={1.75} />
              <span className="text-xs">Active Queue</span>
            </button>
            <button
              onClick={() => handleNavigate(() => onNavigateWorkerSubRoute?.('completed'))}
              className={`flex flex-col items-center ${workerSubRoute === 'completed' ? 'text-[#1F4FE0]' : 'text-[#5B6B7C] hover:text-[#0F1B2A]'}`}
            >
              <CheckCircle2 className="w-5 h-5" strokeWidth={1.75} />
              <span className="text-xs">Completed</span>
            </button>
            <button
              onClick={() => handleNavigate(() => onNavigateWorkerSubRoute?.('profile'))}
              className={`flex flex-col items-center ${workerSubRoute === 'profile' ? 'text-[#1F4FE0]' : 'text-[#5B6B7C] hover:text-[#0F1B2A]'}`}
            >
              <UserCheck className="w-5 h-5" strokeWidth={1.75} />
              <span className="text-xs">Profile</span>
            </button>
          </>
        ) : (
          <>
            <button onClick={() => handleNavigate(() => onNavigateSubRoute?.('report'))} className="flex flex-col items-center text-[#5B6B7C] hover:text-[#0F1B2A]">
              <PlusCircle className="w-5 h-5" strokeWidth={1.75} />
              <span className="text-xs">Report</span>
            </button>
            <button onClick={() => handleNavigate(() => onNavigateSubRoute?.('submission'))} className="flex flex-col items-center text-[#5B6B7C] hover:text-[#0F1B2A]">
              <FileCheck2 className="w-5 h-5" strokeWidth={1.75} />
              <span className="text-xs">Submissions</span>
            </button>
            <button onClick={() => handleNavigate(() => onNavigateSubRoute?.('profile'))} className="flex flex-col items-center text-[#5B6B7C] hover:text-[#0F1B2A]">
              <UserCog className="w-5 h-5" strokeWidth={1.75} />
              <span className="text-xs">Profile</span>
            </button>
          </>
        )}
      </nav>
    </div>
  );
};
