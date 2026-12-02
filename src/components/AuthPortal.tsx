import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  BookOpen,
  Building2,
  ExternalLink,
  Eye,
  EyeOff,
  Loader2,
  ShieldCheck,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { UserManualView } from './UserManualView';
import {
  ADMIN_ACCOUNT_CONFIG,
  isValidInstitutionEmail,
  REQUIRED_EMAIL_DOMAIN,
  VALIDATION_LIMITS,
} from '../types/portal';

const CAMPUS_IMAGE_URL = '/assets/aistudio/image_15fec258.png';

type AuthMode = 'login' | 'signup';

export function AuthPortal({ initialMode }: { initialMode: AuthMode }) {
  const {
    firebaseUser,
    needsProfileSetup,
    authError,
    providerNotEnabledHint,
    clearAuthErrors,
    signInWithEmail,
    signInWithGoogle,
    signUpAsStudent,
    loginAdminAccount,
    completeStudentProfileSetup,
    signOut,
  } = useAuth();

  const [mode, setMode] = useState<AuthMode>(initialMode);
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [adminLoading, setAdminLoading] = useState(false);
  const [imageFailed, setImageFailed] = useState(false);
  const [showManual, setShowManual] = useState(false);

  useEffect(() => {
    setMode(initialMode);
  }, [initialMode]);

  useEffect(() => {
    if (needsProfileSetup && firebaseUser?.displayName && !displayName) {
      setDisplayName(firebaseUser.displayName);
    }
  }, [needsProfileSetup, firebaseUser, displayName]);

  useEffect(() => {
    if (!showManual) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setShowManual(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [showManual]);

  const switchMode = (nextMode: AuthMode) => {
    setMode(nextMode);
    setLocalError(null);
    clearAuthErrors();
    window.location.hash = nextMode === 'signup' ? '#/signup' : '#/login';
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    clearAuthErrors();

    const cleanEmail = email.trim().toLowerCase();
    if (!isValidInstitutionEmail(cleanEmail)) {
      setLocalError(
        `Only ${REQUIRED_EMAIL_DOMAIN} institutional email addresses are permitted (e.g. name${REQUIRED_EMAIL_DOMAIN}).`
      );
      return;
    }
    if (password.length < 6) {
      setLocalError('Password must be at least 6 characters.');
      return;
    }

    if (mode === 'signup') {
      const trimmedName = displayName.trim();
      if (
        trimmedName.length < VALIDATION_LIMITS.DISPLAY_NAME_MIN ||
        trimmedName.length > VALIDATION_LIMITS.DISPLAY_NAME_MAX
      ) {
        setLocalError(
          `Full name must be between ${VALIDATION_LIMITS.DISPLAY_NAME_MIN} and ${VALIDATION_LIMITS.DISPLAY_NAME_MAX} characters.`
        );
        return;
      }
      setSubmitting(true);
      try {
        await signUpAsStudent({
          email: cleanEmail,
          password,
          displayName: trimmedName,
        });
      } finally {
        setSubmitting(false);
      }
    } else {
      setSubmitting(true);
      try {
        await signInWithEmail(cleanEmail, password);
      } finally {
        setSubmitting(false);
      }
    }
  };

  const handleAdminLogin = async () => {
    setLocalError(null);
    setAdminLoading(true);
    try {
      await loginAdminAccount();
    } finally {
      setAdminLoading(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setLocalError(null);
    clearAuthErrors();
    setGoogleLoading(true);
    try {
      await signInWithGoogle();
    } finally {
      setGoogleLoading(false);
    }
  };

  const handleCompleteStudentSetup = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    const trimmedName = displayName.trim();
    if (
      trimmedName.length < VALIDATION_LIMITS.DISPLAY_NAME_MIN ||
      trimmedName.length > VALIDATION_LIMITS.DISPLAY_NAME_MAX
    ) {
      setLocalError(
        `Full name must be between ${VALIDATION_LIMITS.DISPLAY_NAME_MIN} and ${VALIDATION_LIMITS.DISPLAY_NAME_MAX} characters.`
      );
      return;
    }
    setSubmitting(true);
    try {
      await completeStudentProfileSetup(trimmedName);
    } finally {
      setSubmitting(false);
    }
  };

  const activeError = localError || authError;

  return (
    <div className="min-h-screen grid lg:grid-cols-12 items-stretch bg-[#F5F7FA]">
      {/* Left Column: Campus Editorial Showcase */}
      <aside className="lg:col-span-5 relative min-h-[280px] lg:min-h-screen bg-[#0B1426] overflow-hidden flex flex-col justify-between">
        {!imageFailed ? (
          <img
            src={CAMPUS_IMAGE_URL}
            alt="CMDI CARD-MRI Development Institute Bay Campus entrance"
            referrerPolicy="no-referrer"
            onError={() => setImageFailed(true)}
            className="absolute inset-0 w-full h-full object-cover object-center"
          />
        ) : (
          <div className="absolute inset-0 bg-gradient-to-br from-[#0B1426] via-slate-900 to-blue-950 flex items-center justify-center">
            <Building2 className="w-20 h-20 text-slate-700" />
          </div>
        )}
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-b from-[#060D1A]/75 via-[#0B1426]/30 to-[#060D1A]/95"
        />

        <div className="relative z-10 p-8 lg:p-10 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <div
              aria-hidden="true"
              className="w-9 h-9 rounded-lg bg-white/10 backdrop-blur-xs border border-white/20 flex items-center justify-center shrink-0"
            >
              <svg
                viewBox="0 0 24 24"
                className="w-4 h-4 text-blue-200"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.9"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M12 3L3 7.5L12 12L21 7.5L12 3Z" />
                <path d="M5.5 10.5V16.5C5.5 18.2 8.4 20 12 20C15.6 20 18.5 18.2 18.5 16.5V10.5" />
              </svg>
            </div>
            <span className="font-display text-lg font-semibold tracking-tight text-white whitespace-nowrap shrink-0">
              CMDI Campus Portal
            </span>
          </div>
          <span className="font-mono-tabular text-xs text-slate-200 whitespace-nowrap shrink-0">
            cmdi.edu.ph
          </span>
        </div>

        <div className="relative z-10 p-8 lg:p-10 max-w-lg">
          <p className="text-xs font-medium text-blue-200 mb-3">
            CARD - MRI Development Institute, Inc. · Bay, Laguna
          </p>
          <h1 className="font-display text-3xl lg:text-4xl font-semibold text-white tracking-tight leading-[1.15] text-balance mb-4">
            One unified portal tailored to every campus role.
          </h1>
          <p className="text-sm text-slate-200 leading-relaxed mb-6">
            All accounts require an official <span className="font-mono-tabular text-white">@cmdi.edu.ph</span> email address. Students may register directly, while Staff and Teacher accounts are created exclusively by the Administrator.
          </p>
          <div className="border-t border-white/15 pt-4 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-300">
            <span>Admin</span>
            <span aria-hidden="true">·</span>
            <span>Staff</span>
            <span aria-hidden="true">·</span>
            <span>Teacher</span>
            <span aria-hidden="true">·</span>
            <span>Student</span>
          </div>
        </div>
      </aside>

      {/* Right Column: Auth Workspace */}
      <main className="lg:col-span-7 flex items-center justify-center px-6 py-10 sm:px-12 lg:px-16">
        <div className="w-full max-w-lg portal-surface-elevated rounded-2xl p-8 sm:p-10">
          {needsProfileSetup && firebaseUser ? (
            <form onSubmit={handleCompleteStudentSetup}>
              <div className="mb-6">
                <p className="text-xs font-medium text-blue-800 mb-1">
                  Student Registration
                </p>
                <h2 className="font-display text-2xl font-semibold text-slate-900">
                  Complete Your Student Profile
                </h2>
                <p className="text-sm text-slate-600 mt-1">
                  Signed in as {firebaseUser.email}. Confirm your full name to open the Student Portal.
                </p>
              </div>

              <div className="mb-5">
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Full Name
                </label>
                <input
                  type="text"
                  required
                  minLength={VALIDATION_LIMITS.DISPLAY_NAME_MIN}
                  maxLength={VALIDATION_LIMITS.DISPLAY_NAME_MAX}
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="Jordan Mercer"
                  className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-800/20 focus:border-blue-800 transition-colors"
                />
              </div>

              {activeError && (
                <div className="mb-4 p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800 flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{activeError}</span>
                </div>
              )}

              <div className="flex items-center justify-between gap-4">
                <button
                  type="button"
                  onClick={signOut}
                  className="text-sm font-medium text-slate-600 hover:text-slate-900"
                >
                  Sign Out
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-white bg-blue-800 rounded-lg hover:bg-blue-900 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0"
                >
                  {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
                  Open Student Dashboard
                </button>
              </div>
            </form>
          ) : (
            <div>
              <div className="mb-6 flex items-start justify-between gap-4">
                <div>
                  <h2 className="font-display text-2xl font-semibold text-slate-900">
                    {mode === 'signup' ? 'Student Sign Up' : 'Sign In to Portal'}
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => setShowManual(true)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-blue-800 bg-blue-50/80 hover:bg-blue-100/80 border border-blue-200/80 rounded-lg transition-colors whitespace-nowrap shrink-0"
                >
                  <BookOpen className="w-3.5 h-3.5 shrink-0" />
                  <span>User Manual</span>
                </button>
              </div>
              <div className="mb-6 -mt-4">
                <p className="text-sm text-slate-600 leading-relaxed">
                  {mode === 'signup'
                    ? `Register a student account with your ${REQUIRED_EMAIL_DOMAIN} email. Staff and Teacher accounts are created by the Admin.`
                    : `Sign in with your ${REQUIRED_EMAIL_DOMAIN} email and password to open your role dashboard.`}
                </p>
              </div>

              <div
                role="tablist"
                aria-label="Authentication mode"
                className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-xl mb-6"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={mode === 'login'}
                  onClick={() => switchMode('login')}
                  className={`py-2 px-4 text-sm font-medium rounded-lg transition-colors whitespace-nowrap ${
                    mode === 'login'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Log In
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={mode === 'signup'}
                  onClick={() => switchMode('signup')}
                  className={`py-2 px-4 text-sm font-medium rounded-lg transition-colors whitespace-nowrap ${
                    mode === 'signup'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Sign Up
                </button>
              </div>

              {activeError && (
                <div className="mb-5 p-3.5 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800">
                  <div className="flex items-start gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    <div className="space-y-1.5">
                      <p className="font-medium">{activeError}</p>
                      {providerNotEnabledHint && (
                        <div className="text-red-700 leading-relaxed space-y-1">
                          <p>
                            Sign in with Google (@cmdi.edu.ph), use the Administrator Account below, or enable Email/Password in Firebase Console:
                          </p>
                          <a
                            href={providerNotEnabledHint}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 underline font-medium"
                          >
                            Open Firebase Authentication Providers
                            <ExternalLink className="w-3 h-3" />
                          </a>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              )}

              <form onSubmit={handleSubmit} className="space-y-4">
                {mode === 'signup' && (
                  <div>
                    <label
                      htmlFor="signup-name"
                      className="block text-xs font-medium text-slate-700 mb-1.5"
                    >
                      Full Name
                    </label>
                    <input
                      id="signup-name"
                      type="text"
                      required
                      minLength={VALIDATION_LIMITS.DISPLAY_NAME_MIN}
                      maxLength={VALIDATION_LIMITS.DISPLAY_NAME_MAX}
                      value={displayName}
                      onChange={(e) => setDisplayName(e.target.value)}
                      placeholder="Alex Rivera"
                      className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-800/20 focus:border-blue-800 transition-colors"
                    />
                  </div>
                )}

                <div>
                  <div className="flex items-center justify-between gap-2 mb-1.5">
                    <label
                      htmlFor="auth-email"
                      className="block text-xs font-medium text-slate-700"
                    >
                      Institutional Email ({REQUIRED_EMAIL_DOMAIN})
                    </label>
                    {email.trim().length > 0 && !email.includes('@') && (
                      <button
                        type="button"
                        onClick={() =>
                          setEmail(
                            `${email.trim().toLowerCase().replace(/\s+/g, '')}${REQUIRED_EMAIL_DOMAIN}`
                          )
                        }
                        className="text-[11px] font-medium text-blue-800 hover:underline whitespace-nowrap"
                      >
                        + Use {REQUIRED_EMAIL_DOMAIN}
                      </button>
                    )}
                  </div>
                  <input
                    id="auth-email"
                    type="email"
                    required
                    maxLength={VALIDATION_LIMITS.EMAIL_MAX}
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder={`username${REQUIRED_EMAIL_DOMAIN}`}
                    className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-800/20 focus:border-blue-800 transition-colors"
                  />
                </div>

                <div>
                  <label
                    htmlFor="auth-password"
                    className="block text-xs font-medium text-slate-700 mb-1.5"
                  >
                    Password
                  </label>
                  <div className="relative">
                    <input
                      id="auth-password"
                      type={showPassword ? 'text' : 'password'}
                      required
                      minLength={6}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Minimum 6 characters"
                      className="w-full pl-3.5 pr-10 py-2.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-800/20 focus:border-blue-800 transition-colors"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 text-slate-400 hover:text-slate-700 transition-colors"
                    >
                      {showPassword ? (
                        <EyeOff className="w-4 h-4" />
                      ) : (
                        <Eye className="w-4 h-4" />
                      )}
                    </button>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={submitting || googleLoading || adminLoading}
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium text-white bg-blue-800 rounded-lg hover:bg-blue-900 shadow-xs transition-colors disabled:opacity-60 whitespace-nowrap"
                >
                  {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
                  <span>
                    {mode === 'signup' ? 'Create Student Account' : 'Log In to Dashboard'}
                  </span>
                </button>
              </form>

              <div className="my-5 flex items-center gap-3">
                <div className="h-px flex-1 bg-slate-200" />
                <span className="text-xs text-slate-500 whitespace-nowrap">or</span>
                <div className="h-px flex-1 bg-slate-200" />
              </div>

              <button
                type="button"
                disabled={submitting || googleLoading || adminLoading}
                onClick={handleGoogleSignIn}
                className="w-full inline-flex items-center justify-center gap-2.5 px-4 py-2.5 text-sm font-medium text-slate-800 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 hover:border-slate-400 transition-colors disabled:opacity-60 whitespace-nowrap"
              >
                {googleLoading ? (
                  <Loader2 className="w-4 h-4 animate-spin text-blue-800 shrink-0" />
                ) : (
                  <svg viewBox="0 0 24 24" className="w-4 h-4 shrink-0" aria-hidden="true">
                    <path
                      fill="#4285F4"
                      d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
                    />
                    <path
                      fill="#34A853"
                      d="M12 24c3.3 0 6.08-1.09 8.1-2.96l-3.88-3.05c-1.09.73-2.48 1.16-4.22 1.16-3.24 0-5.99-2.19-6.97-5.13H1.03v3.14C3.04 21.15 7.21 24 12 24Z"
                    />
                    <path
                      fill="#FBBC05"
                      d="M5.03 14.02A7.18 7.18 0 0 1 4.65 12c0-.7.13-1.38.38-2.02V6.84H1.03A11.98 11.98 0 0 0 0 12c0 1.94.46 3.77 1.03 5.16l4-3.14Z"
                    />
                    <path
                      fill="#EA4335"
                      d="M12 4.75c1.8 0 3.41.62 4.68 1.83l3.5-3.5C18.07 1.19 15.3 0 12 0 7.21 0 3.04 2.85 1.03 6.84l4 3.14C6.01 6.94 8.76 4.75 12 4.75Z"
                    />
                  </svg>
                )}
                <span>Continue with Google ({REQUIRED_EMAIL_DOMAIN})</span>
              </button>

              {/* Administrator Account Access */}
              <div className="mt-7 pt-6 border-t border-slate-200">
                <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                  <p className="text-xs font-semibold text-slate-800">
                    Administrator Account
                  </p>
                  <p className="text-xs text-slate-500">
                    Default password:{' '}
                    <span className="font-mono-tabular font-medium text-slate-800">
                      {ADMIN_ACCOUNT_CONFIG.defaultPasscode}
                    </span>
                  </p>
                </div>
                <button
                  type="button"
                  disabled={submitting || googleLoading || adminLoading}
                  onClick={handleAdminLogin}
                  className="w-full flex items-center justify-between gap-3 px-4 py-3 text-left text-xs text-slate-800 bg-slate-50/90 border border-slate-200 rounded-xl hover:bg-blue-50/40 hover:border-blue-300 transition-colors disabled:opacity-60"
                >
                  <span className="min-w-0">
                    <span className="inline-flex items-center gap-1.5 font-semibold text-slate-900 whitespace-nowrap">
                      {adminLoading ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin text-blue-800 shrink-0" />
                      ) : (
                        <ShieldCheck className="w-3.5 h-3.5 text-blue-800 shrink-0" />
                      )}
                      <span>Sign In as Administrator</span>
                    </span>
                    <span className="block font-mono-tabular text-[11px] text-slate-500 truncate mt-0.5">
                      {ADMIN_ACCOUNT_CONFIG.email} · Manage accounts, staff & faculty roles
                    </span>
                  </span>
                  <span className="text-xs font-medium text-blue-800 whitespace-nowrap shrink-0">
                    Open Console
                  </span>
                </button>
              </div>
            </div>
          )}
        </div>
      </main>

      {showManual && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="CMDI Campus Portal User Manual"
          className="fixed inset-0 z-50 bg-[#F5F7FA] overflow-y-auto"
        >
          <div className="max-w-7xl mx-auto px-6 py-8 lg:px-8">
            <UserManualView
              defaultSection="setup"
              onClose={() => setShowManual(false)}
              closeLabel="Back to Sign In"
            />
          </div>
        </div>
      )}
    </div>
  );
}
