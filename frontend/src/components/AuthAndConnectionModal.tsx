import { useEffect, useState } from 'react';
import { Database, Github, KeyRound, RefreshCw, ShieldCheck, UserCheck, X } from 'lucide-react';
import type { Member } from '../schemas/index.ts';
import type { ConnectionMode } from '../services/libraryService.ts';
import {
  getEnvSupabaseConfig,
  getRuntimeSupabaseConfig,
  saveRuntimeSupabaseConfig,
} from '../services/supabaseClient.ts';
import { DEMO_USER_IDS } from '../services/demoSeed.ts';

interface AuthAndConnectionModalProps {
  isOpen: boolean;
  onClose: () => void;
  mode: ConnectionMode;
  currentMember: Member | null;
  onSignInPassword: (email: string, password: string) => Promise<void>;
  onSignUpPassword: (email: string, password: string, fullName: string) => Promise<void>;
  onSignInGitHub: () => Promise<void>;
  onSignOut: () => Promise<void>;
  onSwitchDemoRole: (memberId: string | null) => void;
  onResetDemoData: () => void;
  onConnectionChanged: () => void;
}

const DEMO_ACCOUNTS = [
  { id: null, label: 'Public Guest (Unauthenticated)', role: 'anon' },
  { id: DEMO_USER_IDS.ananya, label: 'Ananya Iyer (ananya@nalanda.in)', role: 'patron' },
  { id: DEMO_USER_IDS.meera, label: 'Meera Chatterjee · Has Overdue & Fine', role: 'patron' },
  { id: DEMO_USER_IDS.librarian, label: 'Raghavendra Kulkarni (raghav@nalanda.in)', role: 'librarian' },
  { id: DEMO_USER_IDS.admin, label: 'Arundhati Deshmukh (arundhati@nalanda.in)', role: 'admin' },
];

