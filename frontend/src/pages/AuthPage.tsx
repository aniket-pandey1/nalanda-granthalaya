import { useEffect, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  Database,
  Eye,
  EyeOff,
  Github,
  KeyRound,
  LockKeyhole,
  LogIn,
  LogOut,
  MailCheck,
  RefreshCw,
  Shield,
  ShieldCheck,
  UserCheck,
  UserPlus,
} from 'lucide-react';
import type { Member } from '../schemas/index.ts';
import type { ConnectionMode, SignUpOutcome } from '../services/libraryService.ts';
import {
  getEnvSupabaseConfig,
  getRuntimeSupabaseConfig,
  isForcedDemoMode,
  saveRuntimeSupabaseConfig,
  setForcedDemoMode,
} from '../services/supabaseClient.ts';
import { DEMO_USER_IDS } from '../services/demoSeed.ts';
import { useI18n } from '../i18n/translations.ts';

export type AuthPortal = 'user' | 'admin' | 'connection';
export type UserAuthMode = 'signin' | 'signup' | 'forgot' | 'recovery';

interface AuthPageProps {
  portal: AuthPortal;
  userMode: UserAuthMode;
  mode: ConnectionMode;
  currentMember: Member | null;
  onChangePortal: (portal: AuthPortal) => void;
  onChangeUserMode: (mode: UserAuthMode) => void;
  onBackToCatalog: () => void;
  onNavigateAfterLogin: (roleTarget: 'catalog' | 'patron' | 'desk') => void;
  onSignInPassword: (email: string, password: string) => Promise<Member | null>;
  onSignUpPassword: (
    email: string,
    password: string,
    fullName: string
  ) => Promise<SignUpOutcome>;
  onResendConfirmation: (email: string) => Promise<void>;
  onRequestPasswordReset: (email: string) => Promise<void>;
  onUpdatePassword: (newPassword: string) => Promise<void>;
  onSignInGitHub: () => Promise<void>;
  onSignOut: () => Promise<void>;
  onSwitchDemoRole: (memberId: string | null) => void;
  onResetDemoData: () => void;
  onConnectionChanged: () => void;
}

const USER_DEMO_ACCOUNTS = [
  { id: null, label: 'Public Guest (Unauthenticated)', role: 'anon' },
  { id: DEMO_USER_IDS.ananya, label: 'Ananya Iyer (ananya@nalanda.in)', role: 'patron' },
  { id: DEMO_USER_IDS.vikram, label: 'Vikramaditya Rao (vikram@nalanda.in)', role: 'patron' },
  { id: DEMO_USER_IDS.meera, label: 'Meera Chatterjee · Has Overdue & Fine', role: 'patron' },
];

const ADMIN_DEMO_ACCOUNTS = [
  { id: DEMO_USER_IDS.admin, label: 'Arundhati Deshmukh (arundhati@nalanda.in)', role: 'admin' },
  { id: DEMO_USER_IDS.librarian, label: 'Raghavendra Kulkarni (raghav@nalanda.in)', role: 'librarian' },
];

