import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import type { NextFunction, Request, Response } from 'express';
import { createServer as createViteServer } from 'vite';
import { INITIAL_PRIVACY_SETTINGS } from './src/data/seedData.ts';
import type {
  ModerationCase,
  PostComment,
  PostItem,
  UserAccount,
  UserRole,
} from './src/types/hamnava.ts';
import {
  extractHashtags,
  getRoleLabel,
  getVerdictLabel,
  toPersianDigits,
  validatePostInput,
} from './src/utils/hamnavaLogic.ts';
import { getDb, resetDb, saveDb, UPLOADS_DIR } from './server/db.ts';
import type { ServerDatabase, StoredSession } from './server/db.ts';
import {
  ADMIN_PHONE,
  createSessionToken,
  detectImageExtensionFromMagic,
  drawWinnersCrypto,
  hashPassword,
  hashToken,
  isAdminPhone,
  isSafeImageUrl,
  isValidIranPhone,
  isVideoContent,
  MAX_UPLOAD_BYTES,
  normalizePhone,
  safeResolveInside,
  sanitizeContestForClient,
  sanitizeTextInput,
  timingSafeStringEqual,
  verifyPassword,
} from './server/security.ts';

function readCliArg(name: string): string | undefined {
  const idx = process.argv.indexOf(name);
  if (idx !== -1 && process.argv[idx + 1]) return process.argv[idx + 1];
  const eq = process.argv.find((a) => a.startsWith(`${name}=`));
  return eq ? eq.slice(name.length + 1) : undefined;
}

const PORT = Number(readCliArg('--port') || process.env.PORT) || 3000;
const HOST = readCliArg('--host') || '0.0.0.0';
const isProduction = process.env.NODE_ENV === 'production';

// Extend Express Request safely
interface AuthRequest extends Request {
  session?: StoredSession | null;
  authUser?: UserAccount | null;
}

const sseClients = new Set<Response>();

function broadcastEvent(scope: string): void {
  const payload = `data: ${JSON.stringify({ type: 'state_updated', scope, ts: Date.now() })}\n\n`;
  for (const res of sseClients) {
    try {
      res.write(payload);
    } catch {
      sseClients.delete(res);
    }
  }
}

function addAudit(
  db: ServerDatabase,
  actor: string,
  action: string,
  kind: 'info' | 'warning' | 'success' = 'info'
): void {
  db.auditLogs.unshift({
    id: `al-${Date.now()}-${crypto.randomInt(100, 999)}`,
    actor,
    action,
    createdAt: 'هم‌اکنون',
    kind,
  });
  if (db.auditLogs.length > 80) db.auditLogs.length = 80;
}

function isMhabibUser(user: { handle?: string; phone?: string } | null | undefined): boolean {
  if (!user) return false;
  const h = (user.handle || '').toLowerCase().replace(/^@/, '');
  return h === 'mhabib70' || isAdminPhone(user.phone);
}

function ensureAdminPhoneBinding(db: ServerDatabase): UserAccount {
  const mhabib = db.users.find((u) => (u.handle || '').toLowerCase().replace(/^@/, '') === 'mhabib70');
  if (mhabib) {
    mhabib.role = 'super_admin';
    mhabib.verified = true;
    mhabib.status = 'verified';
  }

  let adminUser = db.users.find((u) => isAdminPhone(u.phone) || (u.handle || '').toLowerCase().replace(/^@/, '') === 'mhabib70');
  if (!adminUser) {
    adminUser = db.users.find((u) => u.role === 'super_admin');
  }
  if (!adminUser) {
    adminUser = {
      id: 'u-admin',
      name: 'مدیر ارشد میدان‌یار',
      handle: '@meydanyar_admin',
      phone: ADMIN_PHONE,
      bio: 'مدیر کل سامانه میدان‌یار',
      city: 'ایران',
      website: 'meydanyar.ir',
      joinedAt: 'فروردین ۱۴۰۱',
      avatarInitials: 'می',
      avatarTint: '#006B47',
      isOnline: true,
      verified: true,
      role: 'super_admin',
      status: 'verified',
      followersCount: 0,
      followingCount: 0,
      postsCount: 0,
      contestsWon: 0,
      contestsEntered: 0,
      warningsCount: 0,
      trustScore: 100,
      title: 'مدیر کل سامانه',
    };
    db.users.unshift(adminUser);
  }
  adminUser.phone = ADMIN_PHONE;
  adminUser.role = 'super_admin';
  adminUser.verified = true;
  adminUser.status = 'verified';

  // Ensure other super_admins remain valid
  for (const u of db.users) {
    if (u.id !== adminUser.id && (u.handle || '').toLowerCase().replace(/^@/, '') === 'mhabib70') {
      u.role = 'super_admin';
      u.verified = true;
    }
  }
  return adminUser;
}

function isAdminPasscodeConfigured(): boolean {
  return Boolean(process.env.ADMIN_PASSCODE && process.env.ADMIN_PASSCODE.trim().length > 0);
}

function isAdminSetupRequired(db: ServerDatabase): boolean {
  return !isAdminPasscodeConfigured() && !db.adminPasswordHash;
}

function pruneExpiredSessions(db: ServerDatabase): void {
  const now = Date.now();
  db.authSessions = db.authSessions.filter((s) => s.expiresAt > now);
}

function resolveSession(req: AuthRequest, _res: Response, next: NextFunction): void {
  const header = req.headers.authorization;
  req.session = null;
  req.authUser = null;
  if (header && header.startsWith('Bearer ')) {
    const token = header.slice(7).trim();
    if (token) {
      const db = getDb();
      pruneExpiredSessions(db);
      const tokenHash = hashToken(token);
      const found = db.authSessions.find((s) => s.tokenHash === tokenHash);
      if (found) {
        const user = db.users.find((u) => u.id === found.userId) ?? null;
        if (user && user.status !== 'suspended') {
          const validAdmin = Boolean(found.isAdmin || isMhabibUser(user) || user.role === 'super_admin');
          req.session = { ...found, isAdmin: validAdmin };
          req.authUser = user;
        }
      }
    }
  }
  next();
}

function requireAuth(req: AuthRequest, res: Response, next: NextFunction): void {
  if (!req.session || !req.authUser) {
    res.status(401).json({ error: 'برای انجام این کار ابتدا وارد حساب کاربری خود شوید.' });
    return;
  }
  next();
}

function requireAdmin(req: AuthRequest, res: Response, next: NextFunction): void {
  if (!req.session?.isAdmin && !isMhabibUser(req.authUser) && req.authUser?.role !== 'super_admin') {
    res.status(403).json({ error: 'دسترسی به پنل مدیریت فقط با حساب مجاز امکان‌پذیر است.' });
    return;
  }
  next();
}

function stripPhone(u: UserAccount): UserAccount {
  const { phone: _ignored, ...rest } = u;
  return rest;
}

function serializeBootstrap(db: ServerDatabase, req: AuthRequest) {
  const userId = req.authUser?.id ?? null;
  const isAdmin = Boolean(
    (req.session?.isAdmin || isMhabibUser(req.authUser)) &&
      req.authUser &&
      (isAdminPhone(req.authUser.phone) || isMhabibUser(req.authUser) || req.authUser.role === 'super_admin')
  );
  const blockedIds = userId ? db.blockedByUser[userId] ?? [] : [];
  const mutedIds = userId ? db.mutedByUser[userId] ?? [] : [];
  const followingIds = userId
    ? db.followingByUser[userId] ?? []
    : db.users.filter((u) => u.isFollowing).map((u) => u.id);

  // Never expose phone numbers to guests or non-admins
  const publicUsers = db.users.map((u) => {
    const base = {
      ...u,
      isFollowing: followingIds.includes(u.id),
    };
    return isAdmin || u.id === userId ? base : stripPhone(base);
  });

  const currentUser = req.authUser
    ? publicUsers.find((u) => u.id === req.authUser?.id) ?? stripPhone(req.authUser)
    : publicUsers.find((u) => !isAdminPhone(u.phone)) ?? publicUsers[0];

  const contests = db.contests.map((c) =>
    sanitizeContestForClient(c, { isAdmin, userId })
  );

  const userById = new Map(publicUsers.map((u) => [u.id, u]));
  const userByName = new Map(publicUsers.map((u) => [u.name, u]));
  const groupByName = new Map(db.groups.map((g) => [g.name, g]));

  // Filter out blocked users' posts from personal feed and enrich live avatar URLs
  const posts = db.posts
    .filter((p) => !blockedIds.includes(p.authorId))
    .map((p) => {
      const author = userById.get(p.authorId) ?? userByName.get(p.authorName);
      return {
        ...p,
        authorAvatarUrl: author?.avatarUrl || p.authorAvatarUrl,
        dislikes: p.dislikes ?? 0,
        hearts: p.hearts ?? Math.max(0, Math.floor(p.likes * 0.6)),
      };
    });

  const comments = db.comments
    .filter((c) => !blockedIds.includes(c.authorId))
    .map((c) => {
      const author = userById.get(c.authorId) ?? userByName.get(c.authorName);
      return {
        ...c,
        authorAvatarUrl: author?.avatarUrl || c.authorAvatarUrl,
      };
    });

  const conversations = req.authUser
    ? db.conversations.map((conv) => {
        const u = userByName.get(conv.participantName);
        const g = conv.isGroup ? groupByName.get(conv.participantName) : undefined;
        return {
          ...conv,
          participantAvatarUrl: conv.participantAvatarUrl || u?.avatarUrl || g?.coverUrl,
        };
      })
    : [];

  const notifications = req.authUser
    ? db.notifications.map((n) => {
        const u = userByName.get(n.actorName);
        return {
          ...n,
          actorAvatarUrl: n.actorAvatarUrl || u?.avatarUrl,
        };
      })
    : [];

  return {
    auth: {
      isAuthenticated: Boolean(req.authUser && req.session),
      isAdmin,
      adminSetupRequired: isAdminSetupRequired(db),
      currentUser,
    },
    users: publicUsers,
    posts,
    comments,
    conversations,
    notifications,
    friendRequests: req.authUser ? db.friendRequests : [],
    groups: db.groups,
    events: db.events,
    contests,
    cases: isAdmin ? db.cases : [],
    groupReports: isAdmin ? db.groupReports : [],
    verificationRequests: isAdmin ? db.verificationRequests : [],
    auditLogs: isAdmin ? db.auditLogs : [],
    systemSettings: db.systemSettings,
    privacySettings:
      (userId && db.privacyByUser[userId]) || INITIAL_PRIVACY_SETTINGS,
    sessions: req.authUser ? db.sessionsList : [],
    drafts: userId ? db.draftsByUser[userId] ?? [] : [],
    blockedUserIds: blockedIds,
    mutedUserIds: mutedIds,
  };
}

function makeAvatarInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[parts.length - 1][0]}`;
  }
  return name.trim().slice(0, 2) || 'کا';
}

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '8mb' }));
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'same-origin');
    next();
  });
  app.use(resolveSession);

  // Initialize DB file eagerly on boot and enforce admin phone binding
  const bootDb = getDb();
  ensureAdminPhoneBinding(bootDb);
  saveDb(bootDb);

  // --- Safe Uploaded Image Serving ---
  app.get('/uploads/:filename', (req, res) => {
    const resolved = safeResolveInside(UPLOADS_DIR, req.params.filename);
    if (!resolved || !fs.existsSync(resolved)) {
      res.status(404).send('Not found');
      return;
    }
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'public, max-age=86400');
    res.sendFile(resolved);
  });

  // --- Real-Time SSE Stream ---
  app.get('/api/events', (req, res) => {
    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();
    res.write(`data: ${JSON.stringify({ type: 'connected', ts: Date.now() })}\n\n`);
    sseClients.add(res);
    const keepAlive = setInterval(() => {
      try {
        res.write(': heartbeat\n\n');
      } catch {
        clearInterval(keepAlive);
        sseClients.delete(res);
      }
    }, 25000);
    req.on('close', () => {
      clearInterval(keepAlive);
      sseClients.delete(res);
    });
  });

  // --- Bootstrap / Initial Sync ---
  app.get('/api/bootstrap', (req: AuthRequest, res) => {
    const db = getDb();
    res.json(serializeBootstrap(db, req));
  });

  // --- Authentication Routes (Phone-first + Handle support, scrypt + Bearer Token) ---
  app.post('/api/auth/register', (req, res) => {
    const db = getDb();
    if (!db.systemSettings.openRegistration) {
      res.status(403).json({ error: 'ثبت‌نام کاربران جدید موقتاً غیرفعال است.' });
      return;
    }
    const name = sanitizeTextInput(req.body?.name, 60);
    const phone = normalizePhone(req.body?.phone);
    const rawHandle = sanitizeTextInput(req.body?.handle || req.body?.identifier, 40)
      .replace(/^@/, '')
      .replace(/[^a-zA-Z0-9_]/g, '')
      .toLowerCase();
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    const city = sanitizeTextInput(req.body?.city, 50) || 'تهران، ایران';

    if (name.length < 3) {
      res.status(400).json({ error: 'نام و نام خانوادگی باید حداقل ۳ نویسه باشد.' });
      return;
    }
    if (!isValidIranPhone(phone)) {
      res.status(400).json({ error: 'شماره تلفن همراه معتبر وارد کنید (مثلاً 09123456789).' });
      return;
    }
    if (isAdminPhone(phone)) {
      res.status(403).json({ error: 'این شماره مخصوص مدیر کل سیستم است. از بخش ورود استفاده کنید.' });
      return;
    }
    if (rawHandle.length < 3) {
      res.status(400).json({ error: 'نام کاربری انگلیسی باید حداقل ۳ حرف/عدد باشد.' });
      return;
    }
    if (password.length < 6) {
      res.status(400).json({ error: 'رمز عبور باید حداقل ۶ نویسه باشد.' });
      return;
    }

    const handle = `@${rawHandle}`;
    if (db.credentials[rawHandle] || db.users.some((u) => u.handle.toLowerCase() === handle)) {
      res.status(409).json({ error: 'این نام کاربری قبلاً ثبت شده است.' });
      return;
    }
    if (db.credentials[phone] || db.users.some((u) => normalizePhone(u.phone) === phone)) {
      res.status(409).json({ error: 'این شماره تلفن قبلاً ثبت شده است.' });
      return;
    }

    const userId = `u-${Date.now()}-${crypto.randomInt(100, 999)}`;
    const newUser: UserAccount = {
      id: userId,
      name,
      handle,
      phone,
      bio: 'عضو تازه شبکه اجتماعی میدان‌یار',
      city,
      joinedAt: 'هم‌اکنون',
      avatarInitials: makeAvatarInitials(name),
      avatarTint: '#006B47',
      isOnline: true,
      verified: false,
      role: 'user',
      status: 'active',
      followersCount: 0,
      followingCount: 0,
      postsCount: 0,
      contestsWon: 0,
      contestsEntered: 0,
      warningsCount: 0,
      trustScore: 80,
      title: 'شهروند میدان‌یار',
    };

    const passwordHash = hashPassword(password);
    db.users.unshift(newUser);
    db.credentials[rawHandle] = { userId, passwordHash };
    db.credentials[phone] = { userId, passwordHash };
    db.privacyByUser[userId] = structuredClone(INITIAL_PRIVACY_SETTINGS);
    db.followingByUser[userId] = [];

    const token = createSessionToken();
    db.authSessions.push({
      tokenHash: hashToken(token),
      userId,
      isAdmin: false,
      createdAt: Date.now(),
      expiresAt: Date.now() + 1000 * 60 * 60 * 24 * 7,
      device: sanitizeTextInput(req.headers['user-agent'], 80) || 'مرورگر وب',
    });

    addAudit(db, name, `ثبت‌نام کاربر جدید با شناسه ${handle}`, 'success');
    saveDb(db);
    broadcastEvent('users');

    res.status(201).json({
      token,
      user: newUser,
      isAdmin: false,
    });
  });

  app.post('/api/auth/login', (req, res) => {
    const db = getDb();
    const rawInput = sanitizeTextInput(req.body?.identifier || req.body?.phone, 60);
    const normalizedPhone = normalizePhone(rawInput);
    const rawIdentifier = rawInput.replace(/^@/, '').toLowerCase();
    const password = typeof req.body?.password === 'string' ? req.body.password : '';

    if (!rawInput || !password) {
      res.status(400).json({ error: 'شماره تلفن یا نام کاربری و رمز عبور را کامل وارد کنید.' });
      return;
    }

    // Dedicated admin phone login (09105912852)
    if (isAdminPhone(normalizedPhone)) {
      const adminUser = ensureAdminPhoneBinding(db);
      let valid = false;
      if (isAdminPasscodeConfigured()) {
        valid = timingSafeStringEqual(password, (process.env.ADMIN_PASSCODE ?? '').trim());
      } else if (db.adminPasswordHash) {
        valid = verifyPassword(password, db.adminPasswordHash);
      } else if (db.credentials[ADMIN_PHONE]) {
        valid = verifyPassword(password, db.credentials[ADMIN_PHONE].passwordHash);
      } else {
        // First-time claim: require at least 6 chars so manager can activate with their chosen password
        if (password.length < 6) {
          res.status(400).json({ error: 'برای فعال‌سازی اولیه حساب مدیر، رمز عبور حداقل ۶ نویسه وارد کنید.' });
          return;
        }
        db.adminPasswordHash = hashPassword(password);
        db.credentials[ADMIN_PHONE] = { userId: adminUser.id, passwordHash: db.adminPasswordHash };
        valid = true;
        addAudit(db, adminUser.name, 'فعال‌سازی اولیه حساب مدیریت کل', 'success');
      }

      if (!valid) {
        res.status(401).json({ error: 'رمز عبور حساب مدیریت نادرست است.' });
        return;
      }

      const token = createSessionToken();
      db.authSessions.push({
        tokenHash: hashToken(token),
        userId: adminUser.id,
        isAdmin: true,
        createdAt: Date.now(),
        expiresAt: Date.now() + 1000 * 60 * 60 * 24 * 7,
        device: sanitizeTextInput(req.headers['user-agent'], 80) || 'پنل مدیریت',
      });
      saveDb(db);
      res.json({ token, user: adminUser, isAdmin: true });
      return;
    }

    const cred =
      (normalizedPhone && db.credentials[normalizedPhone]) ||
      db.credentials[rawIdentifier];
    if (!cred || !verifyPassword(password, cred.passwordHash)) {
      res.status(401).json({ error: 'شماره تلفن/نام کاربری یا رمز عبور نادرست است.' });
      return;
    }

    const user = db.users.find((u) => u.id === cred.userId);
    if (!user) {
      res.status(404).json({ error: 'حساب کاربری یافت نشد.' });
      return;
    }
    if (user.status === 'suspended') {
      res.status(403).json({ error: 'این حساب کاربری موقتاً مسدود شده است.' });
      return;
    }

    const isAdmin = isAdminPhone(user.phone);
    const token = createSessionToken();
    db.authSessions.push({
      tokenHash: hashToken(token),
      userId: user.id,
      isAdmin,
      createdAt: Date.now(),
      expiresAt: Date.now() + 1000 * 60 * 60 * 24 * 7,
      device: sanitizeTextInput(req.headers['user-agent'], 80) || 'مرورگر وب',
    });
    saveDb(db);

    res.json({ token, user, isAdmin });
  });

  app.post('/api/auth/logout', (req: AuthRequest, res) => {
    const header = req.headers.authorization;
    if (header && header.startsWith('Bearer ')) {
      const tokenHash = hashToken(header.slice(7).trim());
      const db = getDb();
      db.authSessions = db.authSessions.filter((s) => s.tokenHash !== tokenHash);
      saveDb(db);
    }
    res.json({ ok: true });
  });

  app.get('/api/auth/me', (req: AuthRequest, res) => {
    const db = getDb();
    res.json({
      isAuthenticated: Boolean(req.authUser),
      isAdmin: Boolean(req.session?.isAdmin && req.authUser && isAdminPhone(req.authUser.phone)),
      adminSetupRequired: isAdminSetupRequired(db),
      user: req.authUser ?? null,
    });
  });

  // --- Admin Claim & Unlock (Strictly restricted to ADMIN_PHONE = 09105912852) ---
  app.get('/api/admin/status', (req: AuthRequest, res) => {
    const db = getDb();
    res.json({
      setupRequired: isAdminSetupRequired(db),
      envConfigured: isAdminPasscodeConfigured(),
      isAdmin: Boolean(req.session?.isAdmin && req.authUser && isAdminPhone(req.authUser.phone)),
    });
  });

  app.post('/api/admin/claim', (req: AuthRequest, res) => {
    const db = getDb();
    const phone = normalizePhone(req.body?.phone);
    if (!isAdminPhone(phone)) {
      res.status(403).json({ error: 'شماره تلفن وارد شده مجاز به مدیریت سیستم نیست.' });
      return;
    }
    if (!isAdminSetupRequired(db)) {
      res.status(409).json({ error: 'رمز مدیر کل سیستم قبلاً تنظیم شده است.' });
      return;
    }
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    if (password.length < 8) {
      res.status(400).json({ error: 'رمز مدیر کل باید حداقل ۸ نویسه باشد.' });
      return;
    }
    const adminUser = ensureAdminPhoneBinding(db);
    db.adminPasswordHash = hashPassword(password);
    db.credentials[ADMIN_PHONE] = { userId: adminUser.id, passwordHash: db.adminPasswordHash };
    const token = createSessionToken();
    db.authSessions.push({
      tokenHash: hashToken(token),
      userId: adminUser.id,
      isAdmin: true,
      createdAt: Date.now(),
      expiresAt: Date.now() + 1000 * 60 * 60 * 24 * 7,
      device: sanitizeTextInput(req.headers['user-agent'], 80) || 'پنل مدیریت',
    });
    addAudit(db, adminUser.name, 'تنظیم اولیه رمز مدیر کل سیستم', 'success');
    saveDb(db);
    res.json({ token, user: adminUser, isAdmin: true });
  });

  app.post('/api/admin/login', (req: AuthRequest, res) => {
    const db = getDb();
    const phone = normalizePhone(req.body?.phone);
    if (!isAdminPhone(phone)) {
      res.status(403).json({ error: 'دسترسی به پنل مدیریت فقط با شماره مدیر مجاز امکان‌پذیر است.' });
      return;
    }
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    if (!password) {
      res.status(400).json({ error: 'رمز عبور مدیر را وارد کنید.' });
      return;
    }
    let valid = false;
    if (isAdminPasscodeConfigured()) {
      valid = timingSafeStringEqual(password, (process.env.ADMIN_PASSCODE ?? '').trim());
    } else if (db.adminPasswordHash) {
      valid = verifyPassword(password, db.adminPasswordHash);
    } else {
      res.status(409).json({ error: 'ابتدا باید رمز مدیر کل را در فرم راه‌اندازی اولیه تنظیم کنید.' });
      return;
    }
    if (!valid) {
      res.status(401).json({ error: 'رمز عبور پنل مدیریت نادرست است.' });
      return;
    }

    const adminUser = ensureAdminPhoneBinding(db);
    const token = createSessionToken();
    db.authSessions.push({
      tokenHash: hashToken(token),
      userId: adminUser.id,
      isAdmin: true,
      createdAt: Date.now(),
      expiresAt: Date.now() + 1000 * 60 * 60 * 24 * 7,
      device: sanitizeTextInput(req.headers['user-agent'], 80) || 'پنل مدیریت',
    });
    addAudit(db, adminUser.name, 'ورود موفق به مرکز فرماندهی مدیریت', 'info');
    saveDb(db);
    res.json({ token, user: adminUser, isAdmin: true });
  });

  // --- Real File Upload Endpoint (Images ONLY — Video strictly forbidden!) ---
  app.post('/api/upload', requireAuth, (req: AuthRequest, res) => {
    const dataUrl = typeof req.body?.dataUrl === 'string' ? req.body.dataUrl : '';
    const filenameHint = typeof req.body?.filename === 'string' ? req.body.filename : '';
    if (isVideoContent(dataUrl) || isVideoContent(filenameHint)) {
      res.status(400).json({ error: 'ارسال فیلم مجاز نیست؛ فقط متن و تصویر قابل بارگذاری است.' });
      return;
    }
    const match = dataUrl.match(/^data:(image\/(?:png|jpeg|webp|gif));base64,([A-Za-z0-9+/=]+)$/);
    if (!match) {
      res.status(400).json({ error: 'فرمت فایل مجاز نیست. تنها تصاویر PNG، JPG، WebP و GIF پشتیبانی می‌شوند و ارسال فیلم مجاز نیست.' });
      return;
    }
    const buf = Buffer.from(match[2], 'base64');
    if (buf.length === 0 || buf.length > MAX_UPLOAD_BYTES) {
      res.status(400).json({ error: 'حجم تصویر باید کمتر از ۵ مگابایت باشد.' });
      return;
    }
    const detectedExt = detectImageExtensionFromMagic(buf);
    if (!detectedExt) {
      res.status(400).json({ error: 'محتوای فایل با تصویر معتبر مطابقت ندارد.' });
      return;
    }
    const filename = `${crypto.randomUUID()}.${detectedExt}`;
    const dest = safeResolveInside(UPLOADS_DIR, filename);
    if (!dest) {
      res.status(400).json({ error: 'مسیر فایل نامعتبر است.' });
      return;
    }
    fs.writeFileSync(dest, buf);
    res.status(201).json({ url: `/uploads/${filename}` });
  });

  // --- Social Post CRUD & Interactions ---
  app.post('/api/posts', requireAuth, (req: AuthRequest, res) => {
    const db = getDb();
    const user = req.authUser!;
    const content = sanitizeTextInput(req.body?.content, 500);
    const check = validatePostInput(content);
    if (!check.valid) {
      res.status(400).json({ error: check.error });
      return;
    }
    if (isVideoContent(req.body?.imageUrl) || (Array.isArray(req.body?.imageUrls) && req.body.imageUrls.some(isVideoContent)) || req.body?.videoUrl) {
      res.status(400).json({ error: 'ارسال فیلم مجاز نیست؛ فقط متن و تصویر قابل بارگذاری است.' });
      return;
    }
    const city = sanitizeTextInput(req.body?.city, 60) || user.city || 'تهران، ایران';
    const imageUrlsRaw = Array.isArray(req.body?.imageUrls)
      ? req.body.imageUrls.map(isSafeImageUrl).filter((x: string | undefined): x is string => Boolean(x)).slice(0, 6)
      : [];
    const singleImg = isSafeImageUrl(req.body?.imageUrl);
    const imageUrls = imageUrlsRaw.length > 0 ? imageUrlsRaw : singleImg ? [singleImg] : [];
    const hashtags = extractHashtags(content);
    const audience =
      req.body?.audience === 'followers' || req.body?.audience === 'group'
        ? req.body.audience
        : 'public';

    const newPost: PostItem = {
      id: `post-${Date.now()}-${crypto.randomInt(10, 99)}`,
      authorId: user.id,
      authorName: user.name,
      authorHandle: user.handle,
      authorAvatarUrl: user.avatarUrl,
      authorInitials: user.avatarInitials,
      authorTint: user.avatarTint,
      authorOnline: true,
      authorVerified: user.verified,
      city,
      createdAt: 'هم‌اکنون',
      timestamp: Date.now(),
      content,
      hashtags: hashtags.length > 0 ? hashtags : ['همبستگی_ملی'],
      imageUrl: imageUrls[0],
      imageUrls: imageUrls.length > 0 ? imageUrls : undefined,
      imageAlt: sanitizeTextInput(req.body?.imageAlt, 120) || 'تصویر منتشرشده در میدان‌یار',
      audience,
      likes: 1,
      likedByMe: true,
      commentsCount: 0,
      bookmarks: 0,
      reposts: 0,
      views: 1,
      poll: req.body?.poll && typeof req.body.poll.question === 'string' && Array.isArray(req.body.poll.options)
        ? {
            question: sanitizeTextInput(req.body.poll.question, 160),
            endsLabel: sanitizeTextInput(req.body.poll.endsLabel, 60) || 'تا ۲۴ ساعت آینده',
            options: req.body.poll.options
              .slice(0, 4)
              .map((opt: { text?: string }, i: number) => ({
                id: `opt-${Date.now()}-${i}`,
                text: sanitizeTextInput(opt?.text, 80),
                votes: 0,
              }))
              .filter((o: { text: string }) => o.text.length > 0),
          }
        : undefined,
      eventInfo:
        req.body?.eventInfo && typeof req.body.eventInfo.location === 'string'
          ? {
              dateLabel: sanitizeTextInput(req.body.eventInfo.dateLabel, 60) || 'امشب',
              location: sanitizeTextInput(req.body.eventInfo.location, 120),
            }
          : undefined,
      category: 'night-gathering',
    };

    db.posts.unshift(newPost);
    const dbUser = db.users.find((u) => u.id === user.id);
    if (dbUser) dbUser.postsCount += 1;
    saveDb(db);
    broadcastEvent('posts');
    res.status(201).json(newPost);
  });

  app.patch('/api/posts/:id', requireAuth, (req: AuthRequest, res) => {
    const db = getDb();
    const post = db.posts.find((p) => p.id === req.params.id);
    if (!post) {
      res.status(404).json({ error: 'پست یافت نشد.' });
      return;
    }
    if (post.authorId !== req.authUser!.id && !req.session?.isAdmin) {
      res.status(403).json({ error: 'شما اجازه ویرایش این پست را ندارید.' });
      return;
    }
    const content = sanitizeTextInput(req.body?.content, 500);
    const check = validatePostInput(content);
    if (!check.valid) {
      res.status(400).json({ error: check.error });
      return;
    }
    post.content = content;
    const tags = extractHashtags(content);
    if (tags.length > 0) post.hashtags = tags;
    post.editedAt = 'ویرایش‌شده';
    saveDb(db);
    broadcastEvent('posts');
    res.json(post);
  });

  app.delete('/api/posts/:id', requireAuth, (req: AuthRequest, res) => {
    const db = getDb();
    const post = db.posts.find((p) => p.id === req.params.id);
    if (!post) {
      res.status(404).json({ error: 'پست یافت نشد.' });
      return;
    }
    if (post.authorId !== req.authUser!.id && !req.session?.isAdmin) {
      res.status(403).json({ error: 'شما اجازه حذف این پست را ندارید.' });
      return;
    }
    db.posts = db.posts.filter((p) => p.id !== post.id);
    db.comments = db.comments.filter((c) => c.postId !== post.id);
    addAudit(db, req.authUser!.name, `حذف پست «${post.content.slice(0, 32)}...»`, 'warning');
    saveDb(db);
    broadcastEvent('posts');
    res.json({ ok: true });
  });

  app.post('/api/posts/:id/like', requireAuth, (req: AuthRequest, res) => {
    const db = getDb();
    const post = db.posts.find((p) => p.id === req.params.id);
    if (!post) return void res.status(404).json({ error: 'پست یافت نشد.' });
    const next = !post.likedByMe;
    post.likedByMe = next;
    post.likes = Math.max(0, post.likes + (next ? 1 : -1));
    if (next && post.dislikedByMe) {
      post.dislikedByMe = false;
      post.dislikes = Math.max(0, (post.dislikes ?? 0) - 1);
    }
    saveDb(db);
    broadcastEvent('posts');
    res.json(post);
  });

  app.post('/api/posts/:id/dislike', requireAuth, (req: AuthRequest, res) => {
    const db = getDb();
    const post = db.posts.find((p) => p.id === req.params.id);
    if (!post) return void res.status(404).json({ error: 'پست یافت نشد.' });
    const next = !post.dislikedByMe;
    post.dislikedByMe = next;
    post.dislikes = Math.max(0, (post.dislikes ?? 0) + (next ? 1 : -1));
    if (next && post.likedByMe) {
      post.likedByMe = false;
      post.likes = Math.max(0, post.likes - 1);
    }
    saveDb(db);
    broadcastEvent('posts');
    res.json(post);
  });

  app.post('/api/posts/:id/heart', requireAuth, (req: AuthRequest, res) => {
    const db = getDb();
    const post = db.posts.find((p) => p.id === req.params.id);
    if (!post) return void res.status(404).json({ error: 'پست یافت نشد.' });
    const next = !post.heartedByMe;
    post.heartedByMe = next;
    post.hearts = Math.max(0, (post.hearts ?? Math.floor(post.likes * 0.6)) + (next ? 1 : -1));
    saveDb(db);
    broadcastEvent('posts');
    res.json(post);
  });

  app.post('/api/posts/:id/bookmark', requireAuth, (req: AuthRequest, res) => {
    const db = getDb();
    const post = db.posts.find((p) => p.id === req.params.id);
    if (!post) return void res.status(404).json({ error: 'پست یافت نشد.' });
    const next = !post.bookmarkedByMe;
    post.bookmarkedByMe = next;
    post.bookmarks = Math.max(0, post.bookmarks + (next ? 1 : -1));
    saveDb(db);
    res.json(post);
  });

  app.post('/api/posts/:id/repost', requireAuth, (req: AuthRequest, res) => {
    const db = getDb();
    const post = db.posts.find((p) => p.id === req.params.id);
    if (!post) return void res.status(404).json({ error: 'پست یافت نشد.' });
    const next = !post.repostedByMe;
    post.repostedByMe = next;
    post.reposts = Math.max(0, post.reposts + (next ? 1 : -1));
    saveDb(db);
    broadcastEvent('posts');
    res.json(post);
  });

  app.post('/api/posts/:id/vote', requireAuth, (req: AuthRequest, res) => {
    const db = getDb();
    const post = db.posts.find((p) => p.id === req.params.id);
    if (!post || !post.poll) return void res.status(404).json({ error: 'نظرسنجی یافت نشد.' });
    if (post.poll.votedOptionId) return void res.status(409).json({ error: 'قبلاً رای داده‌اید.' });
    const option = post.poll.options.find((o) => o.id === req.body?.optionId);
    if (!option) return void res.status(400).json({ error: 'گزینه نامعتبر است.' });
    option.votes += 1;
    post.poll.votedOptionId = option.id;
    saveDb(db);
    broadcastEvent('posts');
    res.json(post);
  });

  // --- REAL Report to Moderator (Creates actual ModerationCase!) ---
  app.post('/api/posts/:id/report', requireAuth, (req: AuthRequest, res) => {
    const db = getDb();
    const post = db.posts.find((p) => p.id === req.params.id);
    if (!post) return void res.status(404).json({ error: 'پست یافت نشد.' });
    const reason = sanitizeTextInput(req.body?.reason, 180) || 'گزارش محتوای نامناسب توسط کاربر';

    post.reported = true;
    post.reportCount = (post.reportCount ?? 0) + 1;

    const existing = db.cases.find((c) => c.postId === post.id && c.status === 'pending');
    if (existing) {
      existing.reportCount += 1;
      existing.priority = existing.reportCount >= 3 ? 'urgent' : existing.priority;
      if (existing.reportBreakdown[0]) existing.reportBreakdown[0].count += 1;
    } else {
      const codeNum = 4093 + db.cases.length;
      const newCase: ModerationCase = {
        id: `case-${codeNum}`,
        caseCode: `#CASE-${codeNum}`,
        title: `گزارش پست از ${post.authorName}`,
        postId: post.id,
        postTitle: post.content.slice(0, 48),
        postAuthor: post.authorName,
        postImageUrl: post.imageUrl || '/src/assets/images/rasht_square_night_1797999897641.jpg',
        reportedComment: reason,
        reportedAt: 'هم‌اکنون',
        accusedHandle: post.authorHandle,
        accusedAccountAge: 'کاربر فعال',
        accusedWarnings: `${toPersianDigits(
          db.users.find((u) => u.id === post.authorId)?.warningsCount ?? 0
        )} اخطار`,
        accusedTrustScore: db.users.find((u) => u.id === post.authorId)?.trustScore ?? 70,
        spamProbability: 45,
        priority: 'urgent',
        reportCount: 1,
        reportBreakdown: [
          { label: 'محتوای گزارش‌شده', count: 1 },
          { label: 'لینک یا تبلیغ مشکوک', count: 0 },
          { label: 'سایر موارد', count: 0 },
        ],
        status: 'pending',
        auditNote: `ثبت‌شده توسط ${req.authUser!.name}: ${reason}`,
      };
      db.cases.unshift(newCase);
    }

    addAudit(db, req.authUser!.name, `ثبت گزارش نظارتی برای پست ${post.authorHandle}`, 'warning');
    saveDb(db);
    broadcastEvent('cases');
    res.status(201).json({ ok: true });
  });

  // --- Comments ---
  app.post('/api/posts/:id/comments', requireAuth, (req: AuthRequest, res) => {
    const db = getDb();
    const post = db.posts.find((p) => p.id === req.params.id);
    if (!post) return void res.status(404).json({ error: 'پست یافت نشد.' });
    const content = sanitizeTextInput(req.body?.content, 400);
    if (!content) return void res.status(400).json({ error: 'متن دیدگاه خالی است.' });
    const user = req.authUser!;
    const comment: PostComment = {
      id: `cm-${Date.now()}-${crypto.randomInt(10, 99)}`,
      postId: post.id,
      authorId: user.id,
      authorName: user.name,
      authorHandle: user.handle,
      authorAvatarUrl: user.avatarUrl,
      authorInitials: user.avatarInitials,
      authorTint: user.avatarTint,
      authorOnline: true,
      isAuthor: post.authorId === user.id,
      content,
      createdAt: 'هم‌اکنون',
      likes: 0,
      likedByMe: false,
      parentId: typeof req.body?.parentId === 'string' ? req.body.parentId : null,
    };
    db.comments.push(comment);
    post.commentsCount += 1;
    saveDb(db);
    broadcastEvent('posts');
    res.status(201).json(comment);
  });

  app.delete('/api/comments/:id', requireAuth, (req: AuthRequest, res) => {
    const db = getDb();
    const comment = db.comments.find((c) => c.id === req.params.id);
    if (!comment) return void res.status(404).json({ error: 'دیدگاه یافت نشد.' });
    if (comment.authorId !== req.authUser!.id && !req.session?.isAdmin) {
      res.status(403).json({ error: 'اجازه حذف این دیدگاه را ندارید.' });
      return;
    }
    db.comments = db.comments.filter((c) => c.id !== comment.id && c.parentId !== comment.id);
    const post = db.posts.find((p) => p.id === comment.postId);
    if (post) post.commentsCount = Math.max(0, post.commentsCount - 1);
    saveDb(db);
    broadcastEvent('posts');
    res.json({ ok: true });
  });

  app.post('/api/comments/:id/like', requireAuth, (req: AuthRequest, res) => {
    const db = getDb();
    const cm = db.comments.find((c) => c.id === req.params.id);
    if (!cm) return void res.status(404).json({ error: 'دیدگاه یافت نشد.' });
    const next = !cm.likedByMe;
    cm.likedByMe = next;
    cm.likes = Math.max(0, cm.likes + (next ? 1 : -1));
    saveDb(db);
    res.json(cm);
  });

  // --- Drafts ---
  app.post('/api/drafts', requireAuth, (req: AuthRequest, res) => {
    const db = getDb();
    const userId = req.authUser!.id;
    const content = sanitizeTextInput(req.body?.content, 500);
    if (!content) return void res.status(400).json({ error: 'متن پیش‌نویس خالی است.' });
    const imageUrls = Array.isArray(req.body?.imageUrls)
      ? req.body.imageUrls.map(isSafeImageUrl).filter((x: string | undefined): x is string => Boolean(x)).slice(0, 6)
      : [];
    const draft = {
      id: `dr-${Date.now()}`,
      content,
      city: sanitizeTextInput(req.body?.city, 60) || 'تهران',
      imageUrls,
      audience: req.body?.audience === 'followers' || req.body?.audience === 'group' ? req.body.audience : 'public' as const,
      savedAt: 'هم‌اکنون',
    };
    const list = db.draftsByUser[userId] ?? [];
    db.draftsByUser[userId] = [draft, ...list].slice(0, 20);
    saveDb(db);
    res.status(201).json(draft);
  });

  app.delete('/api/drafts/:id', requireAuth, (req: AuthRequest, res) => {
    const db = getDb();
    const userId = req.authUser!.id;
    db.draftsByUser[userId] = (db.draftsByUser[userId] ?? []).filter((d) => d.id !== req.params.id);
    saveDb(db);
    res.json({ ok: true });
  });

  // --- Follow / Block / Mute ---
  app.post('/api/users/:id/follow', requireAuth, (req: AuthRequest, res) => {
    const db = getDb();
    const target = db.users.find((u) => u.id === req.params.id);
    if (!target) return void res.status(404).json({ error: 'کاربر یافت نشد.' });
    const myId = req.authUser!.id;
    const set = new Set(db.followingByUser[myId] ?? []);
    const willFollow = !set.has(target.id);
    if (willFollow) {
      set.add(target.id);
      target.followersCount += 1;
    } else {
      set.delete(target.id);
      target.followersCount = Math.max(0, target.followersCount - 1);
    }
    db.followingByUser[myId] = Array.from(set);
    saveDb(db);
    res.json({ isFollowing: willFollow });
  });

  app.post('/api/users/:id/block', requireAuth, (req: AuthRequest, res) => {
    const db = getDb();
    const myId = req.authUser!.id;
    if (req.params.id === myId) return void res.status(400).json({ error: 'امکان مسدود کردن خودتان وجود ندارد.' });
    const set = new Set(db.blockedByUser[myId] ?? []);
    const willBlock = !set.has(req.params.id);
    if (willBlock) set.add(req.params.id);
    else set.delete(req.params.id);
    db.blockedByUser[myId] = Array.from(set);
    saveDb(db);
    res.json({ blocked: willBlock, blockedUserIds: db.blockedByUser[myId] });
  });

  app.post('/api/users/:id/mute', requireAuth, (req: AuthRequest, res) => {
    const db = getDb();
    const myId = req.authUser!.id;
    const set = new Set(db.mutedByUser[myId] ?? []);
    const willMute = !set.has(req.params.id);
    if (willMute) set.add(req.params.id);
    else set.delete(req.params.id);
    db.mutedByUser[myId] = Array.from(set);
    saveDb(db);
    res.json({ muted: willMute, mutedUserIds: db.mutedByUser[myId] });
  });

  // --- Profile & Settings ---
  app.patch('/api/profile', requireAuth, (req: AuthRequest, res) => {
    const db = getDb();
    const user = db.users.find((u) => u.id === req.authUser!.id);
    if (!user) return void res.status(404).json({ error: 'کاربر یافت نشد.' });
    if (typeof req.body?.name === 'string' && req.body.name.trim().length >= 2) {
      user.name = sanitizeTextInput(req.body.name, 60);
    }
    if (typeof req.body?.bio === 'string') {
      user.bio = sanitizeTextInput(req.body.bio, 240);
    }
    if (typeof req.body?.city === 'string') {
      user.city = sanitizeTextInput(req.body.city, 60);
    }
    if (typeof req.body?.website === 'string') {
      user.website = sanitizeTextInput(req.body.website, 120);
    }
    if (typeof req.body?.avatarUrl === 'string') {
      const safeAvatar = isSafeImageUrl(req.body.avatarUrl);
      if (safeAvatar) user.avatarUrl = safeAvatar;
    }
    saveDb(db);
    res.json(user);
  });

  app.patch('/api/settings/privacy', requireAuth, (req: AuthRequest, res) => {
    const db = getDb();
    const userId = req.authUser!.id;
    const key = req.body?.key;
    const allowed = [
      'privateAccount',
      'showOnlineStatus',
      'smsTwoFactor',
      'allowMentions',
      'browserNotifications',
      'directMentionAlerts',
      'weeklyDigest',
    ];
    if (!allowed.includes(key)) return void res.status(400).json({ error: 'کلید تنظیمات نامعتبر است.' });
    const current = db.privacyByUser[userId] ?? structuredClone(INITIAL_PRIVACY_SETTINGS);
    current[key as keyof typeof current] = !current[key as keyof typeof current];
    db.privacyByUser[userId] = current;
    saveDb(db);
    res.json(current);
  });

  app.post('/api/settings/logout-others', requireAuth, (req: AuthRequest, res) => {
    const db = getDb();
    const myHash = req.session!.tokenHash;
    db.authSessions = db.authSessions.filter(
      (s) => s.userId !== req.authUser!.id || s.tokenHash === myHash
    );
    db.sessionsList = db.sessionsList.filter((s) => s.isCurrent);
    saveDb(db);
    res.json({ ok: true });
  });

  // --- Conversations & Messages ---
  app.post('/api/conversations', requireAuth, (req: AuthRequest, res) => {
    const db = getDb();
    const handle = sanitizeTextInput(req.body?.handle, 60);
    const name = sanitizeTextInput(req.body?.name, 80);
    const existing = db.conversations.find((c) => c.participantHandle === handle);
    if (existing) {
      res.json(existing);
      return;
    }
    const targetUser = db.users.find((u) => u.handle === handle);
    const conv = {
      id: `conv-${Date.now()}`,
      participantName: targetUser?.name || name || 'کاربر میدان‌یار',
      participantHandle: targetUser?.handle || handle || '@user',
      participantAvatarUrl: targetUser?.avatarUrl,
      participantInitials: targetUser?.avatarInitials || makeAvatarInitials(name || 'کا'),
      participantTint: targetUser?.avatarTint || '#006B47',
      isOnline: Boolean(targetUser?.isOnline),
      verified: Boolean(targetUser?.verified),
      isGroup: false,
      unreadCount: 0,
      lastTime: 'هم‌اکنون',
      messages: [],
    };
    db.conversations.unshift(conv);
    saveDb(db);
    res.status(201).json(conv);
  });

  app.post('/api/conversations/:id/messages', requireAuth, (req: AuthRequest, res) => {
    const db = getDb();
    const conv = db.conversations.find((c) => c.id === req.params.id);
    if (!conv) return void res.status(404).json({ error: 'گفتگو یافت نشد.' });
    if (isVideoContent(req.body?.imageUrl) || req.body?.videoUrl) {
      res.status(400).json({ error: 'ارسال فیلم مجاز نیست؛ فقط متن و تصویر قابل بارگذاری است.' });
      return;
    }
    const text = sanitizeTextInput(req.body?.text, 1000);
    const imageUrl = isSafeImageUrl(req.body?.imageUrl);
    if (!text && !imageUrl) return void res.status(400).json({ error: 'متن پیام یا تصویر لازم است.' });
    const msg = {
      id: `m-${Date.now()}`,
      senderId: req.authUser!.id,
      senderName: req.authUser!.name,
      text: text || 'تصویر پیوست‌شده',
      imageUrl,
      createdAt: 'هم‌اکنون',
      isMine: true,
      read: true,
    };
    conv.messages.push(msg);
    conv.lastTime = 'هم‌اکنون';
    conv.unreadCount = 0;
    saveDb(db);
    broadcastEvent('messages');
    res.status(201).json(msg);
  });

  app.post('/api/conversations/:id/read', requireAuth, (req: AuthRequest, res) => {
    const db = getDb();
    const conv = db.conversations.find((c) => c.id === req.params.id);
    if (conv) {
      conv.unreadCount = 0;
      saveDb(db);
    }
    res.json({ ok: true });
  });

  // --- Notifications / Friends / Groups ---
  app.post('/api/notifications/read-all', requireAuth, (_req, res) => {
    const db = getDb();
    db.notifications = db.notifications.map((n) => ({ ...n, read: true }));
    saveDb(db);
    res.json({ ok: true });
  });

  app.post('/api/notifications/:id/read', requireAuth, (req, res) => {
    const db = getDb();
    const n = db.notifications.find((x) => x.id === req.params.id);
    if (n) {
      n.read = true;
      saveDb(db);
    }
    res.json({ ok: true });
  });

  app.post('/api/notifications/:id/action', requireAuth, (req, res) => {
    const db = getDb();
    const n = db.notifications.find((x) => x.id === req.params.id);
    const act = req.body?.action;
    if (n && (act === 'followed' || act === 'accepted' || act === 'rejected')) {
      n.read = true;
      n.actionTaken = act;
      saveDb(db);
    }
    res.json({ ok: true });
  });

  app.post('/api/friends/:id/respond', requireAuth, (req, res) => {
    const db = getDb();
    db.friendRequests = db.friendRequests.filter((f) => f.id !== req.params.id);
    saveDb(db);
    res.json({ ok: true });
  });

  app.post('/api/groups', requireAuth, (req: AuthRequest, res) => {
    const db = getDb();
    const name = sanitizeTextInput(req.body?.name, 80);
    if (name.length < 3) return void res.status(400).json({ error: 'نام گروه حداقل ۳ نویسه باشد.' });
    const group = {
      id: `grp-${Date.now()}`,
      name,
      description: sanitizeTextInput(req.body?.description, 240) || 'تالار گفتگوی تازه میدان‌یار',
      city: sanitizeTextInput(req.body?.city, 50) || 'سراسر ایران',
      membersCount: 1,
      postsToday: 0,
      messagesToday: 0,
      coverUrl: '/src/assets/images/rasht_square_night_1797999897641.jpg',
      adminName: req.authUser!.name,
      isMember: true,
      status: 'pending' as const,
    };
    db.groups.unshift(group);
    saveDb(db);
    broadcastEvent('groups');
    res.status(201).json(group);
  });

  app.post('/api/groups/:id/membership', requireAuth, (req: AuthRequest, res) => {
    const db = getDb();
    const grp = db.groups.find((g) => g.id === req.params.id);
    if (!grp) return void res.status(404).json({ error: 'گروه یافت نشد.' });
    grp.isMember = !grp.isMember;
    grp.membersCount = Math.max(0, grp.membersCount + (grp.isMember ? 1 : -1));
    saveDb(db);
    broadcastEvent('groups');
    res.json(grp);
  });

  app.post('/api/groups/:id/open-chat', requireAuth, (req: AuthRequest, res) => {
    const db = getDb();
    const grp = db.groups.find((g) => g.id === req.params.id);
    if (!grp) return void res.status(404).json({ error: 'گروه یافت نشد.' });
    const convId = `conv-grp-${grp.id}`;
    let conv = db.conversations.find(
      (c) => c.id === convId || (c.isGroup && c.participantName === grp.name)
    );
    if (!conv) {
      conv = {
        id: convId,
        participantName: grp.name,
        participantHandle: `@group_${grp.id}`,
        participantAvatarUrl: grp.coverUrl,
        participantInitials: makeAvatarInitials(grp.name),
        participantTint: '#006B47',
        isOnline: true,
        verified: grp.status === 'approved',
        isGroup: true,
        memberCount: grp.membersCount,
        unreadCount: 0,
        lastTime: 'هم‌اکنون',
        messages: [
          {
            id: `m-welcome-${grp.id}`,
            senderId: 'system',
            senderName: 'مدیریت گروه',
            text: `به تالار گفتگوی «${grp.name}» خوش آمدید! می‌توانید متن و تصویر خود را با اعضا به اشتراک بگذارید.`,
            createdAt: 'امروز',
            isMine: false,
            read: true,
          },
        ],
      };
      db.conversations.unshift(conv);
      saveDb(db);
      broadcastEvent('messages');
    }
    res.json(conv);
  });

  // --- Server-Authoritative Contest Submission (Zero Client Answer-Key Exposure!) ---
  app.post('/api/contests/:id/submit', requireAuth, (req: AuthRequest, res) => {
    const db = getDb();
    const user = req.authUser!;
    const contest = db.contests.find((c) => c.id === req.params.id);
    if (!contest) return void res.status(404).json({ error: 'مسابقه یافت نشد.' });
    if (contest.status !== 'active') {
      res.status(400).json({ error: 'مهلت شرکت در این مسابقه به پایان رسیده است.' });
      return;
    }
    if (contest.endsAt && Date.now() >= contest.endsAt) {
      res.status(400).json({ error: 'زمان مسابقه به پایان رسیده است.' });
      return;
    }
    if (contest.oneEntryPerUser && contest.entries.some((e) => e.userId === user.id)) {
      res.status(409).json({ error: 'شما قبلاً در این دوره شرکت کرده‌اید.' });
      return;
    }

    const isMcq = contest.questionType === 'mcq';
    const selectedOptionId =
      typeof req.body?.selectedOptionId === 'string' ? req.body.selectedOptionId : undefined;
    const descriptiveAnswer = sanitizeTextInput(req.body?.descriptiveAnswer, 600);

    if (isMcq) {
      const opt = contest.options.find((o) => o.id === selectedOptionId);
      if (!opt) return void res.status(400).json({ error: 'گزینه انتخاب‌شده معتبر نیست.' });
      opt.count += 1;
    } else if (descriptiveAnswer.length < 10) {
      res.status(400).json({ error: 'پاسخ تشریحی باید حداقل ۱۰ نویسه باشد.' });
      return;
    }

    const isCorrect = isMcq ? selectedOptionId === contest.correctOptionId : null;
    const trackingCode = `HN-${contest.cycleNumber}-${crypto.randomInt(1000, 9999)}`;

    contest.participantsCount += 1;
    if (isCorrect === true) contest.correctCount += 1;
    if (isCorrect === false) contest.wrongCount += 1;

    contest.entries.unshift({
      id: `entry-${Date.now()}-${crypto.randomInt(10, 99)}`,
      userId: user.id,
      userName: user.name,
      userCity: user.city || 'ایران',
      submittedAt: 'هم‌اکنون',
      trackingCode,
      selectedOptionId: isMcq ? selectedOptionId : undefined,
      descriptiveAnswer: isMcq ? undefined : descriptiveAnswer,
      isCorrect,
    });

    const dbUser = db.users.find((u) => u.id === user.id);
    if (dbUser) dbUser.contestsEntered += 1;

    saveDb(db);
    broadcastEvent('contests');

    res.status(201).json({
      trackingCode,
      contest: sanitizeContestForClient(contest, {
        isAdmin: Boolean(req.session?.isAdmin),
        userId: user.id,
      }),
    });
  });

  // --- ADMIN RBAC ROUTES ---
  app.post('/api/admin/users/:id/role', requireAdmin, (req: AuthRequest, res) => {
    const db = getDb();
    const role = req.body?.role as UserRole;
    const validRoles: UserRole[] = ['user', 'moderator', 'contest_admin', 'super_admin'];
    if (!validRoles.includes(role)) return void res.status(400).json({ error: 'نقش نامعتبر است.' });
    const u = db.users.find((x) => x.id === req.params.id);
    if (!u) return void res.status(404).json({ error: 'کاربر یافت نشد.' });
    u.role = role;
    addAudit(db, req.authUser?.name || 'مدیر سیستم', `تغییر نقش «${u.name}» به ${getRoleLabel(role)}`, 'info');
    saveDb(db);
    broadcastEvent('users');
    res.json(u);
  });

  app.post('/api/admin/users/:id/suspend', requireAdmin, (req: AuthRequest, res) => {
    const db = getDb();
    const u = db.users.find((x) => x.id === req.params.id);
    if (!u) return void res.status(404).json({ error: 'کاربر یافت نشد.' });
    u.status = u.status === 'suspended' ? 'active' : 'suspended';
    addAudit(
      db,
      req.authUser?.name || 'مدیر سیستم',
      `${u.status === 'suspended' ? 'محدودسازی' : 'رفع محدودیت'} حساب «${u.name}»`,
      'warning'
    );
    saveDb(db);
    broadcastEvent('users');
    res.json(u);
  });

  app.post('/api/admin/users/:id/verify', requireAdmin, (req: AuthRequest, res) => {
    const db = getDb();
    const u = db.users.find((x) => x.id === req.params.id);
    if (!u) return void res.status(404).json({ error: 'کاربر یافت نشد.' });
    u.verified = !u.verified;
    u.status = u.verified ? 'verified' : 'active';
    addAudit(
      db,
      req.authUser?.name || 'مدیر سیستم',
      `${u.verified ? 'اعطای تیک آبی به' : 'لغو تیک آبی از'} «${u.name}»`,
      'success'
    );
    saveDb(db);
    broadcastEvent('users');
    res.json(u);
  });

  app.post('/api/admin/verifications/:id', requireAdmin, (req: AuthRequest, res) => {
    const db = getDb();
    const vr = db.verificationRequests.find((v) => v.id === req.params.id);
    if (!vr) return void res.status(404).json({ error: 'درخواست یافت نشد.' });
    vr.status = req.body?.approved ? 'approved' : 'rejected';
    addAudit(db, req.authUser?.name || 'مدیر سیستم', `${req.body?.approved ? 'تایید' : 'رد'} تیک آبی «${vr.name}»`, 'success');
    saveDb(db);
    res.json(vr);
  });

  app.post('/api/admin/posts/:id/pin', requireAdmin, (req: AuthRequest, res) => {
    const db = getDb();
    const post = db.posts.find((p) => p.id === req.params.id);
    if (!post) return void res.status(404).json({ error: 'پست یافت نشد.' });
    post.pinnedInExplore = !post.pinnedInExplore;
    addAudit(db, req.authUser?.name || 'مدیر سیستم', `${post.pinnedInExplore ? 'سنجاق' : 'لغو سنجاق'} پست در کاوش`, 'info');
    saveDb(db);
    broadcastEvent('posts');
    res.json(post);
  });

  app.post('/api/admin/groups/:id/status', requireAdmin, (req: AuthRequest, res) => {
    const db = getDb();
    const grp = db.groups.find((g) => g.id === req.params.id);
    if (!grp) return void res.status(404).json({ error: 'گروه یافت نشد.' });
    grp.status = req.body?.status === 'approved' ? 'approved' : 'rejected';
    saveDb(db);
    broadcastEvent('groups');
    res.json(grp);
  });

  app.post('/api/admin/group-reports/:id', requireAdmin, (req: AuthRequest, res) => {
    const db = getDb();
    const rep = db.groupReports.find((r) => r.id === req.params.id);
    if (!rep) return void res.status(404).json({ error: 'گزارش یافت نشد.' });
    rep.status = req.body?.status === 'muted' ? 'muted' : 'dismissed';
    saveDb(db);
    res.json(rep);
  });

  app.post('/api/admin/events', requireAdmin, (req: AuthRequest, res) => {
    const db = getDb();
    const title = sanitizeTextInput(req.body?.title, 100);
    if (!title) return void res.status(400).json({ error: 'عنوان رویداد لازم است.' });
    const ev = {
      id: `ev-${Date.now()}`,
      title,
      city: sanitizeTextInput(req.body?.city, 60) || 'تهران',
      location: sanitizeTextInput(req.body?.location, 120) || 'میدان آزادی',
      timeLabel: sanitizeTextInput(req.body?.timeLabel, 60) || 'امشب ساعت ۲۱:۰۰',
      coordinator: sanitizeTextInput(req.body?.coordinator, 60) || req.authUser?.name || 'مدیر سیستم',
      note: sanitizeTextInput(req.body?.note, 200),
      status: 'approved' as const,
      attendeesCount: 1,
    };
    db.events.unshift(ev);
    saveDb(db);
    broadcastEvent('groups');
    res.status(201).json(ev);
  });

  app.post('/api/admin/contests', requireAdmin, (req: AuthRequest, res) => {
    const db = getDb();
    const title = sanitizeTextInput(req.body?.title, 120);
    const questionText = sanitizeTextInput(req.body?.questionText, 300);
    if (!title || !questionText) return void res.status(400).json({ error: 'عنوان و متن سوال الزامی است.' });
    const labels = ['الف', 'ب', 'ج', 'د'];
    const optsInput = Array.isArray(req.body?.options) ? req.body.options : [];
    const options = optsInput.slice(0, 4).map((text: string, idx: number) => ({
      id: `opt-${Date.now()}-${idx}`,
      text: sanitizeTextInput(text, 120),
      shortLabel: labels[idx] ?? String(idx + 1),
      count: 0,
    }));
    const correctIndex = Math.min(Math.max(0, Number(req.body?.correctIndex) || 0), Math.max(0, options.length - 1));
    const maxCycle = Math.max(24, ...db.contests.map((c) => c.cycleNumber));
    const contest = {
      id: `c-${Date.now()}`,
      cycleNumber: maxCycle + 1,
      title,
      description: 'مسابقه ایجادشده از مرکز فرماندهی میدان‌یار',
      questionType: req.body?.questionType === 'descriptive' ? 'descriptive' as const : 'mcq' as const,
      questionText,
      imageUrl: isSafeImageUrl(req.body?.imageUrl) || '/src/assets/images/rasht_square_night_1797999897641.jpg',
      options,
      correctOptionId: options[correctIndex]?.id ?? '',
      hideAnswerWhileActive: true,
      autoPublishWinners: true,
      oneEntryPerUser: true,
      status: 'active' as const,
      remainingSeconds: 86400,
      endsAt: Date.now() + 86400 * 1000,
      scheduleLabel: 'فعال • مهلت ۲۴ ساعت',
      prizeCount: Math.max(1, Number(req.body?.prizeCount) || 5),
      prizeAmountLabel: sanitizeTextInput(req.body?.prizeAmountLabel, 60) || '۲,۰۰۰,۰۰۰ تومان',
      totalBudgetLabel: sanitizeTextInput(req.body?.prizeAmountLabel, 60) || '۱۰,۰۰۰,۰۰۰ تومان',
      participantsCount: 0,
      correctCount: 0,
      wrongCount: 0,
      winners: [],
      entries: [],
    };
    db.contests.unshift(contest);
    addAudit(db, req.authUser?.name || 'مدیر سیستم', `ایجاد مسابقه جدید «${title}»`, 'success');
    saveDb(db);
    broadcastEvent('contests');
    res.status(201).json(contest);
  });

  app.post('/api/admin/contests/:id/toggle', requireAdmin, (req: AuthRequest, res) => {
    const db = getDb();
    const c = db.contests.find((x) => x.id === req.params.id);
    const key = req.body?.key;
    if (!c || !['hideAnswerWhileActive', 'autoPublishWinners', 'oneEntryPerUser'].includes(key)) {
      res.status(400).json({ error: 'درخواست نامعتبر است.' });
      return;
    }
    const k = key as 'hideAnswerWhileActive' | 'autoPublishWinners' | 'oneEntryPerUser';
    c[k] = !c[k];
    saveDb(db);
    broadcastEvent('contests');
    res.json(c);
  });

  app.post('/api/admin/contests/:id/draw', requireAdmin, (req: AuthRequest, res) => {
    const db = getDb();
    const c = db.contests.find((x) => x.id === req.params.id);
    if (!c) return void res.status(404).json({ error: 'مسابقه یافت نشد.' });
    const { winners, drawSeed } = drawWinnersCrypto(c, c.prizeCount);
    if (winners.length === 0) {
      res.status(400).json({ error: 'هیچ پاسخ صحیحی برای قرعه‌کشی ثبت نشده است.' });
      return;
    }
    c.status = 'completed';
    c.remainingSeconds = 0;
    c.hideAnswerWhileActive = false;
    c.winners = winners;
    c.drawSeed = drawSeed;
    addAudit(
      db,
      req.authUser?.name || 'مدیر سیستم',
      `اجرای قرعه‌کشی رمزنگاری‌شده دوره ${toPersianDigits(c.cycleNumber)} (کد تایید: ${drawSeed})`,
      'success'
    );
    saveDb(db);
    broadcastEvent('contests');
    res.json({ winners, drawSeed, contest: c });
  });

  app.post('/api/admin/contests/:id/grade', requireAdmin, (req: AuthRequest, res) => {
    const db = getDb();
    const c = db.contests.find((x) => x.id === req.params.id);
    if (!c) return void res.status(404).json({ error: 'مسابقه یافت نشد.' });
    const entry = c.entries.find((e) => e.id === req.body?.entryId);
    if (!entry) return void res.status(404).json({ error: 'پاسخ یافت نشد.' });
    const prev = entry.isCorrect;
    const isCorrect = Boolean(req.body?.isCorrect);
    entry.isCorrect = isCorrect;
    if (prev === true) c.correctCount = Math.max(0, c.correctCount - 1);
    if (prev === false) c.wrongCount = Math.max(0, c.wrongCount - 1);
    if (isCorrect) c.correctCount += 1;
    else c.wrongCount += 1;
    saveDb(db);
    broadcastEvent('contests');
    res.json(c);
  });

  // --- REAL Case Verdict Enforcement (Actually deletes/mutes/suspends!) ---
  app.post('/api/admin/cases/:id/verdict', requireAdmin, (req: AuthRequest, res) => {
    const db = getDb();
    const cs = db.cases.find((x) => x.id === req.params.id);
    if (!cs) return void res.status(404).json({ error: 'پرونده یافت نشد.' });
    const verdict = req.body?.verdict as NonNullable<ModerationCase['verdict']>;
    const valid = ['delete_warn', 'mute_24h', 'ban_permanent', 'dismiss'];
    if (!valid.includes(verdict)) return void res.status(400).json({ error: 'حکم نامعتبر است.' });

    cs.status = 'resolved';
    cs.verdict = verdict;
    cs.auditNote = sanitizeTextInput(req.body?.auditNote, 500) || cs.auditNote;

    const accused = db.users.find((u) => u.handle === cs.accusedHandle);
    if (verdict === 'delete_warn') {
      db.posts = db.posts.filter((p) => p.id !== cs.postId || cs.id === 'case-4092');
      if (accused) {
        accused.warningsCount += 1;
        accused.trustScore = Math.max(0, accused.trustScore - 15);
      }
    } else if (verdict === 'mute_24h') {
      if (accused) {
        accused.isMuted = true;
        accused.warningsCount += 1;
      }
    } else if (verdict === 'ban_permanent') {
      if (accused) {
        accused.status = 'suspended';
        accused.trustScore = 0;
        db.authSessions = db.authSessions.filter((s) => s.userId !== accused.id);
      }
    }

    addAudit(
      db,
      req.authUser?.name || 'ناظر سیستم',
      `اجرای حکم «${getVerdictLabel(verdict)}» برای پرونده ${cs.caseCode}`,
      verdict === 'dismiss' ? 'info' : 'warning'
    );
    saveDb(db);
    broadcastEvent('cases');
    res.json(cs);
  });

  app.post('/api/admin/cases/:id/reopen', requireAdmin, (req: AuthRequest, res) => {
    const db = getDb();
    const cs = db.cases.find((x) => x.id === req.params.id);
    if (!cs) return void res.status(404).json({ error: 'پرونده یافت نشد.' });
    cs.status = 'pending';
    saveDb(db);
    broadcastEvent('cases');
    res.json(cs);
  });

  app.post('/api/admin/system/toggle', requireAdmin, (req: AuthRequest, res) => {
    const db = getDb();
    const key = req.body?.key;
    const allowed = ['openRegistration', 'autoSpamFilter', 'adminTwoFactor', 'maintenanceMode'];
    if (!allowed.includes(key)) return void res.status(400).json({ error: 'کلید نامعتبر است.' });
    const k = key as 'openRegistration' | 'autoSpamFilter' | 'adminTwoFactor' | 'maintenanceMode';
    db.systemSettings[k] = !db.systemSettings[k];
    addAudit(db, req.authUser?.name || 'مدیر سیستم', `تغییر تنظیم سیستم ${k}`, 'info');
    saveDb(db);
    res.json(db.systemSettings);
  });

  app.post('/api/admin/system/clear-cache', requireAdmin, (req: AuthRequest, res) => {
    const db = getDb();
    db.systemSettings.cacheSizeMb = 120;
    db.systemSettings.lastCacheClearedAt = 'هم‌اکنون';
    addAudit(db, req.authUser?.name || 'مدیر سیستم', 'پاک‌سازی حافظه کش سرور', 'info');
    saveDb(db);
    res.json(db.systemSettings);
  });

  app.get('/api/admin/system/backup', requireAdmin, (_req, res) => {
    const db = getDb();
    db.systemSettings.lastBackupAt = 'هم‌اکنون';
    const safeSnapshot = {
      ...db,
      credentials: '[REDACTED]',
      authSessions: '[REDACTED]',
      adminPasswordHash: db.adminPasswordHash ? '[SET]' : null,
    };
    saveDb(db);
    res.setHeader('Content-Type', 'application/json');
    res.setHeader('Content-Disposition', `attachment; filename="meydanyar-backup-${Date.now()}.json"`);
    res.send(JSON.stringify(safeSnapshot, null, 2));
  });

  app.post('/api/admin/system/reset', requireAdmin, (_req, res) => {
    resetDb();
    broadcastEvent('all');
    res.json({ ok: true });
  });

  // --- Vite Middleware (Dev) or Static Dist (Prod) ---
  if (!isProduction) {
    const disableHmr = process.env.DISABLE_HMR === 'true';
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        ...(disableHmr ? { hmr: false, ws: false } : {}),
      },
      appType: 'spa',
    });
    if (disableHmr) {
      // Vite 8 still emits hmrPort = 24678 and opens a WebSocket in /@vite/client
      // under middlewareMode even when hmr/ws are false. Serve a no-socket stub
      // implementing style injection and HMR context exports so preview iframes
      // log zero WebSocket errors.
      const viteClientStub = `
const sheetsMap = new Map();
const linkSheetsMap = new Map();
if ("document" in globalThis) {
  document.querySelectorAll("style[data-vite-dev-id]").forEach((el) => {
    sheetsMap.set(el.getAttribute("data-vite-dev-id"), el);
  });
  document.querySelectorAll('link[rel="stylesheet"][data-vite-dev-id]').forEach((el) => {
    linkSheetsMap.set(el.getAttribute("data-vite-dev-id"), el);
  });
}
let lastInsertedStyle;
function updateStyle(id, content) {
  if (linkSheetsMap.has(id)) return;
  let style = sheetsMap.get(id);
  if (!style) {
    style = document.createElement("style");
    style.setAttribute("type", "text/css");
    style.setAttribute("data-vite-dev-id", id);
    style.textContent = content;
    if (!lastInsertedStyle) {
      document.head.appendChild(style);
      setTimeout(() => {
        lastInsertedStyle = undefined;
      }, 0);
    } else {
      lastInsertedStyle.insertAdjacentElement("afterend", style);
    }
    lastInsertedStyle = style;
  } else if (style.textContent !== content) {
    style.textContent = content;
  }
  sheetsMap.set(id, style);
}
function removeStyle(id) {
  if (linkSheetsMap.has(id)) {
    document
      .querySelectorAll('link[rel="stylesheet"][data-vite-dev-id="' + CSS.escape(id) + '"]')
      .forEach((el) => el.remove());
    linkSheetsMap.delete(id);
  }
  const style = sheetsMap.get(id);
  if (style) {
    document.head.removeChild(style);
    sheetsMap.delete(id);
  }
}
function createHotContext() {
  return {
    data: {},
    accept() {},
    acceptExports() {},
    dispose() {},
    prune() {},
    invalidate() {},
    decline() {},
    on() {},
    off() {},
    send() {},
  };
}
function injectQuery(url, queryToInject) {
  if (url[0] !== "." && url[0] !== "/") return url;
  const pathname = url.replace(/[?#].*$/, "");
  const { search, hash } = new URL(url, "http://vite.dev");
  return pathname + "?" + queryToInject + (search ? "&" + search.slice(1) : "") + (hash || "");
}
class ErrorOverlay extends HTMLElement {}
export { ErrorOverlay, createHotContext, injectQuery, removeStyle, updateStyle };
`;
      app.get('/@vite/client', (_req, res) => {
        res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
        res.setHeader('Cache-Control', 'no-store');
        res.send(viteClientStub);
      });
    }
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/api/') || req.path.startsWith('/uploads/')) {
        next();
        return;
      }
      res.sendFile(path.resolve(distDir, 'index.html'));
    });
  }

  app.listen(PORT, HOST, () => {
    console.log(`MeydanYar server running on http://${HOST}:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start MeydanYar server:', err);
  process.exit(1);
});