export function AuthAndConnectionModal({
  isOpen,
  onClose,
  mode,
  currentMember,
  onSignInPassword,
  onSignUpPassword,
  onSignInGitHub,
  onSignOut,
  onSwitchDemoRole,
  onResetDemoData,
  onConnectionChanged,
}: AuthAndConnectionModalProps) {
  const [tab, setTab] = useState<'auth' | 'supabase'>('auth');
  const [authMode, setAuthMode] = useState<'signin' | 'signup'>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [sbUrl, setSbUrl] = useState('');
  const [sbAnonKey, setSbAnonKey] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  const envConfigured = Boolean(getEnvSupabaseConfig());

  useEffect(() => {
    if (!isOpen) return;
    const existing = getRuntimeSupabaseConfig();
    setSbUrl(existing?.url ?? '');
    setSbAnonKey(existing?.anonKey ?? '');
    setError(null);
    setInfo(null);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyEscape(onKey));
    return () => window.removeEventListener('keydown', handleKeyEscape(onKey));
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setInfo(null);
    try {
      if (authMode === 'signin') {
        await onSignInPassword(email, password);
        onClose();
      } else {
        await onSignUpPassword(email, password, fullName);
        setInfo('Account created! You are signed in.');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveSupabase = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      if (!sbUrl.trim() || !sbAnonKey.trim()) {
        saveRuntimeSupabaseConfig(null);
      } else {
        saveRuntimeSupabaseConfig({ url: sbUrl.trim(), anonKey: sbAnonKey.trim() });
      }
      onConnectionChanged();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Invalid Supabase configuration.');
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-stone-950/60 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-title"
    >
      <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-stone-200 bg-white p-6 shadow-xl">
        <div className="flex items-center justify-between border-b border-stone-200 pb-3">
          <div className="flex items-center gap-2">
            <KeyRound className="h-5 w-5 text-emerald-800" aria-hidden="true" />
            <h2 id="auth-modal-title" className="text-lg font-semibold text-stone-900">
              Account & Supabase Connection
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close authentication modal"
            className="rounded-lg p-1.5 text-stone-600 hover:bg-stone-100 hover:text-stone-900"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="mt-4 flex gap-2 border-b border-stone-200 pb-3">
          <button
            type="button"
            onClick={() => setTab('auth')}
            className={`rounded-lg px-3 py-1.5 text-sm font-medium ${
              tab === 'auth'
                ? 'bg-emerald-900 text-white'
                : 'bg-stone-100 text-stone-700 hover:bg-stone-200'
            }`}
          >
            Sign In / Role
          </button>
          <button
            type="button"
            onClick={() => setTab('supabase')}
            className={`rounded-lg px-3 py-1.5 text-sm font-medium ${
              tab === 'supabase'
                ? 'bg-emerald-900 text-white'
                : 'bg-stone-100 text-stone-700 hover:bg-stone-200'
            }`}
          >
            Supabase Backend Config
          </button>
        </div>

        {error && (
          <div className="mt-3 rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-900">
            {error}
          </div>
        )}
        {info && (
          <div className="mt-3 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-900">
            {info}
          </div>
        )}

        {tab === 'auth' ? (
          <div className="mt-4 space-y-5">
            {currentMember && (
              <div className="flex items-center justify-between rounded-xl border border-emerald-200 bg-emerald-50/70 p-3.5">
                <div>
                  <p className="text-sm font-semibold text-stone-900">
                    {currentMember.full_name}{' '}
                    <span className="font-mono text-xs text-emerald-900">
                      ({currentMember.member_code})
                    </span>
                  </p>
                  <p className="text-xs text-stone-700">
                    Role: <strong className="uppercase">{currentMember.role}</strong> ·{' '}
                    {currentMember.email}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={async () => {
                    await onSignOut();
                    onClose();
                  }}
                  className="rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-xs font-medium text-stone-800 hover:bg-stone-100"
                >
                  Sign Out
                </button>
              </div>
            )}

            {mode === 'demo' && (
              <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <UserCheck className="h-4 w-4 text-amber-900" aria-hidden="true" />
                    <span className="text-sm font-semibold text-amber-950">
                      Interactive Local Sandbox Role Switcher
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      onResetDemoData();
                      setInfo('Demo sandbox database reset to initial seed state.');
                    }}
                    className="inline-flex items-center gap-1 rounded-md border border-amber-300 bg-white px-2.5 py-1 text-xs font-medium text-amber-900 hover:bg-amber-100"
                  >
                    <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                    Reset Seed
                  </button>
                </div>
                <p className="mt-1 text-xs text-amber-900">
                  Switch active user to test PostgreSQL RLS boundaries across Guest, Patron, Librarian, and Admin views.
                </p>
                <div className="mt-3 grid gap-2">
                  {DEMO_ACCOUNTS.map((acct) => {
                    const active = (currentMember?.id ?? null) === acct.id;
                    return (
                      <button
                        key={acct.label}
                        type="button"
                        onClick={() => {
                          onSwitchDemoRole(acct.id);
                          onClose();
                        }}
                        className={`flex items-center justify-between rounded-lg border px-3 py-2 text-left text-xs transition ${
                          active
                            ? 'border-emerald-800 bg-emerald-900 text-white'
                            : 'border-stone-200 bg-white text-stone-800 hover:bg-stone-50'
                        }`}
                      >
                        <span className="font-medium">{acct.label}</span>
                        <span className="rounded px-1.5 py-0.5 font-mono text-[11px] uppercase opacity-90">
                          {acct.role}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="space-y-3 border-t border-stone-200 pt-4">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-stone-900">
                  {mode === 'supabase'
                    ? 'Supabase Auth Sign In'
                    : 'Sign In / Register (Demo or Live Supabase)'}
                </h3>
                <button
                  type="button"
                  onClick={() => setAuthMode(authMode === 'signin' ? 'signup' : 'signin')}
                  className="text-xs font-medium text-emerald-800 hover:underline"
                >
                  {authMode === 'signin' ? 'Need an account? Sign Up' : 'Have an account? Sign In'}
                </button>
              </div>

              <button
                type="button"
                onClick={async () => {
                  setBusy(true);
                  try {
                    await onSignInGitHub();
                    if (mode === 'demo') onClose();
                  } catch (err) {
                    setError(err instanceof Error ? err.message : 'GitHub OAuth failed');
                  } finally {
                    setBusy(false);
                  }
                }}
                disabled={busy}
                className="flex w-full items-center justify-center gap-2 rounded-lg border border-stone-300 bg-stone-900 px-4 py-2 text-sm font-medium text-white hover:bg-stone-800 disabled:opacity-50"
              >
                <Github className="h-4 w-4" aria-hidden="true" />
                Continue with GitHub OAuth
              </button>

              <form onSubmit={handleAuthSubmit} className="space-y-3">
                {authMode === 'signup' && (
                  <div>
                    <label htmlFor="auth-fullname" className="block text-xs font-medium text-stone-700">
                      Full Name
                    </label>
                    <input
                      id="auth-fullname"
                      type="text"
                      required
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
                    />
                  </div>
                )}
                <div>
                  <label htmlFor="auth-email" className="block text-xs font-medium text-stone-700">
                    Email
                  </label>
                  <input
                    id="auth-email"
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="ananya@nalanda.in"
                    className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label htmlFor="auth-password" className="block text-xs font-medium text-stone-700">
                    Password
                  </label>
                  <input
                    id="auth-password"
                    type="password"
                    required={mode === 'supabase'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
                  />
                </div>
                <button
                  type="submit"
                  disabled={busy}
                  className="w-full rounded-lg bg-emerald-900 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-800 disabled:opacity-50"
                >
                  {authMode === 'signin' ? 'Sign In with Email' : 'Create Patron Account'}
                </button>
              </form>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSaveSupabase} className="mt-4 space-y-4">
            <div className="rounded-xl border border-stone-200 bg-stone-50 p-3.5 text-xs text-stone-700">
              <div className="flex items-center gap-1.5 font-semibold text-stone-900">
                <ShieldCheck className="h-4 w-4 text-emerald-800" aria-hidden="true" />
                Free-Tier Supabase Connection & Secret Hygiene
              </div>
              <p className="mt-1">
                Provide your public <code className="font-mono">VITE_SUPABASE_URL</code> and public{' '}
                <code className="font-mono">anon</code> key. The browser enforces a strict check blocking any{' '}
                <code className="font-mono">service_role</code> key.
              </p>
              {envConfigured && (
                <p className="mt-1.5 font-medium text-emerald-800">
                  Build-time GitHub Actions variables are currently active.
                </p>
              )}
            </div>

            <div>
              <label htmlFor="sb-url" className="block text-xs font-medium text-stone-700">
                Supabase Project URL
              </label>
              <input
                id="sb-url"
                type="url"
                value={sbUrl}
                onChange={(e) => setSbUrl(e.target.value)}
                disabled={envConfigured}
                placeholder="https://your-project-ref.supabase.co"
                className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm font-mono disabled:bg-stone-100"
              />
            </div>

            <div>
              <label htmlFor="sb-anon" className="block text-xs font-medium text-stone-700">
                Supabase Public Anon Key
              </label>
              <textarea
                id="sb-anon"
                rows={3}
                value={sbAnonKey}
                onChange={(e) => setSbAnonKey(e.target.value)}
                disabled={envConfigured}
                placeholder="eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9..."
                className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-xs font-mono disabled:bg-stone-100"
              />
            </div>

            <div className="flex items-center justify-between gap-2 pt-2">
              <button
                type="button"
                disabled={envConfigured}
                onClick={() => {
                  saveRuntimeSupabaseConfig(null);
                  setSbUrl('');
                  setSbAnonKey('');
                  onConnectionChanged();
                  onClose();
                }}
                className="inline-flex items-center gap-1.5 rounded-lg border border-stone-300 px-3 py-2 text-xs font-medium text-stone-700 hover:bg-stone-50 disabled:opacity-50"
              >
                <Database className="h-3.5 w-3.5" aria-hidden="true" />
                Use Local Demo Sandbox
              </button>
              <button
                type="submit"
                disabled={envConfigured}
                className="rounded-lg bg-emerald-900 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-800 disabled:opacity-50"
              >
                Connect to Supabase
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}

function handleKeyEscape(fn: (e: KeyboardEvent) => void) {
  return fn;
}
