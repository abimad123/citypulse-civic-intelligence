import React, { createContext, useContext, useState, useEffect } from 'react';
import type { AuthUser, UserRole, CitizenPreferences } from '../types/auth';
import { apiInitiateRegistration, apiLogin, apiRegister, apiVerifyRegistration, apiMe, apiUpdateProfile, apiLogout, saveTokens, USE_MOCK_API, type ApiUser, type ProfileInput, type RegistrationInput } from '../services/api';

export const DEMO_ACCOUNTS: Partial<Record<UserRole, AuthUser>> = {
  citizen: {
    id: 'usr-cit-1042',
    name: 'Arjun Sharma',
    email: 'arjun.sharma@example.com',
    role: 'citizen',
    badgeId: 'CIT-1042',
    ward: 'Model Town',
    phone: '9876543210',
    preferences: {
      phone: '9876543210',
      allowCallVerification: true,
      preferredLanguage: 'English',
      state: 'Punjab',
      district: 'Ludhiana',
      city: 'Ludhiana Municipal Corporation',
      ward: 'Model Town',
      pincode: '141002',
      landmark: 'Near Gol Market Chowk, opposite SBI branch',
      autoStripMetadata: true,
      smsWhatsappAlerts: true,
      anonymousLeaderboard: false,
    },
  },
  authority: {
    id: 'usr-auth-08',
    name: 'Harpreet Singh',
    email: 'commissioner@citypulse-demo.example.com',
    role: 'authority',
    badgeId: 'MC-OFF-08',
    department: 'Roads & Public Works',
    ward: 'All Wards',
    phone: '9814012345',
  },
  worker: {
    id: 'usr-wrk-04',
    name: 'Rajesh Kumar',
    email: 'rajesh.crew4@citypulse-demo.example.com',
    role: 'worker',
    badgeId: 'CREW-RD-04',
    department: 'Roads & Public Works • Crew #4',
    ward: 'Model Town & Sarabha Nagar',
    phone: '9815098765',
  },
  admin: {
    id: 'usr-admin-01',
    name: 'CityPulse Admin',
    email: 'admin@citypulse-demo.example.com',
    role: 'admin',
    badgeId: 'ADM-01',
    ward: 'All Wards',
  },
};

const fromApi = (u: ApiUser): AuthUser => ({
  ...u,
  role: u.role,
  ulb: u.ulb || u.jurisdictions?.find((j) => j.municipality)?.municipality || u.preferences?.city,
  jurisdictions: u.jurisdictions || [],
});

interface AuthContextType {
  user: AuthUser | null;
  login: (email: string, password: string, role?: UserRole) => Promise<boolean>;
  loginAsDemo: (role: UserRole) => void;
  registerCitizen: (name: string, email: string, password: string, ward?: string) => Promise<void>;
  initiateCitizenRegistration: (input: RegistrationInput) => Promise<void>;
  verifyCitizenRegistration: (email: string, otp: string) => Promise<AuthUser>;
  updateUserPreferences: (prefs: Partial<CitizenPreferences>, extraInfo?: Partial<AuthUser>) => void;
  updateProfile: (input: ProfileInput) => Promise<void>;
  logout: () => void;
  canAccessPortal: (portalId: string) => boolean;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

const STORAGE_KEY = 'citypulse_auth_user';

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<AuthUser | null>(() => {
    if (!USE_MOCK_API) return null;
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      return saved ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  });

  useEffect(() => {
    if (USE_MOCK_API) return;
    if (!localStorage.getItem('citypulse_access_token')) {
      localStorage.removeItem(STORAGE_KEY);
      setUser(null);
      return;
    }
    apiMe().then((u) => setUser(fromApi(u))).catch(() => {
      saveTokens(null);
      localStorage.removeItem(STORAGE_KEY);
      setUser(null);
    });
  }, []);

