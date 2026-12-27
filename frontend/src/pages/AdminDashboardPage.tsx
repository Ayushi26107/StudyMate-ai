import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  ArrowLeft,
  BookOpen,
  Brain,
  CheckCircle2,
  FileText,
  HelpCircle,
  KeyRound,
  Layers,
  Loader2,
  Lock,
  MessageSquare,
  RefreshCw,
  Search,
  Shield,
  ShieldAlert,
  UserCheck,
  UserPlus,
  UserX,
  Users,
  X,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useAuth } from '../contexts/AuthContext';
import { useTheme } from '../contexts/ThemeContext';
import { useToast } from '../contexts/ToastContext';
import { api } from '../services/api';
import type { TokenResponse, User } from '../types';

interface AdminStatus {
  admin_claimed: boolean;
  admin_email: string;
  env_passcode_configured: boolean;
}

interface ActivityLogItem {
  id: number;
  user_id: number;
  user_email: string;
  user_name: string;
  action: string;
  details: string;
  created_at: string;
}

interface AdminOverview {
  total_users: number;
  active_users_24h: number;
  new_registrations_7d: number;
  total_logins: number;
  total_documents: number;
  total_chats: number;
  total_notes: number;
  total_quizzes: number;
  registrations_by_day: { date: string; label: string; count: number }[];
  recent_activity: ActivityLogItem[];
}

interface AdminUserRow extends User {
  documents_count: number;
  chats_count: number;
  notes_count: number;
  quizzes_count: number;
  flashcards_count: number;
}

interface AdminUserDetail {
  user: User;
  counts: {
    documents_count: number;
    chats_count: number;
    notes_count: number;
    quizzes_count: number;
    flashcards_count: number;
  };
  activity: ActivityLogItem[];
}

