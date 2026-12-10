import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import {
  CheckCircle2,
  Eye,
  EyeOff,
  User,
  ShieldCheck,
  Wrench,
  UserCog,
  X,
  ArrowRight,
} from 'lucide-react';
import { DEMO_ACCOUNTS, useAuth } from '../../context/AuthContext';
import { apiForgotPassword, apiResetPassword, USE_MOCK_API } from '../../services/api';
import type { UserRole } from '../../types/auth';

interface AuthModalProps {
  isOpen: boolean;
  onClose: () => void;
  targetPortal?: string | null;
  onSuccess?: () => void;
}

export const AuthModal: React.FC<AuthModalProps> = ({
  isOpen,
  onClose,
  targetPortal,
  onSuccess,
}) => {
  const { login, loginAsDemo, initiateCitizenRegistration, verifyCitizenRegistration } = useAuth();
  const navigate = useNavigate();
  const [tab, setTab] = useState<'signin' | 'signup'>('signin');
  const [isBusy, setIsBusy] = useState(false);
  const [resetStep, setResetStep] = useState<'request' | 'verify' | null>(null);
  const [resetEmail, setResetEmail] = useState('');
  const [resetOtp, setResetOtp] = useState('');
  const [resetPassword, setResetPassword] = useState('');
  const [showResetPassword, setShowResetPassword] = useState(false);
  const [resetError, setResetError] = useState('');
  const [resetMessage, setResetMessage] = useState('');
  const [authSuccessMessage, setAuthSuccessMessage] = useState('');

  // Sign In Form State & Errors
  const [signInEmail, setSignInEmail] = useState('');
  const [signInPassword, setSignInPassword] = useState('');
  const [showSignInPassword, setShowSignInPassword] = useState(false);
  const [signInErrors, setSignInErrors] = useState<{ email?: string; password?: string }>({});

  // Citizen Sign Up Form State & Errors
  const [signUpName, setSignUpName] = useState('');
  const [signUpEmail, setSignUpEmail] = useState('');
  const [signUpPassword, setSignUpPassword] = useState('');
  const [showSignUpPassword, setShowSignUpPassword] = useState(false);
  const [signUpPhone, setSignUpPhone] = useState('');
  const [signUpPincode, setSignUpPincode] = useState('');
  const [signUpLocation, setSignUpLocation] = useState<{ latitude: number; longitude: number } | null>(null);
  const [locationStatus, setLocationStatus] = useState('');
  const [dpdpConsent, setDpdpConsent] = useState(false);
  const [signUpStep, setSignUpStep] = useState<'details' | 'verify'>('details');
  const [signUpOtp, setSignUpOtp] = useState('');
  const [signUpError, setSignUpError] = useState('');
  const [signUpMessage, setSignUpMessage] = useState('');
  const [signUpErrors, setSignUpErrors] = useState<{ name?: string; email?: string; password?: string; phone?: string; pincode?: string; consent?: string }>({});
  const verifyLock = useRef(false);

  const reset = useCallback(() => {
    setTab('signin');
    setIsBusy(false);
    setResetStep(null);
    setResetEmail('');
    setResetOtp('');
    setResetPassword('');
    setShowResetPassword(false);
    setResetError('');
    setResetMessage('');
    setAuthSuccessMessage('');
    setSignInEmail('');
    setSignInPassword('');
    setShowSignInPassword(false);
    setSignInErrors({});
    setSignUpName('');
    setSignUpEmail('');
    setSignUpPassword('');
    setShowSignUpPassword(false);
    setSignUpPhone('');
    setSignUpPincode('');
    setSignUpLocation(null);
    setLocationStatus('');
    setDpdpConsent(false);
    setSignUpStep('details');
    setSignUpOtp('');
    setSignUpError('');
    setSignUpMessage('');
    setSignUpErrors({});
  }, []);

  useEffect(() => {
    reset();
  }, [isOpen, reset]);

  if (!isOpen) return null;

  const handleDemoLogin = (role: UserRole) => {
    if (!USE_MOCK_API) {
      const email = DEMO_ACCOUNTS[role]?.email;
      if (!email) return;
      setTab('signin');
      setSignInEmail(email);
      setSignInPassword(import.meta.env.VITE_DEMO_PASSWORD || '');
      setSignInErrors({});
      return;
    }
    try {
      loginAsDemo(role);
      onClose();
      if (onSuccess) onSuccess();
    } catch (err) {
      setSignInErrors({ email: err instanceof Error ? err.message : 'Demo sign-in is unavailable.' });
    }
  };

  const validateEmail = (val: string) => {
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(val);
  };

  const handleSignInSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const errors: { email?: string; password?: string } = {};

    if (!signInEmail.trim()) {
      errors.email = 'Please enter your email address.';
    } else if (!validateEmail(signInEmail.trim())) {
      errors.email = 'Please enter a valid email address.';
    }

    if (!signInPassword) {
      errors.password = 'Please enter your password.';
    }

    if (Object.keys(errors).length > 0) {
      setSignInErrors(errors);
      return;
    }

    setSignInErrors({});
    setIsBusy(true);
    try {
      await login(signInEmail.trim(), signInPassword);
      onClose();
      if (onSuccess) onSuccess();
    } catch (err) {
      setSignInErrors({ email: err instanceof Error ? err.message : 'Sign-in failed. Please try again.' });
    } finally {
      setIsBusy(false);
    }
  };

  const handleSignUpSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const errors: { name?: string; email?: string; password?: string; phone?: string; pincode?: string; consent?: string } = {};

    if (!signUpName.trim()) {
      errors.name = 'Please enter your full name.';
    }

    if (!signUpEmail.trim()) {
      errors.email = 'Please enter your email address.';
    } else if (!validateEmail(signUpEmail.trim())) {
      errors.email = 'Please enter a valid email address.';
    }

    if (!signUpPassword) {
      errors.password = 'Please create a password.';
    } else if (signUpPassword.length < 8 || !/[A-Za-z]/.test(signUpPassword) || !/[0-9]/.test(signUpPassword)) {
      errors.password = 'Use at least 8 characters with a letter and a number.';
    }

    if (!/^[6-9]\d{9}$/.test(signUpPhone)) errors.phone = 'Enter a valid 10-digit Indian mobile number.';
    if (!/^[1-9][0-9]{5}$/.test(signUpPincode)) errors.pincode = 'Enter a valid 6-digit Indian pincode.';
    if (!dpdpConsent) errors.consent = 'Consent is required to create a citizen account.';

    if (Object.keys(errors).length > 0) {
      setSignUpErrors(errors);
      return;
    }

    setSignUpErrors({});
    setSignUpError('');
    setIsBusy(true);
    try {
      await initiateCitizenRegistration({
        fullName: signUpName.trim(),
        email: signUpEmail.trim().toLowerCase(),
        password: signUpPassword,
        phone: signUpPhone,
        pincode: signUpPincode,
        ...(signUpLocation ? signUpLocation : {}),
        dpdpConsent: true,
      });
      setSignUpStep('verify');
      setSignUpOtp('');
      setSignUpMessage('A verification code has been sent to your email.');
    } catch (err) {
      setSignUpError(err instanceof Error ? err.message : 'Registration failed. Please try again.');
    } finally {
      setIsBusy(false);
    }
  };

  const handleVerifyRegistration = async (e: React.FormEvent) => {
    e.preventDefault();
    if (verifyLock.current || isBusy) return;
    if (!/^\d{6}$/.test(signUpOtp)) {
      setSignUpError('Enter the 6-digit verification code.');
      return;
    }
    verifyLock.current = true;
    setIsBusy(true);
    setSignUpError('');
    try {
      const verified = await verifyCitizenRegistration(signUpEmail.trim().toLowerCase(), signUpOtp);
      reset();
      onClose();
      if (onSuccess) onSuccess();
      navigate(verified.role === 'citizen' ? '/citizen/submission' : verified.role === 'worker' ? '/worker' : '/authority');
    } catch (err) {
      setSignUpError(err instanceof Error ? err.message : 'Verification failed. Check the code and try again.');
    } finally {
      verifyLock.current = false;
      setIsBusy(false);
    }
  };

  const handleResendRegistrationOtp = async () => {
    setIsBusy(true);
    setSignUpError('');
    try {
      await initiateCitizenRegistration({
        fullName: signUpName.trim(),
        email: signUpEmail.trim().toLowerCase(),
        password: signUpPassword,
        phone: signUpPhone,
        pincode: signUpPincode,
        ...(signUpLocation ? signUpLocation : {}),
        dpdpConsent: true,
      });
      setSignUpOtp('');
      setSignUpMessage('A new verification code has been sent to your email.');
    } catch (err) {
      setSignUpError(err instanceof Error ? err.message : 'Could not resend the code. Please try again.');
    } finally {
      setIsBusy(false);
    }
  };

  const handleUseLiveLocation = () => {
    if (!navigator.geolocation) {
      setLocationStatus('Location is unavailable in this browser. You can continue without it.');
      return;
    }
    setLocationStatus('Getting your location…');
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        setSignUpLocation({ latitude: coords.latitude, longitude: coords.longitude });
        setLocationStatus('One-time registration location captured.');
      },
      () => {
        setSignUpLocation(null);
        setLocationStatus('Location not shared. You can continue without it.');
      },
      { enableHighAccuracy: true, timeout: 10_000, maximumAge: 0 },
    );
  };

  const handleForgotPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validateEmail(resetEmail.trim())) {
      setResetError('Please enter a valid email address.');
      return;
    }
    setResetError('');
    setIsBusy(true);
    try {
      const email = resetEmail.trim().toLowerCase();
      await apiForgotPassword(email);
      setResetEmail(email);
      setResetMessage('If an account exists for that email, a 6-digit verification code has been sent.');
      setResetStep('verify');
    } catch (err) {
      setResetError(err instanceof Error ? err.message : 'Could not send the code. Please try again.');
    } finally {
      setIsBusy(false);
    }
  };

  const handleResendCode = async () => {
    setResetError('');
    setIsBusy(true);
    try {
      await apiForgotPassword(resetEmail);
      setResetMessage('If an account exists for that email, a new 6-digit verification code has been sent.');
    } catch (err) {
      setResetError(err instanceof Error ? err.message : 'Could not resend the code. Please try again.');
    } finally {
      setIsBusy(false);
    }
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!/^\d{6}$/.test(resetOtp)) {
      setResetError('Enter the 6-digit verification code.');
      return;
    }
    if (resetPassword.length < 8 || !/[A-Za-z]/.test(resetPassword) || !/[0-9]/.test(resetPassword)) {
      setResetError('Use at least 8 characters with a letter and a number.');
      return;
    }
    setResetError('');
    setIsBusy(true);
    try {
      await apiResetPassword(resetEmail, resetOtp, resetPassword);
      setSignInEmail(resetEmail);
      setSignInPassword('');
      setResetStep(null);
      setResetOtp('');
      setResetPassword('');
      setAuthSuccessMessage('Password reset successfully. Sign in with your new password.');
    } catch (err) {
      setResetError(err instanceof Error ? err.message : 'Could not reset password. Check the code and try again.');
    } finally {
      setIsBusy(false);
    }
  };

  const getPortalRequirementNote = () => {
    if (!targetPortal) return null;
    if (targetPortal === 'authority' || targetPortal === 'map') {
      return {
        role: 'Municipal Officer',
        text: 'Sign in as a Municipal Officer to access the Command Center and GIS Hotspot Map.',
        recommendedRole: 'authority' as UserRole,
      };
    }
    if (targetPortal === 'worker') {
      return {
        role: 'Field Repair Crew',
        text: 'Sign in as Field Crew to access the mobile work dispatch queue.',
        recommendedRole: 'worker' as UserRole,
      };
    }
    return {
      role: 'Citizen',
      text: 'Sign in to file reports with instant AI defect triage and track status.',
      recommendedRole: 'citizen' as UserRole,
    };
  };

  const requirement = getPortalRequirementNote();

  const evaluatorAccounts = [
    {
      role: 'citizen' as UserRole,
      label: 'Citizen',
      sub: 'Public issue reporting & tracking',
      badge: 'CIT-1042',
      icon: <User className="w-4 h-4 text-[#1F4FE0]" />,
    },
    {
      role: 'authority' as UserRole,
      label: 'Municipal Officer',
      sub: 'HITL triage & SLA governance',
      badge: 'MC-OFF-08',
      icon: <ShieldCheck className="w-4 h-4 text-[#1F4FE0]" />,
    },
    {
      role: 'worker' as UserRole,
      label: 'Field Crew',
      sub: 'Repair dispatch & verification',
      badge: 'CREW-04',
      icon: <Wrench className="w-4 h-4 text-[#1F4FE0]" />,
    },
    {
      role: 'admin' as UserRole,
      label: 'Admin',
      sub: 'Staff and role administration',
      badge: 'ADM-01',
      icon: <UserCog className="w-4 h-4 text-[#1F4FE0]" />,
    },
  ];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#0F1B2A]/45 backdrop-blur-xs">
      {/* Modal Container: Split-Pane Architectural Layout */}
      <div
        data-ui-translate="true"
        className="w-full max-w-[820px] overflow-hidden rounded-2xl border border-[#DDE3EA] bg-white shadow-2xl transition-all"
        role="dialog"
        aria-modal="true"
      >
        <div className="grid grid-cols-1 md:grid-cols-12 min-h-[500px]">
          {/* Left Context Panel (Desktop) */}
          <div className="hidden md:flex md:col-span-5 flex-col justify-between bg-[#F5F7FA] border-r border-[#E3E8EE] p-7">
            {/* Top branding */}
            <div className="space-y-3">
              <div className="flex items-center gap-2.5">

                <span className="text-lg font-semibold tracking-tight text-[#0F1B2A]">
                  CityPulse
                </span>
              </div>
              <h3 className="text-lg font-bold tracking-tight text-[#0F1B2A] leading-snug pt-1">
                Civic intelligence, built for accountability.
              </h3>
            </div>

            {/* Middle value props */}
            <div className="space-y-3.5 my-6">
              <div className="flex items-start gap-2.5">
                <CheckCircle2 className="w-4 h-4 text-[#1F4FE0] shrink-0 mt-0.5" />
                <span className="text-xs text-[#44546A] leading-relaxed">
                  Instant AI triage from a single photo
                </span>
              </div>
              <div className="flex items-start gap-2.5">
                <CheckCircle2 className="w-4 h-4 text-[#1F4FE0] shrink-0 mt-0.5" />
                <span className="text-xs text-[#44546A] leading-relaxed">
                  Automatic GPS & ward detection on report
                </span>
              </div>
              <div className="flex items-start gap-2.5">
                <CheckCircle2 className="w-4 h-4 text-[#1F4FE0] shrink-0 mt-0.5" />
                <span className="text-xs text-[#44546A] leading-relaxed">
                  DPDP Act 2023 privacy & metadata stripping
                </span>
              </div>
            </div>

            {/* Bottom: Evaluator Quick Access (1-Click) */}
            <div className="border-t border-[#DDE3EA] pt-4 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold uppercase tracking-wider text-[#5B6B7C]">
                  {USE_MOCK_API ? 'Evaluator Quick Access' : 'Seeded account email'}
                </span>
                <span className="cp-mono text-[10px] text-[#1E9E6A] font-medium">{USE_MOCK_API ? '1-Click' : 'EMAIL'}</span>
              </div>

              <div className="space-y-1.5">
                {evaluatorAccounts.map((item) => (
                  <button
                    key={item.role}
                    type="button"
                    onClick={() => handleDemoLogin(item.role)}
                    className="w-full flex items-center justify-between rounded-lg border border-[#E3E8EE] bg-white p-2 text-left transition-all hover:border-[#1F4FE0] hover:bg-[#F9FAFC] cursor-pointer group"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-[#F5F7FA] border border-[#E3E8EE]">
                        {item.icon}
                      </div>
                      <div className="min-w-0 pr-1">
                        <p className="text-xs font-semibold text-[#0F1B2A] truncate">
                          {item.label}
                        </p>
                        <p className="text-[10px] text-[#7A8999] truncate">{USE_MOCK_API ? item.sub : import.meta.env.VITE_DEMO_PASSWORD ? 'Fill demo credentials' : 'Fill seeded email'}</p>
                      </div>
                    </div>
                    <span className="cp-mono text-[10px] text-[#5B6B7C] group-hover:text-[#1F4FE0] font-medium shrink-0">
                      {DEMO_ACCOUNTS[item.role]?.badgeId || item.badge}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Right Form Panel */}
          <div className="md:col-span-7 bg-white p-6 sm:p-8 flex flex-col justify-between max-h-[85vh] overflow-y-auto">
            <div>
              {/* Header with Title and Close Button */}
              <div className="flex items-start justify-between pb-4">
                <div>
                  <h2 className="text-lg font-bold text-[#0F1B2A]">{resetStep ? 'Reset your password' : signUpStep === 'verify' && tab === 'signup' ? 'Verify your email' : 'Welcome to CityPulse'}</h2>
                  <p className="text-xs text-[#5B6B7C] mt-0.5">
                    {resetStep ? 'Verify your email to choose a new password' : signUpStep === 'verify' && tab === 'signup' ? 'Enter the code to create your citizen account' : tab === 'signin'
                      ? 'Sign in to access your municipal workspace'
                      : 'Create your citizen account in seconds'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={onClose}
                  className="flex h-8 w-8 items-center justify-center rounded-lg text-[#5B6B7C] hover:bg-[#F5F7FA] hover:text-[#0F1B2A] transition-colors cursor-pointer"
                  aria-label="Close modal"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Target Portal Banner if directed */}
              {!resetStep && requirement && (
                <div className="mb-4 rounded-lg border border-[#E3E8EE] bg-[#F5F7FA] p-3 text-xs text-[#44546A]">
                  <p className="font-semibold text-[#0F1B2A]">
                    {requirement.role} Access Required
                  </p>
                  <p className="mt-0.5 leading-relaxed text-[#5B6B7C]">{requirement.text}</p>
                </div>
              )}

              {/* Mobile Quick Evaluator Buttons (< md only) */}
              {!resetStep && !(tab === 'signup' && signUpStep === 'verify') && <div className="block md:hidden mb-4 p-3 rounded-xl border border-[#E3E8EE] bg-[#F5F7FA] space-y-2">
                <span className="text-[10px] font-bold uppercase tracking-wider text-[#5B6B7C] block">
                  {USE_MOCK_API ? 'Quick Demo Access (1-Click)' : 'Fill a seeded demo email'}
                </span>
                <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
                  <button
                    type="button"
                    onClick={() => handleDemoLogin('citizen')}
                    className="rounded-lg border border-[#E3E8EE] bg-white py-1.5 text-center text-xs font-semibold text-[#0F1B2A] hover:border-[#1F4FE0]"
                  >
                    Citizen
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDemoLogin('authority')}
                    className="rounded-lg border border-[#E3E8EE] bg-white py-1.5 text-center text-xs font-semibold text-[#0F1B2A] hover:border-[#1F4FE0]"
                  >
                    Officer
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDemoLogin('worker')}
                    className="rounded-lg border border-[#E3E8EE] bg-white py-1.5 text-center text-xs font-semibold text-[#0F1B2A] hover:border-[#1F4FE0]"
                  >
                    Crew
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDemoLogin('admin')}
                    className="rounded-lg border border-[#E3E8EE] bg-white py-1.5 text-center text-xs font-semibold text-[#0F1B2A] hover:border-[#1F4FE0]"
                  >
                    Admin
                  </button>
                </div>
              </div>}

              {/* Framer Motion Sliding Mode Switcher */}
              {!resetStep && !(tab === 'signup' && signUpStep === 'verify') && <div className="relative flex rounded-lg border border-[#E3E8EE] bg-[#F5F7FA] p-1 mb-5">
                <button
                  type="button"
                  onClick={() => {
                    setTab('signin');
                    setSignInErrors({});
                    setSignUpErrors({});
                  }}
                  className={`relative flex-1 py-1.5 text-xs font-semibold transition-colors cursor-pointer text-center z-10 ${tab === 'signin' ? 'text-[#0F1B2A]' : 'text-[#5B6B7C] hover:text-[#0F1B2A]'
                    }`}
                >
                  {tab === 'signin' && (
                    <motion.span
                      layoutId="auth-tab-pill"
                      transition={{ type: 'spring', stiffness: 460, damping: 34 }}
                      className="absolute inset-0 rounded-md bg-white border border-[#E3E8EE] shadow-xs"
                    />
                  )}
                  <span className="relative z-10">Sign in</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setTab('signup');
                    setSignInErrors({});
                    setSignUpErrors({});
                  }}
                  className={`relative flex-1 py-1.5 text-xs font-semibold transition-colors cursor-pointer text-center z-10 ${tab === 'signup' ? 'text-[#0F1B2A]' : 'text-[#5B6B7C] hover:text-[#0F1B2A]'
                    }`}
                >
                  {tab === 'signup' && (
                    <motion.span
                      layoutId="auth-tab-pill"
                      transition={{ type: 'spring', stiffness: 460, damping: 34 }}
                      className="absolute inset-0 rounded-md bg-white border border-[#E3E8EE] shadow-xs"
                    />
                  )}
                  <span className="relative z-10">New Citizen</span>
                </button>
              </div>}

              {authSuccessMessage && !resetStep && (
                <p role="status" className="mb-4 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-800">{authSuccessMessage}</p>
              )}

              {/* Form Panels with AnimatePresence */}
              <AnimatePresence mode="wait">
                {resetStep === 'request' ? (
                  <motion.form key="forgot-form" noValidate onSubmit={handleForgotPassword} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} transition={{ duration: 0.18 }} className="space-y-4">
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-[#0F1B2A]">Email Address</label>
                      <input type="email" value={resetEmail} onChange={(e) => setResetEmail(e.target.value)} autoComplete="email" className="w-full rounded-lg border border-[#CBD3DD] px-3 py-2 text-sm text-[#0F1B2A] focus:border-[#1F4FE0] focus:outline-none focus:ring-1 focus:ring-[#1F4FE0]" placeholder="name@example.com" />
                    </div>
                    {resetError && <p role="alert" className="text-xs text-[#C23B22]">{resetError}</p>}
                    <button type="submit" disabled={isBusy} className="w-full rounded-lg bg-[#1F4FE0] py-2.5 text-sm font-semibold text-white hover:bg-[#1840B8] disabled:opacity-60">{isBusy ? 'Sending…' : 'Send 6-digit OTP'}</button>
                    <button type="button" onClick={() => { setResetStep(null); setResetError(''); }} className="w-full text-xs font-semibold text-[#1F4FE0] hover:underline">Back to Sign in</button>
                  </motion.form>
                ) : resetStep === 'verify' ? (
                  <motion.form key="reset-form" noValidate onSubmit={handleResetPassword} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} transition={{ duration: 0.18 }} className="space-y-4">
                    <p className="text-xs text-[#5B6B7C]">Enter the 6-digit code sent to <strong className="text-[#0F1B2A]">{resetEmail}</strong>.</p>
                    {resetMessage && <p role="status" className="text-xs text-emerald-700">{resetMessage}</p>}
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-[#0F1B2A]">6-digit OTP</label>
                      <input inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={resetOtp} onChange={(e) => setResetOtp(e.target.value.replace(/\D/g, '').slice(0, 6))} className="cp-mono w-full rounded-lg border border-[#CBD3DD] px-3 py-2 text-sm tracking-[0.3em] text-[#0F1B2A] focus:border-[#1F4FE0] focus:outline-none focus:ring-1 focus:ring-[#1F4FE0]" placeholder="000000" />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-[#0F1B2A]">New Password</label>
                      <div className="relative">
                        <input type={showResetPassword ? 'text' : 'password'} autoComplete="new-password" value={resetPassword} onChange={(e) => setResetPassword(e.target.value)} className="w-full rounded-lg border border-[#CBD3DD] px-3 py-2 pr-10 text-sm text-[#0F1B2A] focus:border-[#1F4FE0] focus:outline-none focus:ring-1 focus:ring-[#1F4FE0]" placeholder="At least 8 characters" />
                        <button type="button" onClick={() => setShowResetPassword((v) => !v)} aria-label={showResetPassword ? 'Hide password' : 'Show password'} className="absolute right-3 top-1/2 -translate-y-1/2 text-[#7A8999]">{showResetPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}</button>
                      </div>
                      <p className="mt-1 text-[10px] text-[#7A8999]">Use at least 8 characters, including a letter and a number.</p>
                    </div>
                    {resetError && <p role="alert" className="text-xs text-[#C23B22]">{resetError}</p>}
                    <button type="submit" disabled={isBusy} className="w-full rounded-lg bg-[#1F4FE0] py-2.5 text-sm font-semibold text-white hover:bg-[#1840B8] disabled:opacity-60">{isBusy ? 'Resetting…' : 'Reset Password'}</button>
                    <div className="flex items-center justify-between text-xs">
                      <button type="button" onClick={handleResendCode} disabled={isBusy} className="font-semibold text-[#1F4FE0] hover:underline disabled:opacity-60">Resend code</button>
                      <button type="button" onClick={() => { setResetStep('request'); setResetError(''); }} className="text-[#5B6B7C] hover:text-[#0F1B2A]">Change email</button>
                    </div>
                  </motion.form>
                ) : tab === 'signin' ? (
                  <motion.form
                    key="signin-form"
                    noValidate
                    onSubmit={handleSignInSubmit}
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -8 }}
                    transition={{ duration: 0.18 }}
                    className="space-y-4"
                  >
                    <div>
                      <label className="block text-xs font-semibold text-[#0F1B2A] mb-1">
                        Email Address
                      </label>
                      <input
                        type="email"
                        value={signInEmail}
                        onChange={(e) => {
                          setSignInEmail(e.target.value);
                          if (signInErrors.email) setSignInErrors((prev) => ({ ...prev, email: undefined }));
                        }}
                        placeholder="name@mc-citypulse.gov.in or citizen@gmail.com"
                        className={`w-full rounded-lg border px-3 py-2 text-sm text-[#0F1B2A] placeholder:text-[#8795A5] transition-colors focus:outline-none ${signInErrors.email
                          ? 'border-[#C23B22] focus:border-[#C23B22] focus:ring-1 focus:ring-[#C23B22]'
                          : 'border-[#CBD3DD] focus:border-[#1F4FE0] focus:ring-1 focus:ring-[#1F4FE0]'
                          }`}
                      />
                      {signInErrors.email && (
                        <p data-user-content="true" role="alert" aria-live="polite" className="text-xs text-[#C23B22] mt-1.5">{signInErrors.email}</p>
                      )}
                    </div>

                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <label className="block text-xs font-semibold text-[#0F1B2A]">Password</label>
                        <button type="button" onClick={() => { setResetEmail(signInEmail); setResetStep('request'); setResetError(''); setResetMessage(''); setAuthSuccessMessage(''); }} className="text-[11px] font-semibold text-[#1F4FE0] hover:underline">Forgot password?</button>
                      </div>
                      <div className="relative">
                        <input
                          type={showSignInPassword ? 'text' : 'password'}
                          autoComplete="current-password"
                          value={signInPassword}
                          onChange={(e) => {
                            setSignInPassword(e.target.value);
                            if (signInErrors.password) setSignInErrors((prev) => ({ ...prev, password: undefined }));
                          }}
                          placeholder="••••••••"
                          className={`w-full rounded-lg border px-3 py-2 pr-10 text-sm text-[#0F1B2A] placeholder:text-[#8795A5] transition-colors focus:outline-none ${signInErrors.password
                            ? 'border-[#C23B22] focus:border-[#C23B22] focus:ring-1 focus:ring-[#C23B22]'
                            : 'border-[#CBD3DD] focus:border-[#1F4FE0] focus:ring-1 focus:ring-[#1F4FE0]'
                            }`}
                        />
                        <button
                          type="button"
                          onClick={() => setShowSignInPassword(!showSignInPassword)}
                          className="absolute right-3 top-1/2 -translate-y-1/2 text-[#7A8999] hover:text-[#0F1B2A] transition-colors"
                          aria-label={showSignInPassword ? 'Hide password' : 'Show password'}
                        >
                          {showSignInPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                        </button>
                      </div>
                      {signInErrors.password && (
                        <p data-user-content="true" role="alert" aria-live="polite" className="text-xs text-[#C23B22] mt-1.5">{signInErrors.password}</p>
                      )}
                    </div>

                    <button
                      type="submit"
                      disabled={isBusy}
                      className="w-full flex items-center justify-center gap-2 rounded-lg bg-[#1F4FE0] py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#1840B8] active:bg-[#14338F] cursor-pointer mt-1"
                    >
                      <span>{isBusy ? 'Signing in…' : 'Sign in to workspace'}</span>
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  </motion.form>
                ) : signUpStep === 'verify' ? (
                  <motion.form key="signup-verify-form" noValidate onSubmit={handleVerifyRegistration} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} transition={{ duration: 0.18 }} className="space-y-4">
                    <p className="text-xs leading-relaxed text-[#5B6B7C]">A 6-digit verification code was sent to <strong className="text-[#0F1B2A]">{signUpEmail.trim().toLowerCase()}</strong>.</p>
                    {signUpMessage && <p role="status" className="text-xs text-emerald-700">{signUpMessage}</p>}
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-[#0F1B2A]">Email verification code</label>
                      <input autoComplete="one-time-code" inputMode="numeric" maxLength={6} value={signUpOtp} onChange={(e) => setSignUpOtp(e.target.value.replace(/\D/g, '').slice(0, 6))} className="cp-mono w-full rounded-lg border border-[#CBD3DD] px-3 py-2 text-sm tracking-[0.3em] text-[#0F1B2A] focus:border-[#1F4FE0] focus:outline-none focus:ring-1 focus:ring-[#1F4FE0]" placeholder="000000" />
                    </div>
                    {signUpError && <p role="alert" className="text-xs text-[#C23B22]">{signUpError}</p>}
                    <button type="submit" disabled={isBusy || verifyLock.current} className="w-full rounded-lg bg-[#1F4FE0] py-2.5 text-sm font-semibold text-white hover:bg-[#1840B8] disabled:cursor-not-allowed disabled:opacity-60">{isBusy ? 'Verifying…' : 'Verify & Create Account'}</button>
                    <div className="flex items-center justify-between text-xs">
                      <button type="button" onClick={handleResendRegistrationOtp} disabled={isBusy} className="font-semibold text-[#1F4FE0] hover:underline disabled:opacity-60">Resend OTP</button>
                      <button type="button" onClick={() => { setSignUpStep('details'); setSignUpError(''); }} className="text-[#5B6B7C] hover:text-[#0F1B2A]">Edit details</button>
                    </div>
                  </motion.form>
                ) : (
                  <motion.form
                    key="signup-form"
                    noValidate
                    onSubmit={handleSignUpSubmit}
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -8 }}
                    transition={{ duration: 0.18 }}
                    className="space-y-3.5"
                  >
                    <div>
                      <label className="block text-xs font-semibold text-[#0F1B2A] mb-1">
                        Full Name
                      </label>
                      <input
                        type="text"
                        value={signUpName}
                        onChange={(e) => {
                          setSignUpName(e.target.value);
                          if (signUpErrors.name) setSignUpErrors((prev) => ({ ...prev, name: undefined }));
                        }}
                        placeholder="Arjun Sharma"
                        className={`w-full rounded-lg border px-3 py-2 text-sm text-[#0F1B2A] placeholder:text-[#8795A5] transition-colors focus:outline-none ${signUpErrors.name
                          ? 'border-[#C23B22] focus:border-[#C23B22] focus:ring-1 focus:ring-[#C23B22]'
                          : 'border-[#CBD3DD] focus:border-[#1F4FE0] focus:ring-1 focus:ring-[#1F4FE0]'
                          }`}
                      />
                      {signUpErrors.name && (
                        <p data-user-content="true" role="alert" aria-live="polite" className="text-xs text-[#C23B22] mt-1.5">{signUpErrors.name}</p>
                      )}
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-[#0F1B2A] mb-1">
                        Email Address
                      </label>
                      <input
                        type="email"
                        value={signUpEmail}
                        onChange={(e) => {
                          setSignUpEmail(e.target.value);
                          if (signUpErrors.email) setSignUpErrors((prev) => ({ ...prev, email: undefined }));
                        }}
                        placeholder="arjun.sharma@gmail.com"
                        className={`w-full rounded-lg border px-3 py-2 text-sm text-[#0F1B2A] placeholder:text-[#8795A5] transition-colors focus:outline-none ${signUpErrors.email
                          ? 'border-[#C23B22] focus:border-[#C23B22] focus:ring-1 focus:ring-[#C23B22]'
                          : 'border-[#CBD3DD] focus:border-[#1F4FE0] focus:ring-1 focus:ring-[#1F4FE0]'
                          }`}
                      />
                      {signUpErrors.email && (
                        <p data-user-content="true" role="alert" aria-live="polite" className="text-xs text-[#C23B22] mt-1.5">{signUpErrors.email}</p>
                      )}
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-[#0F1B2A] mb-1">
                        Create Password
                      </label>
                      <div className="relative">
                        <input
                          type={showSignUpPassword ? 'text' : 'password'}
                          autoComplete="new-password"
                          value={signUpPassword}
                          onChange={(e) => {
                            setSignUpPassword(e.target.value);
                            if (signUpErrors.password) setSignUpErrors((prev) => ({ ...prev, password: undefined }));
                          }}
                          placeholder="At least 8 characters with a letter and a number"
                          className={`w-full rounded-lg border px-3 py-2 pr-10 text-sm text-[#0F1B2A] placeholder:text-[#8795A5] transition-colors focus:outline-none ${signUpErrors.password
                            ? 'border-[#C23B22] focus:border-[#C23B22] focus:ring-1 focus:ring-[#C23B22]'
                            : 'border-[#CBD3DD] focus:border-[#1F4FE0] focus:ring-1 focus:ring-[#1F4FE0]'
                            }`}
                        />
                        <button
                          type="button"
                          onClick={() => setShowSignUpPassword(!showSignUpPassword)}
                          className="absolute right-3 top-1/2 -translate-y-1/2 text-[#7A8999] hover:text-[#0F1B2A] transition-colors"
                          aria-label={showSignUpPassword ? 'Hide password' : 'Show password'}
                        >
                          {showSignUpPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                        </button>
                      </div>
                      {signUpErrors.password && (
                        <p data-user-content="true" role="alert" aria-live="polite" className="text-xs text-[#C23B22] mt-1.5">{signUpErrors.password}</p>
                      )}
                    </div>

                    <div>
                      <label className="mb-1 block text-xs font-semibold text-[#0F1B2A]">Mobile Number</label>
                      <div className="flex overflow-hidden rounded-lg border border-[#CBD3DD] focus-within:border-[#1F4FE0] focus-within:ring-1 focus-within:ring-[#1F4FE0]">
                        <span className="flex items-center border-r border-[#E3E8EE] bg-[#F5F7FA] px-3 text-sm font-semibold text-[#44546A]">+91</span>
                        <input type="tel" inputMode="numeric" autoComplete="tel-national" maxLength={10} value={signUpPhone} onChange={(e) => { setSignUpPhone(e.target.value.replace(/\D/g, '').slice(0, 10)); if (signUpErrors.phone) setSignUpErrors((prev) => ({ ...prev, phone: undefined })); }} placeholder="9876543210" className="min-w-0 flex-1 px-3 py-2 text-sm text-[#0F1B2A] outline-none" />
                      </div>
                      {signUpErrors.phone && <p role="alert" className="mt-1.5 text-xs text-[#C23B22]">{signUpErrors.phone}</p>}
                    </div>

                    <div>
                      <label className="mb-1 block text-xs font-semibold text-[#0F1B2A]">6-digit Pincode</label>
                      <input type="text" inputMode="numeric" autoComplete="postal-code" maxLength={6} value={signUpPincode} onChange={(e) => { setSignUpPincode(e.target.value.replace(/\D/g, '').slice(0, 6)); if (signUpErrors.pincode) setSignUpErrors((prev) => ({ ...prev, pincode: undefined })); }} placeholder="141002" className="w-full rounded-lg border border-[#CBD3DD] px-3 py-2 text-sm text-[#0F1B2A] focus:border-[#1F4FE0] focus:outline-none focus:ring-1 focus:ring-[#1F4FE0]" />
                      {signUpErrors.pincode && <p role="alert" className="mt-1.5 text-xs text-[#C23B22]">{signUpErrors.pincode}</p>}
                    </div>

                    <div className="rounded-lg border border-[#E3E8EE] bg-[#F9FAFC] p-3">
                      <button type="button" onClick={handleUseLiveLocation} className="text-xs font-semibold text-[#1F4FE0] hover:underline">Use Live Location</button>
                      <p role="status" className="mt-1 text-[11px] text-[#5B6B7C]">{locationStatus || 'Optional. Shares your location once for registration only.'}</p>
                      {signUpLocation && <p className="cp-mono mt-1 text-[10px] text-[#7A8999]">{signUpLocation.latitude.toFixed(5)}, {signUpLocation.longitude.toFixed(5)}</p>}
                    </div>

                    <div className="rounded-lg border border-[#E3E8EE] p-3">
                      <label className="flex cursor-pointer items-start gap-2.5 text-[11px] leading-relaxed text-[#44546A]">
                        <input type="checkbox" checked={dpdpConsent} onChange={(e) => { setDpdpConsent(e.target.checked); if (e.target.checked) setSignUpErrors((prev) => ({ ...prev, consent: undefined })); }} className="mt-0.5 h-4 w-4 shrink-0 accent-[#1F4FE0]" />
                        <span><strong className="mb-0.5 block text-xs text-[#0F1B2A]">DPDP Act 2023 Consent</strong>“I consent to CityPulse storing my name, phone, email, and one-time location/pincode for civic grievance resolution in accordance with the DPDP Act 2023.” <Link to="/privacy-policy" onClick={onClose} className="font-semibold text-[#1F4FE0] underline">Privacy Policy</Link></span>
                      </label>
                      {signUpErrors.consent && <p role="alert" className="mt-1.5 text-xs text-[#C23B22]">{signUpErrors.consent}</p>}
                    </div>

                    {signUpError && <p role="alert" className="text-xs text-[#C23B22]">{signUpError}</p>}
                    <button type="submit" disabled={isBusy || !dpdpConsent} className="mt-1 flex w-full items-center justify-center gap-2 rounded-lg bg-[#1F4FE0] py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#1840B8] active:bg-[#14338F] disabled:cursor-not-allowed disabled:opacity-50">
                      <span>{isBusy ? 'Sending…' : 'Send Verification OTP'}</span>
                      <ArrowRight className="h-4 w-4" />
                    </button>
                  </motion.form>
                )}
              </AnimatePresence>
            </div>

            {/* Bottom note */}
            <p className="text-[11px] text-[#7A8999] text-center pt-4 border-t border-[#E3E8EE] mt-6">
              DPDP Act 2023 Compliant • Automatic EXIF metadata anonymization
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};