  useEffect(() => {
    try {
      if (user) {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(user));
      } else {
        localStorage.removeItem(STORAGE_KEY);
      }
    } catch {
      // LocalStorage access safe fallback
    }
  }, [user]);

  const loginAsDemo = (role: UserRole) => {
    if (!USE_MOCK_API) throw new Error('Quick demo sign-in is available only in mock mode. Use the seeded account email and password in live mode.');
    const demo = DEMO_ACCOUNTS[role];
    if (!demo) throw new Error('No local demo account is configured for this role.');
    setUser(demo);
  };

  const login = async (email: string, password: string, roleFallback: UserRole = 'citizen') => {
    if (!USE_MOCK_API) {
      const next = await apiLogin(email, password);
      setUser(fromApi(next));
      return true;
    }
    // Check if matches any demo account
    const matchedRole = (Object.keys(DEMO_ACCOUNTS) as UserRole[]).find(
      (r) => DEMO_ACCOUNTS[r]?.email.toLowerCase() === email.trim().toLowerCase()
    );

    if (matchedRole) {
      setUser(DEMO_ACCOUNTS[matchedRole] ?? null);
      return true;
    }

    // Generic sign-in fallback with role based on domain
    let detectedRole: UserRole = roleFallback;
    if (email.includes('commissioner') || email.includes('gov.in') || email.includes('authority')) {
      detectedRole = 'authority';
    } else if (email.includes('crew') || email.includes('worker')) {
      detectedRole = 'worker';
    }

    const newUser: AuthUser = {
      id: `usr-${Date.now()}`,
      name: email.split('@')[0].replace('.', ' '),
      email: email.trim(),
      role: detectedRole,
      badgeId: detectedRole === 'authority' ? 'MC-OFF-99' : detectedRole === 'worker' ? 'CREW-09' : 'CIT-9901',
      ward: 'Model Town',
      department: detectedRole === 'authority' ? 'Municipal Administration' : detectedRole === 'worker' ? 'Field Operations' : undefined,
      phone: '9876543210',
      preferences: {
        phone: '9876543210',
        allowCallVerification: true,
        preferredLanguage: 'English',
        state: 'Punjab',
        district: 'Ludhiana',
        city: 'Ludhiana Municipal Corporation',
        ward: 'Model Town',
        pincode: '141002',
        landmark: '',
        autoStripMetadata: true,
        smsWhatsappAlerts: true,
        anonymousLeaderboard: false,
      },
    };
    setUser(newUser);
    return true;
  };

  const registerCitizen = async (name: string, email: string, password: string, ward?: string) => {
    if (!USE_MOCK_API) {
      const next = await apiRegister(name, email, password, ward);
      setUser(fromApi(next));
      return;
    }
    const newUser: AuthUser = {
      id: `usr-cit-${Date.now()}`,
      name: name.trim(),
      email: email.trim(),
      role: 'citizen',
      badgeId: `CIT-${Math.floor(1000 + Math.random() * 9000)}`,
      ward: ward || 'Model Town',
      phone: '9876500000',
      preferences: {
        phone: '9876500000',
        allowCallVerification: true,
        preferredLanguage: 'English',
        state: 'Punjab',
        district: 'Ludhiana',
        city: 'Ludhiana Municipal Corporation',
        ward: ward || 'Model Town',
        pincode: '141002',
        autoStripMetadata: true,
        smsWhatsappAlerts: true,
        anonymousLeaderboard: false,
      },
    };
    setUser(newUser);
  };

  const initiateCitizenRegistration = async (input: RegistrationInput) => {
    await apiInitiateRegistration(input);
  };

  const verifyCitizenRegistration = async (email: string, otp: string) => {
    const next = fromApi(await apiVerifyRegistration(email, otp));
    setUser(next);
    return next;
  };

  const updateUserPreferences = (prefs: Partial<CitizenPreferences>, extraInfo?: Partial<AuthUser>) => {
    setUser((prev) => {
      if (!prev) return null;
      return {
        ...prev,
        ...extraInfo,
        preferences: {
          ...(prev.preferences || {}),
          ...prefs,
        },
      };
    });
  };

  const updateProfile = async (input: ProfileInput) => {
    if (!user) throw new Error('Sign in before saving your profile.');
    if (!USE_MOCK_API) {
      setUser(fromApi(await apiUpdateProfile(input)));
      return;
    }
    setUser((prev) => prev ? {
      ...prev,
      name: input.name,
      phone: input.phone || undefined,
      ward: input.ward,
      preferences: {
        ...(prev.preferences || {}),
        phone: input.phone || undefined,
        preferredLanguage: input.preferredLanguage as CitizenPreferences['preferredLanguage'],
        state: input.state,
        district: input.district,
        city: input.city,
        ward: input.ward,
        pincode: input.pincode,
        landmark: input.landmark,
        smsWhatsappAlerts: input.smsWhatsappAlerts,
        autoStripMetadata: input.autoStripMetadata,
      },
    } : null);
  };

  const logout = () => {
    if (!USE_MOCK_API && localStorage.getItem('citypulse_refresh_token')) void apiLogout().catch(() => undefined);
    else saveTokens(null);
    setUser(null);
  };

  const canAccessPortal = (portalId: string): boolean => {
    if (!user) return false;
    if (portalId === 'citizen') return user.role === 'citizen' || user.role === 'authority' || user.role === 'admin';
    if (portalId === 'authority') return user.role === 'authority' || user.role === 'admin';
    if (portalId === 'map') return user.role === 'authority' || user.role === 'admin';
    if (portalId === 'worker') return user.role === 'worker' || user.role === 'authority' || user.role === 'admin';
    return true;
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        login,
        loginAsDemo,
        registerCitizen,
        initiateCitizenRegistration,
        verifyCitizenRegistration,
        updateUserPreferences,
        updateProfile,
        logout,
        canAccessPortal,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
