import crypto from 'node:crypto';
import { Router, type Response } from 'express';
import {
  ADMIN_EMAIL,
  hashPassword,
  isAdminClaimed,
  isAdminEnvPasscodeSet,
  requireAdmin,
  requireAuth,
  signAccessToken,
  type AuthedRequest,
} from '../auth.ts';
import {
  logActivity,
  nextId,
  nowISO,
  saveStoreNow,
  store,
  toPublicUser,
  type UserRecord,
} from '../store.ts';

const router = Router();

function sendError(res: Response, status: number, detail: string) {
  res.status(status).json({ detail });
}

function getUserResourceCounts(userId: number) {
  return {
    documents_count: store.documents.filter((d) => d.user_id === userId).length,
    chats_count: store.chatSessions.filter((s) => s.user_id === userId).length,
    notes_count: store.notes.filter((n) => n.user_id === userId).length,
    quizzes_count: store.quizAttempts.filter((a) => a.user_id === userId).length,
    flashcards_count: store.flashcards.filter((f) => f.user_id === userId).length,
  };
}

function sha256Digest(value: string): Buffer {
  return crypto.createHash('sha256').update(value, 'utf8').digest();
}

function ensureAdminAccount(fullName?: string, passwordHash?: string): UserRecord {
  let adminUser = store.users.find((u) => u.email.toLowerCase() === ADMIN_EMAIL);
  const now = nowISO();

  if (adminUser) {
    adminUser.role = 'admin';
    adminUser.is_active = true;
    adminUser.auth_provider = adminUser.auth_provider || 'local';
    if (fullName && fullName.trim().length >= 2) {
      adminUser.full_name = fullName.trim();
    }
    if (passwordHash) {
      adminUser.password_hash = passwordHash;
    }
    adminUser.login_count = (adminUser.login_count ?? 0) + 1;
    adminUser.last_login_at = now;
    if (!adminUser.privacy_accepted_at) adminUser.privacy_accepted_at = now;
  } else {
    adminUser = {
      id: nextId('users'),
      full_name: fullName && fullName.trim().length >= 2 ? fullName.trim() : 'Admin',
      email: ADMIN_EMAIL,
      password_hash: passwordHash || '',
      role: 'admin',
      auth_provider: 'local',
      preferred_language: 'English',
      difficulty_level: 'Advanced',
      education_level: 'Postgraduate',
      study_goal: 'Platform administration',
      daily_study_minutes: 120,
      is_active: true,
      login_count: 1,
      last_login_at: now,
      privacy_accepted_at: now,
      created_at: now,
    };
    store.users.push(adminUser);
  }

  return adminUser;
}

// Public status so /admin knows whether to show first-run claim, passcode login, or standard login
router.get('/admin/status', (_req, res) => {
  res.json({
    admin_claimed: isAdminClaimed(),
    admin_email: ADMIN_EMAIL,
    env_passcode_configured: isAdminEnvPasscodeSet(),
  });
});

// One-time atomic bootstrap route to claim the configured ADMIN_EMAIL with a strong password
router.post('/admin/claim', async (req, res) => {
  if (isAdminClaimed()) {
    return sendError(res, 409, 'Admin account has already been configured.');
  }

  const password = String(req.body?.password || '');
  const fullName = String(req.body?.full_name || 'Admin').trim();

  if (password.length < 8) {
    return sendError(res, 400, 'Admin password must be at least 8 characters long.');
  }

  const passwordHash = await hashPassword(password);
  const adminUser = ensureAdminAccount(fullName, passwordHash);

  store.adminConfig.claimed_admin_email = ADMIN_EMAIL;
  store.adminConfig.claimed_admin_password_hash = passwordHash;
  store.adminConfig.claimed_at = nowISO();

  logActivity(adminUser, 'admin_claim', 'Completed one-time admin account setup');
  saveStoreNow();

  const token = signAccessToken(adminUser.id);
  res.status(201).json({
    access_token: token,
    token_type: 'bearer',
    user: toPublicUser(adminUser),
  });
});

// Optional env-configured passcode login (ADMIN_PASSCODE secret)
router.post('/admin/passcode-login', async (req, res) => {
  const configuredPasscode = process.env.ADMIN_PASSCODE?.trim();
  if (!configuredPasscode) {
    return sendError(res, 404, 'Admin passcode login is not configured.');
  }

  const provided = String(req.body?.passcode || '');
  const matches = crypto.timingSafeEqual(sha256Digest(provided), sha256Digest(configuredPasscode));
  if (!matches) {
    return sendError(res, 401, 'Invalid admin passcode.');
  }

  const existing = store.users.find((u) => u.email.toLowerCase() === ADMIN_EMAIL);
  const fallbackHash = existing?.password_hash || (await hashPassword(crypto.randomBytes(24).toString('hex')));
  const adminUser = ensureAdminAccount(existing?.full_name || 'Admin', existing?.password_hash || fallbackHash);

  logActivity(adminUser, 'login', 'Signed in to Admin Console via passcode');
  saveStoreNow();

  const token = signAccessToken(adminUser.id);
  res.json({
    access_token: token,
    token_type: 'bearer',
    user: toPublicUser(adminUser),
  });
});