export function AuthPage({
  portal,
  userMode,
  mode,
  currentMember,
  onChangePortal,
  onChangeUserMode,
  onBackToCatalog,
  onNavigateAfterLogin,
  onSignInPassword,
  onSignUpPassword,
  onResendConfirmation,
  onRequestPasswordReset,
  onUpdatePassword,
  onSignInGitHub,
  onSignOut,
  onSwitchDemoRole,
  onResetDemoData,
  onConnectionChanged,
}: AuthPageProps) {
  const { t, l } = useI18n();

  // User Login/Register & Recovery state
  const [userFullName, setUserFullName] = useState('');
  const [userEmail, setUserEmail] = useState('');
  const [userPassword, setUserPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showUserPassword, setShowUserPassword] = useState(false);

  // Admin Login state
  const [adminEmail, setAdminEmail] = useState('');
  const [adminPassword, setAdminPassword] = useState('');
  const [showAdminPassword, setShowAdminPassword] = useState(false);

  // Connection config state
  const [sbUrl, setSbUrl] = useState('');
  const [sbAnonKey, setSbAnonKey] = useState('');

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [unconfirmedEmail, setUnconfirmedEmail] = useState<string | null>(null);

  const envConfigured = Boolean(getEnvSupabaseConfig());
  const forcedDemo = isForcedDemoMode();

  useEffect(() => {
    const existing = getRuntimeSupabaseConfig();
    setSbUrl(existing?.url ?? '');
    setSbAnonKey(existing?.anonKey ?? '');
  }, [portal, mode]);

  useEffect(() => {
    setError(null);
    setInfo(null);
    setUnconfirmedEmail(null);
  }, [portal, userMode]);

  const handleUserSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setInfo(null);
    setUnconfirmedEmail(null);

    try {
      if (userMode === 'signin') {
        await onSignInPassword(userEmail, userPassword);
        onNavigateAfterLogin('patron');
      } else {
        if (userPassword.length < 6) {
          throw new Error('Password must be at least 6 characters.');
        }
        const outcome = await onSignUpPassword(userEmail, userPassword, userFullName);
        if (outcome.sessionCreated) {
          onNavigateAfterLogin('patron');
        } else if (outcome.needsEmailConfirmation) {
          setUnconfirmedEmail(outcome.email);
          setInfo(
            `Account created for ${outcome.email}! Please check your inbox (and spam folder) to verify your email address before signing in.`
          );
          onChangeUserMode('signin');
          setUserEmail(outcome.email);
        }
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Authentication failed.';
      setError(msg);
      if (msg.toLowerCase().includes('not confirmed') && userEmail.trim()) {
        setUnconfirmedEmail(userEmail.trim());
      }
    } finally {
      setBusy(false);
    }
  };

  const handleAdminSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setInfo(null);
    setUnconfirmedEmail(null);

    try {
      const member = await onSignInPassword(adminEmail, adminPassword);
      if (!member) {
        await onSignOut();
        throw new Error('Signed in, but no library member profile was found.');
      }
      if (member.role !== 'admin' && member.role !== 'librarian') {
        await onSignOut();
        throw new Error(
          `Access denied: ${member.email} currently has the "${member.role}" role. Admin Login requires "librarian" or "admin" privileges.`
        );
      }
      onNavigateAfterLogin('desk');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Admin authentication failed.';
      setError(msg);
      if (msg.toLowerCase().includes('not confirmed') && adminEmail.trim()) {
        setUnconfirmedEmail(adminEmail.trim());
      }
    } finally {
      setBusy(false);
    }
  };

  const handleResendVerification = async () => {
    if (!unconfirmedEmail) return;
    setBusy(true);
    setError(null);
    try {
      await onResendConfirmation(unconfirmedEmail);
      setInfo(`Verification email re-sent to ${unconfirmedEmail}. Please check your inbox.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not resend confirmation email.');
    } finally {
      setBusy(false);
    }
  };

  const handleForgotSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setInfo(null);
    try {
      await onRequestPasswordReset(userEmail);
      setInfo(t('resetEmailSent'));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not send reset email.');
    } finally {
      setBusy(false);
    }
  };

  const handleRecoverySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfo(null);
    if (userPassword.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }
    if (userPassword !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }
    setBusy(true);
    try {
      await onUpdatePassword(userPassword);
      setInfo(t('passwordUpdatedMsg'));
      setUserPassword('');
      setConfirmPassword('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update password.');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveSupabase = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      setForcedDemoMode(false);
      if (!sbUrl.trim() || !sbAnonKey.trim()) {
        saveRuntimeSupabaseConfig(null);
      } else {
        saveRuntimeSupabaseConfig({ url: sbUrl.trim(), anonKey: sbAnonKey.trim() });
      }
      onConnectionChanged();
      setInfo('Connected to Supabase backend configuration.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Invalid Supabase configuration.');
    }
  };

  const handleUseDemoSandbox = () => {
    setError(null);
    setForcedDemoMode(true);
    onConnectionChanged();
    setInfo('Switched to Local Demo Sandbox mode. Select any Guest, Patron, Librarian, or Admin role.');
  };

  const handleUseLiveSupabase = () => {
    setError(null);
    setForcedDemoMode(false);
    onConnectionChanged();
    setInfo('Reconnected to Live Cloud Supabase.');
  };

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      {/* Page Header & Back Navigation */}
      <div className="rounded-3xl border border-stone-200/90 bg-white p-6 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <button
              type="button"
              onClick={onBackToCatalog}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-900 hover:text-emerald-700"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              {l('Back to Catalog', 'कैटलॉग पर वापस जाएँ')}
            </button>
            <h1 className="mt-2 font-serif-display text-2xl font-bold tracking-tight text-stone-900 sm:text-3xl">
              {portal === 'admin'
                ? l('Admin & Librarian Login', 'प्रबंधक व लाइब्रेरियन लॉगिन')
                : portal === 'connection'
                  ? l('Backend Connection & Demo Sandbox', 'बैकएंड कनेक्शन व डेमो सैंडबॉक्स')
                  : userMode === 'forgot'
                    ? t('forgotPassword')
                    : userMode === 'recovery'
                      ? t('setNewPasswordHeading')
                      : userMode === 'signup'
                        ? l('Create Patron Account', 'पाठक खाता बनाएँ')
                        : t('userLoginRegister')}
            </h1>
            <p className="mt-1 text-sm text-stone-600">
              {portal === 'admin'
                ? l(
                    'Dedicated staff portal for Administrators and Librarians protected by PostgreSQL Row-Level Security.',
                    'प्रशासकों व पुस्तकालयाध्यक्षों के लिए PostgreSQL RLS से सुरक्षित पोर्टल।'
                  )
                : portal === 'connection'
                  ? l(
                      'Switch between live cloud Supabase PostgreSQL and offline browser Demo Sandbox.',
                      'लाइव क्लाउड Supabase और ऑफ़लाइन ब्राउज़र डेमो सैंडबॉक्स के बीच स्विच करें।'
                    )
                  : l(
                      'Sign in, register, or recover your library account to borrow books, place holds, and manage reading shelves.',
                      'पुस्तकें उधार लेने, होल्ड लगाने व अपनी पठन सूची सहेजने के लिए लॉगिन या पंजीकरण करें।'
                    )}
            </p>
          </div>

          {/* Top Portal Switcher */}
          <div className="flex flex-wrap gap-1.5 rounded-2xl border border-stone-200/80 bg-stone-100/90 p-1" role="tablist" aria-label="Authentication portals">
            <button
              type="button"
              role="tab"
              aria-selected={portal === 'user'}
              onClick={() => onChangePortal('user')}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold transition ${
                portal === 'user'
                  ? 'bg-emerald-900 text-white shadow-xs'
                  : 'text-stone-700 hover:bg-white/80 hover:text-stone-900'
              }`}
            >
              <LogIn className="h-3.5 w-3.5" aria-hidden="true" />
              {t('userLoginRegister')}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={portal === 'admin'}
              onClick={() => onChangePortal('admin')}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold transition ${
                portal === 'admin'
                  ? 'bg-stone-900 text-white shadow-xs'
                  : 'text-stone-700 hover:bg-white/80 hover:text-stone-900'
              }`}
            >
              <Shield className="h-3.5 w-3.5" aria-hidden="true" />
              {t('adminLogin')}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={portal === 'connection'}
              onClick={() => onChangePortal('connection')}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold transition ${
                portal === 'connection'
                  ? 'bg-amber-800 text-white shadow-xs'
                  : 'text-stone-700 hover:bg-white/80 hover:text-stone-900'
              }`}
            >
              <Database className="h-3.5 w-3.5" aria-hidden="true" />
              {l('Connection / Sandbox', 'कनेक्शन / सैंडबॉक्स')}
            </button>
          </div>
        </div>
      </div>

      {/* Active Session Banner */}
      {currentMember && (
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-emerald-200 bg-emerald-50/80 p-4">
          <div className="flex items-center gap-3">
            <CheckCircle2 className="h-5 w-5 text-emerald-800" aria-hidden="true" />
            <div>
              <p className="text-sm font-semibold text-stone-900">
                {l('Signed in as', 'लॉग इन:')} {currentMember.full_name}{' '}
                <span className="font-mono text-xs text-emerald-900">
                  ({currentMember.member_code})
                </span>
              </p>
              <p className="text-xs text-stone-700">
                {l('Role', 'भूमिका')}: <strong className="uppercase">{currentMember.role}</strong> · {currentMember.email}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {(currentMember.role === 'admin' || currentMember.role === 'librarian') && (
              <button
                type="button"
                onClick={() => onNavigateAfterLogin('desk')}
                className="rounded-lg bg-stone-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-stone-800"
              >
                {l('Open Librarian Desk', 'पुस्तकालय डेस्क खोलें')}
              </button>
            )}
            <button
              type="button"
              onClick={() => onNavigateAfterLogin('patron')}
              className="rounded-lg bg-emerald-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-800"
            >
              {l('Open My Library', 'मेरी लाइब्रेरी खोलें')}
            </button>
            <button
              type="button"
              onClick={() => onSignOut()}
              className="inline-flex items-center gap-1 rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-xs font-semibold text-stone-800 hover:bg-stone-100"
            >
              <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
              {t('signOut')}
            </button>
          </div>
        </div>
      )}

      {/* Alerts */}
      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-900">
          <p className="font-medium">{error}</p>
          {unconfirmedEmail && mode === 'supabase' && (
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={busy}
                onClick={handleResendVerification}
                className="inline-flex items-center gap-1.5 rounded-lg border border-rose-300 bg-white px-3 py-1.5 text-xs font-semibold text-rose-900 hover:bg-rose-100 disabled:opacity-50"
              >
                <MailCheck className="h-3.5 w-3.5" aria-hidden="true" />
                {l('Resend Verification Email', 'सत्यापन ईमेल पुनः भेजें')}
              </button>
              <button
                type="button"
                onClick={handleUseDemoSandbox}
                className="inline-flex items-center gap-1.5 rounded-lg bg-amber-800 px-3 py-1.5 text-xs font-semibold text-white hover:bg-amber-700"
              >
                {l('Switch to Local Demo Sandbox', 'डेमो सैंडबॉक्स में जाएँ')}
              </button>
            </div>
          )}
        </div>
      )}

      {info && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900">
          <p className="font-medium">{info}</p>
          {unconfirmedEmail && mode === 'supabase' && (
            <div className="mt-2">
              <button
                type="button"
                disabled={busy}
                onClick={handleResendVerification}
                className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-300 bg-white px-3 py-1.5 text-xs font-semibold text-emerald-900 hover:bg-emerald-100 disabled:opacity-50"
              >
                <MailCheck className="h-3.5 w-3.5" aria-hidden="true" />
                {l('Resend Verification Email', 'सत्यापन ईमेल पुनः भेजें')}
              </button>
            </div>
          )}
        </div>
      )}

      {/* Portal Content */}
      {portal === 'user' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-5">
          <section className="rounded-2xl border border-stone-200 bg-white p-6 shadow-sm lg:col-span-3">
            {userMode === 'forgot' ? (
              <div className="space-y-4">
                <div className="flex items-center gap-2 text-stone-900">
                  <LockKeyhole className="h-5 w-5 text-emerald-800" aria-hidden="true" />
                  <h2 className="text-base font-semibold">{t('forgotPassword')}</h2>
                </div>
                <p className="text-xs text-stone-600">
                  {l(
                    'Enter your registered email address and Supabase Auth will send a password recovery link.',
                    'अपना पंजीकृत ईमेल दर्ज करें; आपको पासवर्ड रीसेट लिंक भेजा जाएगा।'
                  )}
                </p>
                <form onSubmit={handleForgotSubmit} className="space-y-4">
                  <div>
                    <label htmlFor="reset-email" className="block text-xs font-medium text-stone-700">
                      {l('Email Address', 'ईमेल पता')}
                    </label>
                    <input
                      id="reset-email"
                      type="email"
                      required
                      value={userEmail}
                      onChange={(e) => setUserEmail(e.target.value)}
                      placeholder="reader@example.com"
                      className="mt-1 w-full rounded-xl border border-stone-300 px-3.5 py-2.5 text-sm"
                    />
                  </div>
                  <div className="flex flex-wrap items-center gap-3">
                    <button
                      type="submit"
                      disabled={busy}
                      className="rounded-xl bg-emerald-900 px-4 py-2.5 text-xs font-semibold text-white hover:bg-emerald-800 disabled:opacity-50"
                    >
                      {busy ? '...' : t('sendResetLink')}
                    </button>
                    <button
                      type="button"
                      onClick={() => onChangeUserMode('signin')}
                      className="rounded-xl border border-stone-300 px-4 py-2.5 text-xs font-semibold text-stone-700 hover:bg-stone-50"
                    >
                      {t('backToSignIn')}
                    </button>
                  </div>
                </form>
              </div>
            ) : userMode === 'recovery' ? (
              <div className="space-y-4">
                <div className="flex items-center gap-2 text-stone-900">
                  <KeyRound className="h-5 w-5 text-emerald-800" aria-hidden="true" />
                  <h2 className="text-base font-semibold">{t('setNewPasswordHeading')}</h2>
                </div>
                <form onSubmit={handleRecoverySubmit} className="space-y-4">
                  <div>
                    <label htmlFor="new-pw" className="block text-xs font-medium text-stone-700">
                      {t('newPasswordLabel')}
                    </label>
                    <input
                      id="new-pw"
                      type="password"
                      required
                      minLength={6}
                      value={userPassword}
                      onChange={(e) => setUserPassword(e.target.value)}
                      className="mt-1 w-full rounded-xl border border-stone-300 px-3.5 py-2.5 text-sm"
                    />
                  </div>
                  <div>
                    <label htmlFor="confirm-pw" className="block text-xs font-medium text-stone-700">
                      {t('confirmPasswordLabel')}
                    </label>
                    <input
                      id="confirm-pw"
                      type="password"
                      required
                      minLength={6}
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      className="mt-1 w-full rounded-xl border border-stone-300 px-3.5 py-2.5 text-sm"
                    />
                  </div>
                  <div className="flex flex-wrap items-center gap-3">
                    <button
                      type="submit"
                      disabled={busy}
                      className="rounded-xl bg-emerald-900 px-4 py-2.5 text-xs font-semibold text-white hover:bg-emerald-800 disabled:opacity-50"
                    >
                      {busy ? '...' : t('updatePasswordBtn')}
                    </button>
                    <button
                      type="button"
                      onClick={() => onChangeUserMode('signin')}
                      className="rounded-xl border border-stone-300 px-4 py-2.5 text-xs font-semibold text-stone-700 hover:bg-stone-50"
                    >
                      {t('backToSignIn')}
                    </button>
                  </div>
                </form>
              </div>
            ) : (
              <>
                {/* Sign In / Register Sub-Toggle */}
                <div className="flex rounded-xl bg-stone-100 p-1">
                  <button
                    type="button"
                    onClick={() => onChangeUserMode('signin')}
                    className={`flex flex-1 items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-semibold transition ${
                      userMode === 'signin'
                        ? 'bg-white text-stone-900 shadow-xs'
                        : 'text-stone-600 hover:text-stone-900'
                    }`}
                  >
                    <LogIn className="h-3.5 w-3.5" aria-hidden="true" />
                    {l('User Sign In', 'पाठक लॉगिन')}
                  </button>
                  <button
                    type="button"
                    onClick={() => onChangeUserMode('signup')}
                    className={`flex flex-1 items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-semibold transition ${
                      userMode === 'signup'
                        ? 'bg-white text-stone-900 shadow-xs'
                        : 'text-stone-600 hover:text-stone-900'
                    }`}
                  >
                    <UserPlus className="h-3.5 w-3.5" aria-hidden="true" />
                    {l('User Register', 'नया पंजीकरण')}
                  </button>
                </div>

                <form onSubmit={handleUserSubmit} className="mt-5 space-y-4">
                  {userMode === 'signup' && (
                    <div>
                      <label htmlFor="user-fullname" className="block text-xs font-medium text-stone-700">
                        {l('Full Name', 'पूरा नाम')}
                      </label>
                      <input
                        id="user-fullname"
                        type="text"
                        required
                        value={userFullName}
                        onChange={(e) => setUserFullName(e.target.value)}
                        placeholder="e.g. Ananya Iyer"
                        className="mt-1 w-full rounded-xl border border-stone-300 px-3.5 py-2.5 text-sm"
                      />
                    </div>
                  )}

                  <div>
                    <label htmlFor="user-email" className="block text-xs font-medium text-stone-700">
                      {l('Email Address', 'ईमेल पता')}
                    </label>
                    <input
                      id="user-email"
                      type="email"
                      required
                      autoComplete="email"
                      value={userEmail}
                      onChange={(e) => setUserEmail(e.target.value)}
                      placeholder="reader@example.com"
                      className="mt-1 w-full rounded-xl border border-stone-300 px-3.5 py-2.5 text-sm"
                    />
                  </div>

                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <label htmlFor="user-password" className="block text-xs font-medium text-stone-700">
                        {l('Password', 'पासवर्ड')}{' '}
                        {userMode === 'signup' && (
                          <span className="text-stone-500">
                            ({l('min 6 characters', 'न्यूनतम 6 अक्षर')})
                          </span>
                        )}
                      </label>
                      {userMode === 'signin' && (
                        <button
                          type="button"
                          onClick={() => onChangeUserMode('forgot')}
                          className="text-xs font-semibold text-emerald-900 hover:underline"
                        >
                          {t('forgotPassword')}
                        </button>
                      )}
                    </div>
                    <div className="relative mt-1">
                      <input
                        id="user-password"
                        type={showUserPassword ? 'text' : 'password'}
                        required
                        minLength={userMode === 'signup' ? 6 : undefined}
                        autoComplete={userMode === 'signup' ? 'new-password' : 'current-password'}
                        value={userPassword}
                        onChange={(e) => setUserPassword(e.target.value)}
                        placeholder="••••••••"
                        className="w-full rounded-xl border border-stone-300 py-2.5 pl-3.5 pr-10 text-sm"
                      />
                      <button
                        type="button"
                        onClick={() => setShowUserPassword((v) => !v)}
                        aria-label={showUserPassword ? 'Hide password' : 'Show password'}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-stone-500 hover:text-stone-800"
                      >
                        {showUserPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                      </button>
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={busy}
                    className="w-full rounded-xl bg-emerald-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-800 disabled:opacity-50"
                  >
                    {busy
                      ? l('Please wait...', 'कृपया प्रतीक्षा करें...')
                      : userMode === 'signin'
                        ? l('Sign In to My Library', 'मेरी लाइब्रेरी में लॉगिन करें')
                        : l('Create Patron Account', 'पाठक खाता बनाएँ')}
                  </button>
                </form>
              </>
            )}

            <div className="my-5 flex items-center gap-3 text-xs text-stone-400">
              <div className="h-px flex-1 bg-stone-200" />
              OR
              <div className="h-px flex-1 bg-stone-200" />
            </div>

            <button
              type="button"
              disabled={busy}
              onClick={async () => {
                setBusy(true);
                setError(null);
                try {
                  await onSignInGitHub();
                  if (mode === 'demo') onNavigateAfterLogin('patron');
                } catch (err) {
                  setError(err instanceof Error ? err.message : 'GitHub OAuth failed.');
                } finally {
                  setBusy(false);
                }
              }}
              className="flex w-full items-center justify-center gap-2 rounded-xl border border-stone-300 bg-stone-900 px-4 py-2.5 text-sm font-medium text-white hover:bg-stone-800 disabled:opacity-50"
            >
              <Github className="h-4 w-4" aria-hidden="true" />
              {l('Continue with GitHub OAuth', 'GitHub OAuth से जारी रखें')}
            </button>
          </section>

          <aside className="space-y-4 lg:col-span-2">
            {mode === 'demo' ? (
              <div className="rounded-2xl border border-amber-200 bg-amber-50/80 p-5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <UserCheck className="h-4 w-4 text-amber-900" aria-hidden="true" />
                    <h2 className="text-sm font-semibold text-amber-950">Demo Sandbox Patrons</h2>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      onResetDemoData();
                      setInfo('Demo sandbox database reset to initial seed state.');
                    }}
                    className="inline-flex items-center gap-1 rounded-md border border-amber-300 bg-white px-2 py-1 text-[11px] font-medium text-amber-900 hover:bg-amber-100"
                  >
                    <RefreshCw className="h-3 w-3" aria-hidden="true" />
                    Reset Seed
                  </button>
                </div>
                <p className="mt-1.5 text-xs text-amber-900">
                  Switch instant browser-local patron profiles without needing an email server.
                </p>
                <div className="mt-3 grid gap-2">
                  {USER_DEMO_ACCOUNTS.map((acct) => {
                    const active = (currentMember?.id ?? null) === acct.id;
                    return (
                      <button
                        key={acct.label}
                        type="button"
                        onClick={() => {
                          onSwitchDemoRole(acct.id);
                          onNavigateAfterLogin(acct.id ? 'patron' : 'catalog');
                        }}
                        className={`flex items-center justify-between rounded-xl border px-3 py-2 text-left text-xs transition ${
                          active
                            ? 'border-emerald-800 bg-emerald-900 text-white'
                            : 'border-stone-200 bg-white text-stone-800 hover:bg-stone-50'
                        }`}
                      >
                        <span className="font-medium">{acct.label}</span>
                        <span className="rounded px-1.5 py-0.5 font-mono text-[10px] uppercase opacity-90">
                          {acct.role}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            ) : (
              <div className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm">
                <h2 className="flex items-center gap-2 text-sm font-semibold text-stone-900">
                  <KeyRound className="h-4 w-4 text-emerald-800" aria-hidden="true" />
                  Patron Account Info
                </h2>
                <ul className="mt-3 space-y-2 text-xs text-stone-600">
                  <li>• New registrations automatically receive a library member code and patron role.</li>
                  <li>• Patrons can request available books, join waitlists, renew eligible loans, and save reading lists.</li>
                  <li>• Are you a library staff member? Use the dedicated <strong>Admin Login</strong> tab.</li>
                </ul>
                <button
                  type="button"
                  onClick={() => onChangePortal('admin')}
                  className="mt-4 inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-stone-300 bg-stone-50 px-3 py-2 text-xs font-semibold text-stone-800 hover:bg-stone-100"
                >
                  <Shield className="h-3.5 w-3.5 text-emerald-800" aria-hidden="true" />
                  Go to Admin & Librarian Login
                </button>
                <button
                  type="button"
                  onClick={handleUseDemoSandbox}
                  className="mt-2 w-full rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-900 hover:bg-amber-100"
                >
                  Try Offline Demo Sandbox Instead
                </button>
              </div>
            )}
          </aside>
        </div>
      )}

      {portal === 'admin' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-5">
          <section className="rounded-2xl border border-stone-300 bg-white p-6 shadow-sm lg:col-span-3">
            <div className="flex items-center gap-2.5 border-b border-stone-200 pb-4">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-stone-900 text-white">
                <Shield className="h-5 w-5" aria-hidden="true" />
              </div>
              <div>
                <h2 className="text-base font-semibold text-stone-900">
                  Administrator & Librarian Sign In
                </h2>
                <p className="text-xs text-stone-600">
                  Requires an account with <code className="font-mono">admin</code> or{' '}
                  <code className="font-mono">librarian</code> role in <code className="font-mono">public.members</code>.
                </p>
              </div>
            </div>

            <form onSubmit={handleAdminSubmit} className="mt-5 space-y-4">
              <div>
                <label htmlFor="admin-email" className="block text-xs font-medium text-stone-700">
                  Staff / Admin Email
                </label>
                <input
                  id="admin-email"
                  type="email"
                  required
                  autoComplete="email"
                  value={adminEmail}
                  onChange={(e) => setAdminEmail(e.target.value)}
                  placeholder="admin@nalanda.in"
                  className="mt-1 w-full rounded-xl border border-stone-300 px-3.5 py-2.5 text-sm"
                />
              </div>

              <div>
                <div className="flex items-center justify-between gap-2">
                  <label htmlFor="admin-password" className="block text-xs font-medium text-stone-700">
                    {l('Password', 'पासवर्ड')}
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      onChangePortal('user');
                      onChangeUserMode('forgot');
                    }}
                    className="text-xs font-semibold text-emerald-900 hover:underline"
                  >
                    {t('forgotPassword')}
                  </button>
                </div>
                <div className="relative mt-1">
                  <input
                    id="admin-password"
                    type={showAdminPassword ? 'text' : 'password'}
                    required
                    autoComplete="current-password"
                    value={adminPassword}
                    onChange={(e) => setAdminPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full rounded-xl border border-stone-300 py-2.5 pl-3.5 pr-10 text-sm"
                  />
                  <button
                    type="button"
                    onClick={() => setShowAdminPassword((v) => !v)}
                    aria-label={showAdminPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-stone-500 hover:text-stone-800"
                  >
                    {showAdminPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={busy}
                className="w-full rounded-xl bg-stone-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-stone-800 disabled:opacity-50"
              >
                {busy
                  ? l('Verifying Staff Role...', 'स्टाफ भूमिका सत्यापित हो रही है...')
                  : l('Sign In to Admin Desk', 'प्रबंधक डेस्क में लॉगिन करें')}
              </button>
            </form>
          </section>

          <aside className="space-y-4 lg:col-span-2">
            {mode === 'demo' ? (
              <div className="rounded-2xl border border-amber-200 bg-amber-50/80 p-5">
                <div className="flex items-center gap-2">
                  <ShieldCheck className="h-4 w-4 text-amber-900" aria-hidden="true" />
                  <h2 className="text-sm font-semibold text-amber-950">Demo Sandbox Staff Logins</h2>
                </div>
                <p className="mt-1.5 text-xs text-amber-900">
                  Sign in instantly as Admin or Librarian in browser sandbox mode:
                </p>
                <div className="mt-3 grid gap-2">
                  {ADMIN_DEMO_ACCOUNTS.map((acct) => {
                    const active = currentMember?.id === acct.id;
                    return (
                      <button
                        key={acct.label}
                        type="button"
                        onClick={() => {
                          onSwitchDemoRole(acct.id);
                          onNavigateAfterLogin('desk');
                        }}
                        className={`flex items-center justify-between rounded-xl border px-3 py-2 text-left text-xs transition ${
                          active
                            ? 'border-stone-900 bg-stone-900 text-white'
                            : 'border-stone-200 bg-white text-stone-800 hover:bg-stone-50'
                        }`}
                      >
                        <span className="font-medium">{acct.label}</span>
                        <span className="rounded px-1.5 py-0.5 font-mono text-[10px] uppercase opacity-90">
                          {acct.role}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            ) : (
              <div className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm">
                <h2 className="flex items-center gap-2 text-sm font-semibold text-stone-900">
                  <ShieldCheck className="h-4 w-4 text-emerald-800" aria-hidden="true" />
                  Admin Access Setup (Supabase)
                </h2>
                <p className="mt-2 text-xs leading-relaxed text-stone-600">
                  Public signups start as <code className="font-mono">patron</code>. To promote a confirmed user to Administrator in your Supabase SQL Editor:
                </p>
                <pre className="mt-2 overflow-x-auto rounded-lg bg-stone-900 p-2.5 font-mono text-[11px] text-emerald-100">
                  {`UPDATE public.members\nSET role = 'admin'\nWHERE email = 'you@example.com';`}
                </pre>
                <button
                  type="button"
                  onClick={handleUseDemoSandbox}
                  className="mt-3 w-full rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-900 hover:bg-amber-100"
                >
                  Preview Admin Desk in Demo Sandbox
                </button>
              </div>
            )}
          </aside>
        </div>
      )}

      {portal === 'connection' && (
        <section className="rounded-2xl border border-stone-200 bg-white p-6 shadow-sm">
          <div className="rounded-xl border border-stone-200 bg-stone-50 p-4 text-xs text-stone-700">
            <div className="flex items-center gap-1.5 font-semibold text-stone-900">
              <ShieldCheck className="h-4 w-4 text-emerald-800" aria-hidden="true" />
              Supabase Connection & Secret Hygiene
            </div>
            <p className="mt-1">
              Provide only your public <code className="font-mono">VITE_SUPABASE_URL</code> and public{' '}
              <code className="font-mono">anon</code> / <code className="font-mono">sb_publishable_*</code> key.
              Secret keys (<code className="font-mono">service_role</code>, <code className="font-mono">sb_secret_*</code>) are strictly blocked client-side.
            </p>
            {envConfigured && !forcedDemo && (
              <p className="mt-2 font-medium text-emerald-800">
                Build-time GitHub Actions environment variables are currently active.
              </p>
            )}
            {forcedDemo && (
              <p className="mt-2 font-medium text-amber-800">
                Demo Sandbox override is currently active in this browser.
              </p>
            )}
          </div>

          <form onSubmit={handleSaveSupabase} className="mt-4 space-y-4">
            <div>
              <label htmlFor="sb-url" className="block text-xs font-medium text-stone-700">
                Supabase Project URL
              </label>
              <input
                id="sb-url"
                type="url"
                value={sbUrl}
                onChange={(e) => setSbUrl(e.target.value)}
                disabled={envConfigured && !forcedDemo}
                placeholder="https://your-project-ref.supabase.co"
                className="mt-1 w-full rounded-xl border border-stone-300 px-3 py-2 text-sm font-mono disabled:bg-stone-100"
              />
            </div>

            <div>
              <label htmlFor="sb-anon" className="block text-xs font-medium text-stone-700">
                Supabase Public Anon / Publishable Key
              </label>
              <textarea
                id="sb-anon"
                rows={3}
                value={sbAnonKey}
                onChange={(e) => setSbAnonKey(e.target.value)}
                disabled={envConfigured && !forcedDemo}
                placeholder="sb_publishable_... or eyJhbGciOi..."
                className="mt-1 w-full rounded-xl border border-stone-300 px-3 py-2 text-xs font-mono disabled:bg-stone-100"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
              {mode === 'supabase' ? (
                <button
                  type="button"
                  onClick={handleUseDemoSandbox}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-2 text-xs font-semibold text-amber-900 hover:bg-amber-100"
                >
                  <Database className="h-3.5 w-3.5" aria-hidden="true" />
                  Switch to Local Demo Sandbox
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleUseLiveSupabase}
                  disabled={!envConfigured && (!sbUrl.trim() || !sbAnonKey.trim())}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-300 bg-emerald-50 px-3.5 py-2 text-xs font-semibold text-emerald-900 hover:bg-emerald-100 disabled:opacity-50"
                >
                  <Database className="h-3.5 w-3.5" aria-hidden="true" />
                  Reconnect Live Cloud Supabase
                </button>
              )}

              <button
                type="submit"
                disabled={envConfigured && !forcedDemo}
                className="rounded-xl bg-emerald-900 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-800 disabled:opacity-50"
              >
                Save Custom Supabase Config
              </button>
            </div>
          </form>
        </section>
      )}
    </div>
  );
}
