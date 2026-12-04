import React, { useState } from 'react';
import { ShieldCheck, Lock, Database, RefreshCw, AlertCircle, UserPlus, LogIn } from 'lucide-react';

export interface ClientAuthStatus {
  databaseConfigured: boolean;
  schemaReady: boolean;
  requiresSetup: boolean;
  envPasscodeConfigured: boolean;
  authenticated: boolean;
  admin: {
    id: number;
    email: string;
    name: string;
    role: string;
  } | null;
  error?: string;
}

interface AdminAuthPanelProps {
  authStatus: ClientAuthStatus;
  isChecking: boolean;
  sessionNotice?: string | null;
  onRetryCheck: () => void;
  onAuthenticated: (token: string, admin: NonNullable<ClientAuthStatus['admin']>) => void;
}

export const AdminAuthPanel: React.FC<AdminAuthPanelProps> = ({
  authStatus,
  isChecking,
  sessionNotice,
  onRetryCheck,
  onAuthenticated,
}) => {
  const [name, setName] = useState('Registry Administrator');
  const [email, setEmail] = useState('admin@uttarauniversity.edu.bd');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleSetupSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (password.length < 8) {
      setErrorMsg('Password must be at least 8 characters.');
      return;
    }
    if (password !== confirmPassword) {
      setErrorMsg('Passwords do not match.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch('/api/auth/setup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, email, password }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setErrorMsg(data.error || 'Could not create admin account.');
        return;
      }
      if (!data.token || !data.admin) {
        setErrorMsg('Unexpected response from authentication server.');
        return;
      }
      onAuthenticated(data.token, data.admin);
    } catch {
      setErrorMsg('Network error while creating admin account.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (!password) {
      setErrorMsg('Please enter your password or passcode.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setErrorMsg(data.error || 'Invalid credentials.');
        return;
      }
      if (!data.token || !data.admin) {
        setErrorMsg('Unexpected response from authentication server.');
        return;
      }
      onAuthenticated(data.token, data.admin);
    } catch {
      setErrorMsg('Network error while signing in.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
      <div className="w-full max-w-md bg-white border border-slate-200 rounded-2xl shadow-sm p-7">
        <div className="flex items-center gap-3 mb-6">
          <div className="w-10 h-10 rounded-xl bg-[#0044B8]/10 text-[#0044B8] flex items-center justify-center shrink-0">
            {!authStatus.databaseConfigured || !authStatus.schemaReady ? (
              <Database className="w-5 h-5" />
            ) : (
              <ShieldCheck className="w-5 h-5" />
            )}
          </div>
          <div>
            <h1 className="text-base font-bold text-slate-900 tracking-tight">
              Uttara ID Studio
            </h1>
            <p className="text-xs text-slate-500">
              Student Registry &amp; ID Card Administration
            </p>
          </div>
        </div>

        {!authStatus.databaseConfigured ? (
          <div className="space-y-4">
            <div className="rounded-xl bg-amber-50 border border-amber-200 p-4 text-xs text-amber-900 space-y-2">
              <p className="font-semibold">PostgreSQL Connection Required</p>
              <p className="leading-relaxed text-amber-800">
                Set the <code className="font-mono bg-amber-100 px-1 py-0.5 rounded">NETLIFY_DB_URL</code> environment
                variable using your read-write <code className="font-mono">netlifydb_owner</code> connection
                string in Settings → Secrets (or run <code className="font-mono">netlify dev</code> locally).
              </p>
            </div>
            <button
              type="button"
              onClick={onRetryCheck}
              disabled={isChecking}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-[#0044B8] hover:bg-[#003594] disabled:opacity-60 rounded-lg transition-colors cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isChecking ? 'animate-spin' : ''}`} />
              Check Connection
            </button>
          </div>
        ) : !authStatus.schemaReady ? (
          <div className="space-y-4">
            <div className="rounded-xl bg-blue-50 border border-blue-200 p-4 text-xs text-blue-950 space-y-2">
              <p className="font-semibold">Database Migrations Pending</p>
              <p className="leading-relaxed text-blue-900">
                PostgreSQL is reachable, but the schema tables are not initialized yet. Deploy to Netlify
                to automatically apply <code className="font-mono bg-blue-100 px-1 py-0.5 rounded">netlify/database/migrations/</code>,
                or run <code className="font-mono bg-blue-100 px-1 py-0.5 rounded">netlify database migrations apply</code> locally.
              </p>
              {authStatus.error && (
                <p className="text-[11px] text-blue-800 font-mono break-words">{authStatus.error}</p>
              )}
            </div>
            <button
              type="button"
              onClick={onRetryCheck}
              disabled={isChecking}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-[#0044B8] hover:bg-[#003594] disabled:opacity-60 rounded-lg transition-colors cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isChecking ? 'animate-spin' : ''}`} />
              Re-check Database Schema
            </button>
          </div>
        ) : authStatus.requiresSetup ? (
          <form onSubmit={handleSetupSubmit} className="space-y-4">
            <div className="rounded-xl bg-slate-50 border border-slate-200 p-3.5 text-xs text-slate-700">
              <p className="font-semibold text-slate-900">First-Time Admin Setup</p>
              <p className="mt-1 text-slate-600 leading-relaxed">
                Create the initial administrator account to manage student records, photos, QR codes, and ID templates.
              </p>
            </div>

            {errorMsg && (
              <div className="flex items-start gap-2 rounded-lg bg-red-50 border border-red-200 px-3 py-2.5 text-xs text-red-700">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{errorMsg}</span>
              </div>
            )}

            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-slate-700">Administrator Name</label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Registry Administrator"
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0044B8]/20 focus:border-[#0044B8]"
              />
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-slate-700">Admin Email</label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="admin@uttarauniversity.edu.bd"
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0044B8]/20 focus:border-[#0044B8]"
              />
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-slate-700">Password (min 8 chars)</label>
              <input
                type="password"
                required
                minLength={8}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Create a strong password"
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0044B8]/20 focus:border-[#0044B8]"
              />
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-slate-700">Confirm Password</label>
              <input
                type="password"
                required
                minLength={8}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Re-enter password"
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0044B8]/20 focus:border-[#0044B8]"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-[#0044B8] hover:bg-[#003594] disabled:opacity-60 rounded-lg transition-colors cursor-pointer"
            >
              <UserPlus className="w-3.5 h-3.5" />
              {submitting ? 'Creating Admin Account...' : 'Create Admin & Continue'}
            </button>
          </form>
        ) : (
          <form onSubmit={handleLoginSubmit} className="space-y-4">
            {(errorMsg || sessionNotice) && (
              <div className="flex items-start gap-2 rounded-lg bg-red-50 border border-red-200 px-3 py-2.5 text-xs text-red-700">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{errorMsg || sessionNotice}</span>
              </div>
            )}

            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-slate-700">Admin Email</label>
              <input
                type="email"
                required={!authStatus.envPasscodeConfigured}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="admin@uttarauniversity.edu.bd"
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0044B8]/20 focus:border-[#0044B8]"
              />
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-slate-700 flex items-center gap-1.5">
                <Lock className="w-3.5 h-3.5 text-slate-400" />
                {authStatus.envPasscodeConfigured ? 'Admin Passcode' : 'Password'}
              </label>
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={
                  authStatus.envPasscodeConfigured
                    ? 'Enter configured ADMIN_PASSCODE'
                    : 'Enter admin password'
                }
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0044B8]/20 focus:border-[#0044B8]"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-[#0044B8] hover:bg-[#003594] disabled:opacity-60 rounded-lg transition-colors cursor-pointer"
            >
              <LogIn className="w-3.5 h-3.5" />
              {submitting ? 'Signing In...' : 'Sign In to Registry'}
            </button>
          </form>
        )}
      </div>
    </div>
  );
};