// ==================== PROTECTED ADMIN ENDPOINTS ====================

router.get('/admin/overview', requireAuth, requireAdmin, (_req: AuthedRequest, res) => {
  const now = Date.now();
  const dayMs = 24 * 60 * 60 * 1000;

  const totalUsers = store.users.length;
  const activeUsers24h = store.users.filter((u) => {
    const ts = u.last_login_at ? Date.parse(u.last_login_at) : 0;
    return ts > 0 && now - ts <= dayMs;
  }).length;
  const newRegistrations7d = store.users.filter((u) => {
    const ts = Date.parse(u.created_at);
    return Number.isFinite(ts) && now - ts <= 7 * dayMs;
  }).length;
  const totalLogins = store.users.reduce((acc, u) => acc + (u.login_count ?? 1), 0);

  // Build real 7-day registration series
  const registrationsByDay: Array<{ date: string; label: string; count: number }> = [];
  for (let i = 6; i >= 0; i--) {
    const d = new Date(now - i * dayMs);
    const isoDay = d.toISOString().slice(0, 10);
    const label = d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
    const count = store.users.filter((u) => u.created_at.slice(0, 10) === isoDay).length;
    registrationsByDay.push({ date: isoDay, label, count });
  }

  const recentActivity = [...store.activityLogs]
    .sort((a, b) => b.created_at.localeCompare(a.created_at))
    .slice(0, 30);

  res.json({
    total_users: totalUsers,
    active_users_24h: activeUsers24h,
    new_registrations_7d: newRegistrations7d,
    total_logins: totalLogins,
    total_documents: store.documents.length,
    total_chats: store.chatSessions.length,
    total_notes: store.notes.length,
    total_quizzes: store.quizAttempts.length,
    registrations_by_day: registrationsByDay,
    recent_activity: recentActivity,
  });
});

router.get('/admin/users', requireAuth, requireAdmin, (req: AuthedRequest, res) => {
  const q = String(req.query.q || '').trim().toLowerCase();

  const list = store.users
    .filter((u) => {
      if (!q) return true;
      return (
        u.full_name.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        (u.education_level || '').toLowerCase().includes(q) ||
        (u.role || 'user').toLowerCase().includes(q)
      );
    })
    .sort((a, b) => b.created_at.localeCompare(a.created_at))
    .map((u) => ({
      ...toPublicUser(u),
      ...getUserResourceCounts(u.id),
    }));

  res.json(list);
});

router.get('/admin/users/:userId', requireAuth, requireAdmin, (req: AuthedRequest, res) => {
  const userId = Number(req.params.userId);
  const target = store.users.find((u) => u.id === userId);
  if (!target) return sendError(res, 404, 'User not found.');

  const recentEvents = store.activityLogs
    .filter((ev) => ev.user_id === userId)
    .sort((a, b) => b.created_at.localeCompare(a.created_at))
    .slice(0, 20);

  res.json({
    user: toPublicUser(target),
    counts: getUserResourceCounts(userId),
    activity: recentEvents,
  });
});

router.patch('/admin/users/:userId/status', requireAuth, requireAdmin, (req: AuthedRequest, res) => {
  const userId = Number(req.params.userId);
  const target = store.users.find((u) => u.id === userId);
  if (!target) return sendError(res, 404, 'User not found.');

  const isActive = req.body?.is_active;
  if (typeof isActive !== 'boolean') {
    return sendError(res, 400, 'Boolean field is_active is required.');
  }

  if (target.id === req.user!.id && !isActive) {
    return sendError(res, 400, 'You cannot suspend your own admin account.');
  }
  if (target.role === 'admin' && !isActive) {
    return sendError(res, 400, 'Administrator accounts cannot be suspended.');
  }

  target.is_active = isActive;
  logActivity(
    req.user!,
    'status_change',
    `${isActive ? 'Reactivated' : 'Suspended'} account ${target.email}`
  );
  saveStoreNow();

  res.json({
    ...toPublicUser(target),
    ...getUserResourceCounts(target.id),
  });
});

export default router;