function formatDateTime(iso?: string | null) {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

function formatDate(iso?: string | null) {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

const ACTION_LABELS: Record<string, string> = {
  register: 'Registration',
  login: 'Sign in',
  logout: 'Sign out',
  admin_claim: 'Admin setup',
  status_change: 'Status change',
  account_deleted: 'Account deleted',
  document_upload: 'File upload',
  chat: 'New chat',
};

export function AdminDashboardPage() {
  const { user, setSession } = useAuth();
  const { theme } = useTheme();
  const { showToast } = useToast();
  const isLight = theme === 'light';

  const [status, setStatus] = useState<AdminStatus | null>(null);
  const [statusLoading, setStatusLoading] = useState(true);

  // Claim & passcode forms
  const [claimName, setClaimName] = useState('Admin');
  const [claimPassword, setClaimPassword] = useState('');
  const [claimConfirm, setClaimConfirm] = useState('');
  const [passcode, setPasscode] = useState('');
  const [authSubmitting, setAuthSubmitting] = useState(false);
  const [authError, setAuthError] = useState('');

  // Admin dashboard state
  const [overview, setOverview] = useState<AdminOverview | null>(null);
  const [users, setUsers] = useState<AdminUserRow[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [loadingData, setLoadingData] = useState(false);
  const [togglingUserId, setTogglingUserId] = useState<number | null>(null);

  // User inspector modal
  const [selectedUserId, setSelectedUserId] = useState<number | null>(null);
  const [selectedDetail, setSelectedDetail] = useState<AdminUserDetail | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);

  const isAdmin = user?.role === 'admin';

  const loadStatus = useCallback(async () => {
    setStatusLoading(true);
    try {
      const s = await api.get<AdminStatus>('/admin/status');
      setStatus(s);
    } catch {
      setStatus(null);
    } finally {
      setStatusLoading(false);
    }
  }, []);

  const loadAdminData = useCallback(async (q = '') => {
    setLoadingData(true);
    try {
      const [ov, userList] = await Promise.all([
        api.get<AdminOverview>('/admin/overview'),
        api.get<AdminUserRow[]>(`/admin/users${q.trim() ? `?q=${encodeURIComponent(q.trim())}` : ''}`),
      ]);
      setOverview(ov);
      setUsers(userList);
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Could not load admin metrics.', 'error');
    } finally {
      setLoadingData(false);
    }
  }, [showToast]);

  useEffect(() => {
    loadStatus();
  }, [loadStatus]);

  useEffect(() => {
    if (isAdmin) {
      loadAdminData(searchQuery);
    }
  }, [isAdmin]); // eslint-disable-line react-hooks/exhaustive-deps

  // Debounced user search
  useEffect(() => {
    if (!isAdmin) return;
    const t = setTimeout(() => {
      api
        .get<AdminUserRow[]>(`/admin/users${searchQuery.trim() ? `?q=${encodeURIComponent(searchQuery.trim())}` : ''}`)
        .then(setUsers)
        .catch(() => {});
    }, 220);
    return () => clearTimeout(t);
  }, [searchQuery, isAdmin]);

  const handleClaim = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    if (claimPassword.length < 8) {
      setAuthError('Password must be at least 8 characters long.');
      return;
    }
    if (claimPassword !== claimConfirm) {
      setAuthError('Passwords do not match.');
      return;
    }
    setAuthSubmitting(true);
    try {
      const res = await api.post<TokenResponse>('/admin/claim', {
        full_name: claimName.trim() || 'Admin',
        password: claimPassword,
      });
      setSession(res.access_token, res.user);
      setClaimPassword('');
      setClaimConfirm('');
      showToast('Admin account configured and signed in.', 'success');
      await loadStatus();
    } catch (err: unknown) {
      setAuthError(err instanceof Error ? err.message : 'Admin setup failed.');
    } finally {
      setAuthSubmitting(false);
    }
  };

  const handlePasscodeLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    setAuthSubmitting(true);
    try {
      const res = await api.post<TokenResponse>('/admin/passcode-login', { passcode });
      setSession(res.access_token, res.user);
      setPasscode('');
      showToast('Signed in to Admin Console.', 'success');
    } catch (err: unknown) {
      setAuthError(err instanceof Error ? err.message : 'Invalid admin passcode.');
    } finally {
      setAuthSubmitting(false);
    }
  };

  const openInspector = async (userId: number) => {
    setSelectedUserId(userId);
    setSelectedDetail(null);
    setLoadingDetail(true);
    try {
      const detail = await api.get<AdminUserDetail>(`/admin/users/${userId}`);
      setSelectedDetail(detail);
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Failed to load user profile.', 'error');
      setSelectedUserId(null);
    } finally {
      setLoadingDetail(false);
    }
  };

  const toggleUserStatus = async (row: AdminUserRow) => {
    setTogglingUserId(row.id);
    try {
      const updated = await api.patch<AdminUserRow>(`/admin/users/${row.id}/status`, {
        is_active: !row.is_active,
      });
      setUsers((prev) => prev.map((u) => (u.id === row.id ? updated : u)));
      if (selectedDetail?.user.id === row.id) {
        setSelectedDetail((prev) => (prev ? { ...prev, user: updated } : prev));
      }
      showToast(
        `${row.email} ${updated.is_active ? 'reactivated' : 'suspended'}.`,
        'success'
      );
      loadAdminData(searchQuery);
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Failed to update status.', 'error');
    } finally {
      setTogglingUserId(null);
    }
  };

  const inputClass = `w-full rounded-xl border px-3.5 py-2.5 text-sm transition-colors focus:outline-none focus:border-[var(--accent-mid)] ${
    isLight ? 'bg-white border-slate-200 text-slate-900' : 'bg-[#090a10] border-white/10 text-zinc-100'
  }`;

  // ==================== LOADING ====================
  if (statusLoading) {
    return (
      <div className="min-h-[60vh] flex items-center justify-center">
        <Loader2 className="w-6 h-6 animate-spin opacity-60" />
      </div>
    );
  }

  // ==================== UNAUTHORIZED / BOOTSTRAP ====================
  if (!isAdmin) {
    const showClaimForm = status && !status.admin_claimed;
    const showPasscodeForm = status && status.env_passcode_configured;

    return (
      <div className="min-h-[70vh] flex items-center justify-center px-4 py-10">
        <div className="w-full max-w-md glass-card rounded-2xl p-8 shadow-xl space-y-6 animate-fade-in">
          <div className="flex items-center justify-between">
            <Link to="/" className="flex items-center gap-2 font-display font-bold tracking-tight">
              <div className="w-8 h-8 rounded-lg accent-icon-bg flex items-center justify-center text-white">
                <Brain className="w-4 h-4" />
              </div>
              <span className="text-[15px]">StudyMate AI</span>
            </Link>
            <span className="accent-badge px-2.5 py-1 rounded-md text-xs font-semibold inline-flex items-center gap-1">
              <Shield className="w-3.5 h-3.5" />
              Admin
            </span>
          </div>

          {showClaimForm ? (
            <form onSubmit={handleClaim} className="space-y-4">
              <div>
                <h1 className="font-display text-xl font-bold tracking-tight">One-time admin setup</h1>
                <p className={`text-xs leading-relaxed mt-1 ${isLight ? 'text-slate-600' : 'text-zinc-400'}`}>
                  Set a strong password to claim administrator access for{' '}
                  <strong className="font-mono">{status.admin_email}</strong>. This setup locks permanently once completed.
                </p>
              </div>

              {authError && (
                <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-500 dark:text-rose-200">
                  {authError}
                </div>
              )}

              <div>
                <label className={`block text-xs font-medium mb-1 ${isLight ? 'text-slate-600' : 'text-zinc-400'}`}>
                  Admin email (locked)
                </label>
                <input type="email" readOnly value={status.admin_email} className={`${inputClass} opacity-70 font-mono`} />
              </div>

              <div>
                <label className={`block text-xs font-medium mb-1 ${isLight ? 'text-slate-600' : 'text-zinc-400'}`}>
                  Display name
                </label>
                <input
                  type="text"
                  required
                  value={claimName}
                  onChange={(e) => setClaimName(e.target.value)}
                  className={inputClass}
                />
              </div>

              <div>
                <label className={`block text-xs font-medium mb-1 ${isLight ? 'text-slate-600' : 'text-zinc-400'}`}>
                  Admin password (min 8 chars)
                </label>
                <input
                  type="password"
                  required
                  minLength={8}
                  autoComplete="new-password"
                  value={claimPassword}
                  onChange={(e) => setClaimPassword(e.target.value)}
                  placeholder="••••••••"
                  className={inputClass}
                />
              </div>

              <div>
                <label className={`block text-xs font-medium mb-1 ${isLight ? 'text-slate-600' : 'text-zinc-400'}`}>
                  Confirm password
                </label>
                <input
                  type="password"
                  required
                  minLength={8}
                  autoComplete="new-password"
                  value={claimConfirm}
                  onChange={(e) => setClaimConfirm(e.target.value)}
                  placeholder="••••••••"
                  className={inputClass}
                />
              </div>

              <button
                type="submit"
                disabled={authSubmitting}
                className="w-full py-2.5 rounded-xl glow-btn text-sm font-medium flex items-center justify-center gap-2 cursor-pointer"
              >
                {authSubmitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Lock className="w-4 h-4" />}
                Claim Admin Console
              </button>
            </form>
          ) : showPasscodeForm ? (
            <form onSubmit={handlePasscodeLogin} className="space-y-4">
              <div>
                <h1 className="font-display text-xl font-bold tracking-tight">Admin passcode sign-in</h1>
                <p className={`text-xs mt-1 ${isLight ? 'text-slate-600' : 'text-zinc-400'}`}>
                  Enter the configured administrator passcode for{' '}
                  <strong className="font-mono">{status.admin_email}</strong>.
                </p>
              </div>
              {authError && (
                <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-500 dark:text-rose-200">
                  {authError}
                </div>
              )}
              <div>
                <label className={`block text-xs font-medium mb-1 ${isLight ? 'text-slate-600' : 'text-zinc-400'}`}>
                  Passcode
                </label>
                <input
                  type="password"
                  required
                  value={passcode}
                  onChange={(e) => setPasscode(e.target.value)}
                  placeholder="Enter admin passcode"
                  className={inputClass}
                />
              </div>
              <button
                type="submit"
                disabled={authSubmitting}
                className="w-full py-2.5 rounded-xl glow-btn text-sm font-medium flex items-center justify-center gap-2 cursor-pointer"
              >
                {authSubmitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <KeyRound className="w-4 h-4" />}
                Unlock Admin Console
              </button>
            </form>
          ) : (
            <div className="space-y-4 text-center py-2">
              <div className="w-12 h-12 rounded-2xl bg-rose-500/12 text-rose-500 flex items-center justify-center mx-auto">
                <ShieldAlert className="w-6 h-6" />
              </div>
              <div className="space-y-1">
                <h1 className="font-display text-xl font-bold">Access restricted</h1>
                <p className={`text-xs leading-relaxed ${isLight ? 'text-slate-600' : 'text-zinc-400'}`}>
                  This console is restricted to verified administrator accounts ({status?.admin_email || 'configured admin'}).
                </p>
              </div>
              <div className="flex flex-wrap items-center justify-center gap-2 pt-2">
                <Link
                  to={user ? '/dashboard' : '/login'}
                  className="px-4 py-2 rounded-xl glow-btn text-xs font-medium inline-flex items-center gap-1.5"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  {user ? 'Back to Dashboard' : 'Sign in as Admin'}
                </Link>
              </div>
            </div>
          )}
        </div>
      </div>
    );
  }

  // ==================== AUTHENTICATED ADMIN CONSOLE ====================
  const kpiCards = [
    { label: 'Total users', value: overview?.total_users ?? 0, icon: Users },
    { label: 'Active (24h)', value: overview?.active_users_24h ?? 0, icon: Activity },
    { label: 'New (7 days)', value: overview?.new_registrations_7d ?? 0, icon: UserPlus },
    { label: 'Total sign-ins', value: overview?.total_logins ?? 0, icon: CheckCircle2 },
  ];

  const resourceStats = [
    { label: 'Documents', value: overview?.total_documents ?? 0, icon: FileText },
    { label: 'Chat sessions', value: overview?.total_chats ?? 0, icon: MessageSquare },
    { label: 'Notes created', value: overview?.total_notes ?? 0, icon: BookOpen },
    { label: 'Quiz attempts', value: overview?.total_quizzes ?? 0, icon: HelpCircle },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <span className="accent-badge inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md text-[11px] font-semibold mb-2">
            <Shield className="w-3 h-3" />
            Verified Admin Session
          </span>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight">Admin Console</h1>
          <p className={`text-sm mt-0.5 ${isLight ? 'text-slate-600' : 'text-zinc-400'}`}>
            Live registration counts, account status controls, and audit history. Private user study content is never exposed.
          </p>
        </div>
        <button
          type="button"
          onClick={() => loadAdminData(searchQuery)}
          disabled={loadingData}
          className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border text-xs font-medium transition-colors cursor-pointer ${
            isLight ? 'border-slate-200 hover:bg-slate-100' : 'border-white/10 hover:bg-white/5'
          }`}
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loadingData ? 'animate-spin' : ''}`} />
          Refresh
        </button>
      </div>

      {/* Primary KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {kpiCards.map(({ label, value, icon: Icon }) => (
          <div key={label} className="glass-card rounded-2xl p-5 flex items-start justify-between gap-3">
            <div>
              <p className={`text-xs font-medium ${isLight ? 'text-slate-500' : 'text-zinc-400'}`}>{label}</p>
              <p className="font-display text-3xl font-bold tabular-nums mt-1">{value}</p>
            </div>
            <div className="w-9 h-9 rounded-xl accent-surface flex items-center justify-center shrink-0" style={{ color: 'var(--accent-text)' }}>
              <Icon className="w-4 h-4" />
            </div>
          </div>
        ))}
      </div>

      {/* Chart + Resource Aggregates */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <div className="lg:col-span-2 glass-card rounded-2xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-base font-semibold">New registrations (last 7 days)</h2>
            <span className={`text-xs tabular-nums ${isLight ? 'text-slate-500' : 'text-zinc-400'}`}>
              {overview?.new_registrations_7d ?? 0} total
            </span>
          </div>
          <div className="h-56 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={overview?.registrations_by_day || []}>
                <CartesianGrid strokeDasharray="3 3" stroke={isLight ? 'rgba(15,23,42,0.08)' : 'rgba(255,255,255,0.08)'} />
                <XAxis dataKey="label" tick={{ fontSize: 11, fill: isLight ? '#475569' : '#9aa3b2' }} axisLine={false} tickLine={false} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: isLight ? '#475569' : '#9aa3b2' }} axisLine={false} tickLine={false} />
                <Tooltip
                  contentStyle={{
                    borderRadius: '12px',
                    border: isLight ? '1px solid #e2e8f0' : '1px solid rgba(255,255,255,0.12)',
                    background: isLight ? '#ffffff' : '#12141f',
                    color: isLight ? '#0f172a' : '#f4f4f6',
                    fontSize: '12px',
                  }}
                />
                <Bar dataKey="count" name="Registrations" fill="var(--accent-from)" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="glass-card rounded-2xl p-5 space-y-4">
          <h2 className="font-display text-base font-semibold">Workspace totals</h2>
          <div className="space-y-3">
            {resourceStats.map(({ label, value, icon: Icon }) => (
              <div
                key={label}
                className={`flex items-center justify-between px-3.5 py-2.5 rounded-xl border ${
                  isLight ? 'border-slate-200 bg-slate-50/70' : 'border-white/8 bg-white/[0.02]'
                }`}
              >
                <span className="flex items-center gap-2.5 text-sm">
                  <Icon className="w-4 h-4 opacity-65" />
                  {label}
                </span>
                <span className="font-display font-bold tabular-nums">{value}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Searchable Registered Users */}
      <section className="glass-card rounded-2xl overflow-hidden">
        <div className="p-5 border-b border-inherit flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-base font-semibold">Registered users</h2>
            <p className={`text-xs ${isLight ? 'text-slate-500' : 'text-zinc-400'}`}>
              {users.length} account{users.length === 1 ? '' : 's'} shown
            </p>
          </div>
          <div className="relative w-full sm:w-72">
            <Search className="w-4 h-4 opacity-45 absolute left-3 top-2.5" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search name, email, role..."
              className={`${inputClass} pl-9 py-2`}
            />
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className={`border-b border-inherit text-left text-xs ${isLight ? 'text-slate-500 bg-slate-50/60' : 'text-zinc-400 bg-white/[0.02]'}`}>
                <th className="px-5 py-3 font-medium">User</th>
                <th className="px-4 py-3 font-medium">Role</th>
                <th className="px-4 py-3 font-medium">Status</th>
                <th className="px-4 py-3 font-medium">Logins</th>
                <th className="px-4 py-3 font-medium">Last login</th>
                <th className="px-4 py-3 font-medium">Items</th>
                <th className="px-5 py-3 font-medium text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-inherit">
              {users.length === 0 ? (
                <tr>
                  <td colSpan={7} className={`px-5 py-8 text-center text-xs ${isLight ? 'text-slate-500' : 'text-zinc-500'}`}>
                    No matching users found.
                  </td>
                </tr>
              ) : (
                users.map((row) => (
                  <tr
                    key={row.id}
                    className={`transition-colors ${isLight ? 'hover:bg-slate-50' : 'hover:bg-white/[0.025]'}`}
                  >
                    <td className="px-5 py-3.5">
                      <button
                        type="button"
                        onClick={() => openInspector(row.id)}
                        className="text-left group cursor-pointer"
                      >
                        <p className="font-medium group-hover:underline">{row.full_name}</p>
                        <p className={`text-xs ${isLight ? 'text-slate-500' : 'text-zinc-400'}`}>{row.email}</p>
                      </button>
                    </td>
                    <td className="px-4 py-3.5">
                      <span
                        className={`inline-flex items-center px-2 py-0.5 rounded-md text-xs font-medium capitalize ${
                          row.role === 'admin'
                            ? 'accent-badge'
                            : isLight
                              ? 'bg-slate-100 text-slate-700'
                              : 'bg-white/8 text-zinc-300'
                        }`}
                      >
                        {row.role || 'user'}
                      </span>
                    </td>
                    <td className="px-4 py-3.5">
                      <span
                        className={`inline-flex items-center gap-1.5 text-xs font-medium ${
                          row.is_active ? 'text-emerald-500' : 'text-rose-500'
                        }`}
                      >
                        <span className={`w-1.5 h-1.5 rounded-full ${row.is_active ? 'bg-emerald-500' : 'bg-rose-500'}`} />
                        {row.is_active ? 'Active' : 'Suspended'}
                      </span>
                    </td>
                    <td className="px-4 py-3.5 tabular-nums text-xs font-medium">{row.login_count ?? 1}</td>
                    <td className={`px-4 py-3.5 tabular-nums text-xs ${isLight ? 'text-slate-600' : 'text-zinc-400'}`}>
                      {formatDateTime(row.last_login_at)}
                    </td>
                    <td className={`px-4 py-3.5 tabular-nums text-xs ${isLight ? 'text-slate-600' : 'text-zinc-400'}`}>
                      {row.documents_count} docs · {row.chats_count} chats
                    </td>
                    <td className="px-5 py-3.5 text-right space-x-2 whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => openInspector(row.id)}
                        className={`px-2.5 py-1.5 rounded-lg border text-xs font-medium transition-colors cursor-pointer ${
                          isLight ? 'border-slate-200 hover:bg-slate-100' : 'border-white/10 hover:bg-white/10'
                        }`}
                      >
                        Inspect
                      </button>
                      {row.role !== 'admin' && (
                        <button
                          type="button"
                          disabled={togglingUserId === row.id}
                          onClick={() => toggleUserStatus(row)}
                          className={`px-2.5 py-1.5 rounded-lg text-xs font-medium inline-flex items-center gap-1 transition-colors cursor-pointer ${
                            row.is_active
                              ? 'border border-rose-500/30 text-rose-500 hover:bg-rose-500/10'
                              : 'border border-emerald-500/30 text-emerald-500 hover:bg-emerald-500/10'
                          }`}
                        >
                          {row.is_active ? <UserX className="w-3.5 h-3.5" /> : <UserCheck className="w-3.5 h-3.5" />}
                          {row.is_active ? 'Suspend' : 'Activate'}
                        </button>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Recent Activity Audit Log */}
      <section className="glass-card rounded-2xl p-5 space-y-4">
        <h2 className="font-display text-base font-semibold">Recent activity &amp; login log</h2>
        {!overview?.recent_activity?.length ? (
          <p className={`text-xs ${isLight ? 'text-slate-500' : 'text-zinc-500'}`}>No activity events recorded yet.</p>
        ) : (
          <div className="divide-y divide-inherit max-h-80 overflow-y-auto">
            {overview.recent_activity.map((ev) => (
              <div key={ev.id} className="py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="accent-badge px-2 py-0.5 rounded font-medium shrink-0">
                    {ACTION_LABELS[ev.action] || ev.action}
                  </span>
                  <span className="font-medium truncate">{ev.user_email}</span>
                  <span className={`truncate ${isLight ? 'text-slate-500' : 'text-zinc-400'}`}>— {ev.details}</span>
                </div>
                <span className={`tabular-nums shrink-0 ${isLight ? 'text-slate-500' : 'text-zinc-500'}`}>
                  {formatDateTime(ev.created_at)}
                </span>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* User Inspector Modal */}
      {selectedUserId !== null && (
        <div
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setSelectedUserId(null)}
        >
          <div
            className="w-full max-w-lg glass-card rounded-2xl p-6 shadow-2xl space-y-5 max-h-[85vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="font-display text-lg font-bold">
                  {selectedDetail?.user.full_name || 'User profile'}
                </h3>
                <p className={`text-xs ${isLight ? 'text-slate-500' : 'text-zinc-400'}`}>
                  {selectedDetail?.user.email}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedUserId(null)}
                className={`p-1.5 rounded-lg ${isLight ? 'hover:bg-slate-100' : 'hover:bg-white/10'}`}
                aria-label="Close inspector"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {loadingDetail || !selectedDetail ? (
              <div className="py-10 flex justify-center">
                <Loader2 className="w-5 h-5 animate-spin opacity-60" />
              </div>
            ) : (
              <>
                <div className="grid grid-cols-2 gap-3 text-xs">
                  <div className={`p-3 rounded-xl border ${isLight ? 'border-slate-200' : 'border-white/8'}`}>
                    <p className="opacity-60">Academic level</p>
                    <p className="font-semibold mt-0.5">{selectedDetail.user.education_level || 'Undergraduate'}</p>
                  </div>
                  <div className={`p-3 rounded-xl border ${isLight ? 'border-slate-200' : 'border-white/8'}`}>
                    <p className="opacity-60">Language</p>
                    <p className="font-semibold mt-0.5">{selectedDetail.user.preferred_language}</p>
                  </div>
                  <div className={`p-3 rounded-xl border ${isLight ? 'border-slate-200' : 'border-white/8'}`}>
                    <p className="opacity-60">Registered</p>
                    <p className="font-semibold tabular-nums mt-0.5">{formatDate(selectedDetail.user.created_at)}</p>
                  </div>
                  <div className={`p-3 rounded-xl border ${isLight ? 'border-slate-200' : 'border-white/8'}`}>
                    <p className="opacity-60">Last login ({selectedDetail.user.login_count ?? 1}×)</p>
                    <p className="font-semibold tabular-nums mt-0.5">{formatDateTime(selectedDetail.user.last_login_at)}</p>
                  </div>
                </div>

                <div>
                  <p className="text-xs font-semibold mb-2">Study resource counts (metadata only)</p>
                  <div className="grid grid-cols-3 sm:grid-cols-5 gap-2 text-center">
                    {[
                      { label: 'Docs', val: selectedDetail.counts.documents_count, icon: FileText },
                      { label: 'Chats', val: selectedDetail.counts.chats_count, icon: MessageSquare },
                      { label: 'Notes', val: selectedDetail.counts.notes_count, icon: BookOpen },
                      { label: 'Quizzes', val: selectedDetail.counts.quizzes_count, icon: HelpCircle },
                      { label: 'Cards', val: selectedDetail.counts.flashcards_count, icon: Layers },
                    ].map(({ label, val }) => (
                      <div key={label} className={`rounded-xl border py-2.5 px-2 ${isLight ? 'border-slate-200 bg-slate-50/70' : 'border-white/8 bg-white/[0.02]'}`}>
                        <p className="font-display font-bold text-lg tabular-nums">{val}</p>
                        <p className="text-[10px] opacity-65">{label}</p>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="space-y-2">
                  <p className="text-xs font-semibold">Recent account events</p>
                  {selectedDetail.activity.length === 0 ? (
                    <p className="text-xs opacity-60">No events recorded for this user.</p>
                  ) : (
                    <div className="divide-y divide-inherit max-h-44 overflow-y-auto">
                      {selectedDetail.activity.map((ev) => (
                        <div key={ev.id} className="py-2 flex items-center justify-between gap-2 text-xs">
                          <span className="truncate">
                            <strong>{ACTION_LABELS[ev.action] || ev.action}</strong> — {ev.details}
                          </span>
                          <span className="tabular-nums opacity-60 shrink-0">{formatDateTime(ev.created_at)}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
