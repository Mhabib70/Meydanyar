import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import 'express-async-errors';
import type { NextFunction, Request, Response } from 'express';
import { createServer as createViteServer } from 'vite';
import { INITIAL_PRIVACY_SETTINGS } from './src/data/seedData.ts';
import type {
  CommunityGroup,
  ContestItem,
  Conversation,
  ModerationCase,
  NotificationItem,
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
import { clearDbCache, getDb, resetDb, saveDb, UPLOADS_DIR } from './server/db.ts';
import type { PostActivity, ServerDatabase, StoredSession } from './server/db.ts';
import { clearRateLimitBuckets, createRateLimit } from './server/rateLimit.ts';
import { isSmsConfigured, sendSmsOtp } from './server/sms.ts';
import { deliverPushNotification, getPushPublicKey, isPushConfigured, validatePushSubscription } from './server/push.ts';
import { getS3Object, isS3Configured, putS3Object } from './server/storage.ts';
import {
  createSessionToken,
  detectImageExtensionFromMagic,
  drawWinnersCrypto,
  generateTotpSecret,
  hashPassword,
  hashToken,
  isSafeImageUrl,
  isValidIranPhone,
  isVideoContent,
  MAX_UPLOAD_BYTES,
  normalizePhone,
  safeResolveInside,
  sanitizeContestForClient,
  sanitizeTextInput,
  timingSafeStringEqual,
  totpOAuthUrl,
  verifyContestDraw,
  verifyPassword,
  verifyTotpCode,
} from './server/security.ts';

function readCliArg(name: string): string | undefined {
  const idx = process.argv.indexOf(name);
  if (idx !== -1 && process.argv[idx + 1]) return process.argv[idx + 1];
  const eq = process.argv.find((a) => a.startsWith(`${name}=`));
  return eq ? eq.slice(name.length + 1) : undefined;
}

const PORT = Number(readCliArg('--port') || process.env.PORT) || 3000;
const HOST = readCliArg('--host') || '127.0.0.1';
if (['0.0.0.0', '::', '*'].includes(HOST)) {
  throw new Error('For sandbox safety, bind the server to a loopback address such as 127.0.0.1.');
}
const isProduction = process.env.NODE_ENV === 'production';
const registerRateLimit = createRateLimit({ keyPrefix: 'auth-register', windowMs: 15 * 60 * 1000, max: 5 });
const loginRateLimit = createRateLimit({ keyPrefix: 'auth-login', windowMs: 15 * 60 * 1000, max: 10 });
const adminLoginRateLimit = createRateLimit({ keyPrefix: 'admin-login', windowMs: 15 * 60 * 1000, max: 5 });
const totpLoginRateLimit = createRateLimit({ keyPrefix: 'auth-totp-login', windowMs: 15 * 60 * 1000, max: 10 });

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

async function createNotification(
  db: ServerDatabase,
  input: {
    userId: string;
    type: NotificationItem['type'];
    text: string;
    actor?: UserAccount;
    targetPostId?: string;
    excerpt?: string;
    url?: string;
  }
): Promise<void> {
  const actorName = input.actor?.name || 'میدان‌یار';
  const notification: NotificationItem = {
    id: `n-${Date.now()}-${crypto.randomInt(100, 999)}`,
    userId: input.userId,
    type: input.type,
    actorUserId: input.actor?.id,
    actorName,
    actorAvatarUrl: input.actor?.avatarUrl,
    actorInitials: input.actor?.avatarInitials || 'می',
    actorTint: input.actor?.avatarTint || '#006B47',
    actorOnline: input.actor?.isOnline ?? false,
    text: input.text,
    excerpt: input.excerpt,
    createdAt: 'هم‌اکنون',
    group: 'today',
    read: false,
    targetPostId: input.targetPostId,
  };
  db.notifications.unshift(notification);
  const privacy = db.privacyByUser[input.userId];
  const allowsMentionAlerts = input.type !== 'mention' && input.type !== 'comment' || privacy?.directMentionAlerts !== false;
  if (privacy?.browserNotifications !== false && allowsMentionAlerts) {
    try {
      await deliverPushNotification(db, input.userId, {
        title: 'میدان‌یار',
        body: `${actorName} ${input.text}`,
        url: input.url || (input.targetPostId ? `/post/${input.targetPostId}` : '/notifications'),
        tag: notification.id,
      });
    } catch {}
  }
}

function ensureAdminUser(db: ServerDatabase): UserAccount {
  let adminUser = db.users.find((u) => u.handle.toLowerCase() === '@meydanyar_admin');
  if (!adminUser) {
    adminUser = db.users.find((u) => u.id === 'u-admin');
  }
  if (!adminUser) {
    adminUser = {
      id: 'u-admin',
      name: 'مدیر ارشد میدان‌یار',
      handle: '@meydanyar_admin',
      bio: 'مدیر کل سامانه میدان‌یار',
      city: 'ایران',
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
  adminUser.handle = '@meydanyar_admin';
  adminUser.role = 'super_admin';
  adminUser.verified = true;
  adminUser.status = 'verified';
  delete adminUser.phone;
  for (const [key, credential] of Object.entries(db.credentials)) {
    if (credential.userId === adminUser.id) delete db.credentials[key];
  }
  return adminUser;
}

function isAdminPasscodeConfigured(): boolean {
  const passcode = process.env.ADMIN_PASSCODE?.trim();
  return Boolean(passcode && passcode.length >= 12);
}

function isAdminSetupRequired(_db: ServerDatabase): boolean {
  return !isAdminPasscodeConfigured();
}

function optionalTimestamp(value: unknown): number | undefined {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string' && value.trim()) {
    const parsed = Date.parse(value);
    return Number.isNaN(parsed) ? undefined : parsed;
  }
  return undefined;
}

function pruneExpiredSessions(db: ServerDatabase): void {
  const now = Date.now();
  db.authSessions = db.authSessions.filter((s) => s.expiresAt > now);
}

function issueSession(db: ServerDatabase, userId: string, isAdmin: boolean, device: string): string {
  const token = createSessionToken();
  db.authSessions.push({
    tokenHash: hashToken(token),
    userId,
    isAdmin,
    createdAt: Date.now(),
    expiresAt: Date.now() + 1000 * 60 * 60 * 24 * 7,
    device,
  });
  return token;
}

async function createSmsChallenge(db: ServerDatabase, user: UserAccount): Promise<string> {
  if (!user.phone) throw new Error('User phone is missing');
  const code = crypto.randomInt(100_000, 1_000_000).toString().padStart(6, '0');
  const challengeToken = createSessionToken();
  db.authChallenges = db.authChallenges.filter((challenge) => challenge.expiresAt > Date.now());
  db.authChallenges.push({
    tokenHash: hashToken(challengeToken),
    userId: user.id,
    expiresAt: Date.now() + 5 * 60 * 1000,
    attempts: 0,
    method: 'sms',
    codeHash: hashToken(code),
  });
  await saveDb(db);
  try {
    await sendSmsOtp(user.phone, code);
  } catch (error) {
    db.authChallenges = db.authChallenges.filter((challenge) => challenge.tokenHash !== hashToken(challengeToken));
    await saveDb(db);
    throw error;
  }
  return challengeToken;
}

async function resolveSession(req: AuthRequest, _res: Response, next: NextFunction): Promise<void> {
  const header = req.headers.authorization;
  req.session = null;
  req.authUser = null;
  if (header && header.startsWith('Bearer ')) {
    const token = header.slice(7).trim();
    if (token) {
      const db = await getDb();
      pruneExpiredSessions(db);
      const tokenHash = hashToken(token);
      const found = db.authSessions.find((s) => s.tokenHash === tokenHash);
      if (found) {
        const user = db.users.find((u) => u.id === found.userId) ?? null;
        if (user && user.status !== 'suspended') {
          const validAdmin = Boolean(found.isAdmin && user.role === 'super_admin');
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
  if (!req.session?.isAdmin || req.authUser?.role !== 'super_admin') {
    res.status(403).json({ error: 'دسترسی به پنل مدیریت فقط با حساب مجاز امکان‌پذیر است.' });
    return;
  }
  next();
}

function followUser(db: ServerDatabase, followerId: string, targetId: string): boolean {
  if (followerId === targetId) return false;
  const target = db.users.find((user) => user.id === targetId);
  if (!target) return false;
  const following = new Set(db.followingByUser[followerId] ?? []);
  const willFollow = !following.has(targetId);
  if (willFollow) {
    following.add(targetId);
    target.followersCount += 1;
  } else {
    following.delete(targetId);
    target.followersCount = Math.max(0, target.followersCount - 1);
  }
  db.followingByUser[followerId] = Array.from(following);
  const follower = db.users.find((user) => user.id === followerId);
  if (follower) follower.followingCount = following.size;
  return willFollow;
}

function getPostActivity(db: ServerDatabase, userId: string, postId: string): PostActivity {
  const userActivity = db.postActivityByUser[userId] ?? (db.postActivityByUser[userId] = {});
  return userActivity[postId] ?? (userActivity[postId] = {});
}

function isUserMuted(db: ServerDatabase, userId: string): boolean {
  return (db.moderationByUser[userId]?.mutedUntil ?? 0) > Date.now();
}

function rejectIfMuted(db: ServerDatabase, userId: string, res: Response): boolean {
  if (!isUserMuted(db, userId)) return false;
  res.status(403).json({ error: 'حساب شما به مدت ۲۴ ساعت از ارسال محتوا محدود شده است.' });
  return true;
}

function isSpamContent(content: unknown): boolean {
  if (typeof content !== 'string') return false;
  const links = content.match(/https?:\/\//gi) ?? [];
  return links.length > 1 || /(.)\1{15,}/u.test(content);
}

function stripPhone(u: UserAccount): UserAccount {
  const { phone: _ignored, ...rest } = u;
  return rest;
}

function serializeBootstrap(db: ServerDatabase, req: AuthRequest) {
  const userId = req.authUser?.id ?? null;
  const isAdmin = Boolean(req.session?.isAdmin && req.authUser?.role === 'super_admin');
  const blockedIds = userId ? db.blockedByUser[userId] ?? [] : [];
  const mutedIds = userId ? db.mutedByUser[userId] ?? [] : [];
  const followingIds = userId
    ? db.followingByUser[userId] ?? []
    : db.users.filter((u) => u.isFollowing).map((u) => u.id);

  // Never expose phone numbers to guests or non-admins
  const publicUsers = db.users.map((u) => {
    const showOnline = isAdmin || u.id === userId || db.privacyByUser[u.id]?.showOnlineStatus !== false;
    const base = {
      ...u,
      isFollowing: followingIds.includes(u.id),
      isOnline: showOnline ? u.isOnline : false,
    };
    return isAdmin || u.id === userId ? base : stripPhone(base);
  });

  const currentUser = req.authUser
    ? publicUsers.find((u) => u.id === req.authUser?.id) ?? stripPhone(req.authUser)
    : publicUsers.find((u) => u.role !== 'super_admin') ?? publicUsers[0];

  const contests = db.contests.map((c) =>
    sanitizeContestForClient(c, { isAdmin, userId })
  );

  const userById = new Map(publicUsers.map((u) => [u.id, u]));
  const userByName = new Map(publicUsers.map((u) => [u.name, u]));
  const groupByName = new Map(db.groups.map((g) => [g.name, g]));

  const canViewPost = (post: PostItem): boolean => {
    if (blockedIds.includes(post.authorId)) return false;
    if (isAdmin) return true;
    if (!userId) return post.audience === 'public';
    const authorPrivacy = db.privacyByUser[post.authorId];
    if (
      authorPrivacy?.privateAccount &&
      post.authorId !== userId &&
      !followingIds.includes(post.authorId)
    ) {
      return false;
    }
    if (post.audience === 'followers') {
      return post.authorId === userId || followingIds.includes(post.authorId);
    }
    if (post.audience === 'group') {
      if (!post.groupId) return false;
      const group = db.groups.find((item) => item.id === post.groupId);
      return Boolean(group?.memberIds.includes(userId));
    }
    return true;
  };

  const posts = db.posts
    .filter(canViewPost)
    .map((post) => {
      const author = userById.get(post.authorId) ?? userByName.get(post.authorName);
      const activity = userId ? db.postActivityByUser[userId]?.[post.id] : undefined;
      return {
        ...post,
        authorAvatarUrl: author?.avatarUrl || post.authorAvatarUrl,
        dislikes: post.dislikes ?? 0,
        hearts: post.hearts ?? Math.max(0, Math.floor(post.likes * 0.6)),
        likedByMe: activity?.liked ?? false,
        dislikedByMe: activity?.disliked ?? false,
        heartedByMe: activity?.hearted ?? false,
        bookmarkedByMe: activity?.bookmarked ?? false,
        repostedByMe: activity?.reposted ?? false,
        poll: post.poll
          ? { ...post.poll, votedOptionId: activity?.votedOptionId ?? null }
          : undefined,
      };
    });

  const visiblePostIds = new Set(posts.map((post) => post.id));
  const comments = db.comments
    .filter((comment) => visiblePostIds.has(comment.postId) && !blockedIds.includes(comment.authorId))
    .map((comment) => {
      const author = userById.get(comment.authorId) ?? userByName.get(comment.authorName);
      return {
        ...comment,
        authorAvatarUrl: author?.avatarUrl || comment.authorAvatarUrl,
        likedByMe: userId ? db.commentLikesByUser[userId]?.includes(comment.id) ?? false : false,
      };
    });

  const conversations = req.authUser && userId
    ? db.conversations
        .filter((conv) => conv.userIds.includes(userId))
        .map((conv) => {
          const otherId = conv.isGroup ? undefined : conv.userIds.find((id) => id !== userId);
          const u = otherId ? userById.get(otherId) : userByName.get(conv.participantName);
          const g = conv.isGroup ? groupByName.get(conv.participantName) : undefined;
          return {
            ...conv,
            participantName: u?.name ?? g?.name ?? conv.participantName,
            participantHandle: u?.handle ?? conv.participantHandle,
            participantAvatarUrl: u?.avatarUrl ?? g?.coverUrl ?? conv.participantAvatarUrl,
            participantInitials: u?.avatarInitials ?? conv.participantInitials,
            participantTint: u?.avatarTint ?? conv.participantTint,
            isOnline: u?.isOnline ?? conv.isOnline,
            verified: u?.verified ?? conv.verified,
            messages: conv.messages.map((message) => ({
              ...message,
              isMine: message.senderId === userId,
            })),
          };
        })
    : [];

  const notifications = req.authUser && userId
    ? db.notifications
        .filter((notification) => notification.userId === userId)
        .map((notification) => {
          const u = userByName.get(notification.actorName);
          return {
            ...notification,
            actorAvatarUrl: notification.actorAvatarUrl || u?.avatarUrl,
          };
        })
    : [];

  const groups = db.groups.map((group) => ({
    ...group,
    isMember: userId ? group.memberIds.includes(userId) : false,
  }));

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
    friendRequests: req.authUser && userId
      ? db.friendRequests.filter((request) => request.toUserId === userId)
      : [],
    groups,
    events: db.events,
    contests,
    cases: isAdmin ? db.cases : [],
    groupReports: isAdmin ? db.groupReports : [],
    verificationRequests: isAdmin ? db.verificationRequests : [],
    auditLogs: isAdmin ? db.auditLogs : [],
    systemSettings: db.systemSettings,
    privacySettings:
      (userId && db.privacyByUser[userId]) || INITIAL_PRIVACY_SETTINGS,
    sessions: req.authUser && userId
      ? db.authSessions
          .filter((session) => session.userId === userId)
          .map((session) => ({
            id: session.tokenHash.slice(0, 8),
            userId,
            device: session.device,
            location: '—',
            lastActive: new Date(session.createdAt).toLocaleString('fa-IR'),
            isCurrent: session.tokenHash === req.session?.tokenHash,
          }))
      : [],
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
  app.use(async (_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'same-origin');
    next();
  });
  app.use(resolveSession);
  app.use(async (req: AuthRequest, res, next) => {
    const db = await getDb();
    const path = req.originalUrl;
    if (
      db.systemSettings.maintenanceMode &&
      !req.session?.isAdmin &&
      !path.startsWith('/api/auth/') &&
      !path.startsWith('/api/admin/')
    ) {
      res.status(503).json({ error: 'سامانه در حال به‌روزرسانی است. لطفاً دقایقی بعد دوباره تلاش کنید.' });
      return;
    }
    next();
  });

  const bootDb = await getDb();
  ensureAdminUser(bootDb);
  await saveDb(bootDb);

  // --- Safe Uploaded Image Serving ---
  app.get('/uploads/:filename', async (req, res) => {
    const resolved = safeResolveInside(UPLOADS_DIR, req.params.filename);
    if (!resolved || !fs.existsSync(resolved)) {
      res.status(404).send('Not found');
      return;
    }
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'public, max-age=86400');
    res.sendFile(resolved);
  });

  app.get('/api/files/:filename', async (req, res) => {
    if (!isS3Configured() || !/^[A-Za-z0-9.-]+$/.test(req.params.filename)) {
      res.status(404).send('Not found');
      return;
    }
    try {
      const object = await getS3Object(`uploads/${req.params.filename}`);
      res.setHeader('Content-Type', object.contentType);
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Cache-Control', 'public, max-age=86400');
      res.send(object.body);
    } catch {
      res.status(404).send('Not found');
    }
  });

  // --- Real-Time SSE Stream ---
  app.get('/api/events', async (req, res) => {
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
  app.get('/api/bootstrap', async (req: AuthRequest, res) => {
    const db = await getDb();
    res.json(serializeBootstrap(db, req));
  });

  // --- Authentication Routes (Phone-first + Handle support, scrypt + Bearer Token) ---
  app.post('/api/auth/register', registerRateLimit, async (req, res) => {
    const db = await getDb();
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
    if (rawHandle.length < 3) {
      res.status(400).json({ error: 'نام کاربری انگلیسی باید حداقل ۳ حرف/عدد باشد.' });
      return;
    }
    if (password.length < 8 || password.length > 128) {
      res.status(400).json({ error: 'رمز عبور باید بین ۸ تا ۱۲۸ نویسه باشد.' });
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
    await saveDb(db);
    broadcastEvent('users');

    res.status(201).json({
      token,
      user: newUser,
      isAdmin: false,
    });
  });

  app.post('/api/auth/login', loginRateLimit, async (req, res) => {
    const db = await getDb();
    const rawInput = sanitizeTextInput(req.body?.identifier || req.body?.phone, 60);
    const normalizedPhone = normalizePhone(rawInput);
    const rawIdentifier = rawInput.replace(/^@/, '').toLowerCase();
    const password = typeof req.body?.password === 'string' ? req.body.password : '';

    if (!rawInput || !password) {
      res.status(400).json({ error: 'شماره تلفن یا نام کاربری و رمز عبور را کامل وارد کنید.' });
      return;
    }
    if (password.length > 128) {
      res.status(400).json({ error: 'رمز عبور ورودی نامعتبر است.' });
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

    if (db.totpByUser[user.id]?.enabled) {
      const challengeToken = createSessionToken();
      db.authChallenges = db.authChallenges.filter((challenge) => challenge.expiresAt > Date.now());
      db.authChallenges.push({
        tokenHash: hashToken(challengeToken),
        userId: user.id,
        expiresAt: Date.now() + 5 * 60 * 1000,
        attempts: 0,
        method: 'totp',
      });
      await saveDb(db);
      res.json({ requiresTotp: true, challengeToken });
      return;
    }

    if (isSmsConfigured() && user.phone) {
      try {
        const challengeToken = await createSmsChallenge(db, user);
        res.json({ requiresSms: true, challengeToken });
      } catch {
        res.status(502).json({ error: 'ارسال کد پیامکی انجام نشد؛ دوباره تلاش کنید.' });
      }
      return;
    }

    const token = issueSession(
      db,
      user.id,
      false,
      sanitizeTextInput(req.headers['user-agent'], 80) || 'مرورگر وب'
    );
    await saveDb(db);

    res.json({ token, user, isAdmin: false });
  });

  app.post('/api/auth/login/totp', totpLoginRateLimit, async (req, res) => {
    const db = await getDb();
    const challengeToken = sanitizeTextInput(req.body?.challengeToken, 200);
    const code = typeof req.body?.code === 'string' ? req.body.code : '';
    const challenge = db.authChallenges.find((item) => item.tokenHash === hashToken(challengeToken));
    if (!challenge || challenge.expiresAt <= Date.now() || challenge.method === 'sms') {
      res.status(401).json({ error: 'درخواست ورود منقضی شده است؛ دوباره وارد شوید.' });
      return;
    }
    const user = db.users.find((item) => item.id === challenge.userId);
    const totp = db.totpByUser[challenge.userId];
    if (!user || user.status === 'suspended' || !totp?.enabled) {
      res.status(401).json({ error: 'درخواست ورود معتبر نیست.' });
      return;
    }
    if (challenge.attempts >= 5 || !verifyTotpCode(totp.secret, code)) {
      challenge.attempts += 1;
      await saveDb(db);
      res.status(401).json({ error: 'کد احراز هویت دوم معتبر نیست.' });
      return;
    }
    db.authChallenges = db.authChallenges.filter((item) => item.tokenHash !== challenge.tokenHash);
    const token = issueSession(
      db,
      user.id,
      false,
      sanitizeTextInput(req.headers['user-agent'], 80) || 'مرورگر وب'
    );
    addAudit(db, user.name, 'ورود با احراز هویت دوم مرحله‌ای', 'success');
    await saveDb(db);
    res.json({ token, user, isAdmin: false });
  });

  app.post('/api/auth/login/sms', totpLoginRateLimit, async (req, res) => {
    const db = await getDb();
    const challengeToken = sanitizeTextInput(req.body?.challengeToken, 200);
    const code = typeof req.body?.code === 'string' ? req.body.code.replace(/\D/g, '') : '';
    const challenge = db.authChallenges.find((item) => item.tokenHash === hashToken(challengeToken));
    if (!challenge || challenge.method !== 'sms' || challenge.expiresAt <= Date.now()) {
      res.status(401).json({ error: 'درخواست ورود پیامکی منقضی شده است.' });
      return;
    }
    const user = db.users.find((item) => item.id === challenge.userId);
    if (!user || user.status === 'suspended' || !challenge.codeHash) {
      res.status(401).json({ error: 'درخواست ورود پیامکی معتبر نیست.' });
      return;
    }
    const valid = code.length === 6 && timingSafeStringEqual(hashToken(code), challenge.codeHash);
    if (challenge.attempts >= 5 || !valid) {
      challenge.attempts += 1;
      await saveDb(db);
      res.status(401).json({ error: 'کد پیامکی معتبر نیست.' });
      return;
    }
    db.authChallenges = db.authChallenges.filter((item) => item.tokenHash !== challenge.tokenHash);
    const token = issueSession(
      db,
      user.id,
      false,
      sanitizeTextInput(req.headers['user-agent'], 80) || 'مرورگر وب'
    );
    addAudit(db, user.name, 'ورود با کد پیامکی', 'success');
    await saveDb(db);
    res.json({ token, user, isAdmin: false });
  });

  app.post('/api/auth/logout', async (req: AuthRequest, res) => {
    const header = req.headers.authorization;
    if (header && header.startsWith('Bearer ')) {
      const tokenHash = hashToken(header.slice(7).trim());
      const db = await getDb();
      db.authSessions = db.authSessions.filter((s) => s.tokenHash !== tokenHash);
      await saveDb(db);
    }
    res.json({ ok: true });
  });

  app.get('/api/auth/totp/status', requireAuth, async (req: AuthRequest, res) => {
    const db = await getDb();
    const totp = db.totpByUser[req.authUser!.id];
    res.json({ enabled: Boolean(totp?.enabled), hasPendingSetup: Boolean(totp && !totp.enabled) });
  });

  app.post('/api/auth/totp/setup', requireAuth, async (req: AuthRequest, res) => {
    const db = await getDb();
    const userId = req.authUser!.id;
    if (db.totpByUser[userId]?.enabled) {
      res.status(409).json({ error: 'احراز هویت دوم مرحله‌ای قبلاً فعال است.' });
      return;
    }
    const user = req.authUser!;
    const secret = generateTotpSecret();
    db.totpByUser[userId] = { secret, enabled: false };
    await saveDb(db);
    res.json({ secret, otpauthUrl: totpOAuthUrl(secret, user.handle.replace(/^@/, '')) });
  });

  app.post('/api/auth/totp/enable', requireAuth, async (req: AuthRequest, res) => {
    const db = await getDb();
    const userId = req.authUser!.id;
    const totp = db.totpByUser[userId];
    const code = typeof req.body?.code === 'string' ? req.body.code : '';
    if (!totp || totp.enabled || !verifyTotpCode(totp.secret, code)) {
      res.status(400).json({ error: 'کد اعتبارسنج را بررسی کنید.' });
      return;
    }
    db.totpByUser[userId] = { ...totp, enabled: true };
    addAudit(db, req.authUser!.name, 'فعال‌سازی احراز هویت دوم مرحله‌ای', 'success');
    await saveDb(db);
    res.json({ ok: true, enabled: true });
  });

  app.post('/api/auth/totp/disable', requireAuth, async (req: AuthRequest, res) => {
    const db = await getDb();
    const userId = req.authUser!.id;
    const totp = db.totpByUser[userId];
    const code = typeof req.body?.code === 'string' ? req.body.code : '';
    if (!totp?.enabled || !verifyTotpCode(totp.secret, code)) {
      res.status(400).json({ error: 'کد اعتبارسنج برای غیرفعال‌سازی معتبر نیست.' });
      return;
    }
    delete db.totpByUser[userId];
    addAudit(db, req.authUser!.name, 'غیرفعال‌سازی احراز هویت دوم مرحله‌ای', 'warning');
    await saveDb(db);
    res.json({ ok: true, enabled: false });
  });

  app.patch('/api/auth/password', requireAuth, async (req: AuthRequest, res) => {
    const db = await getDb();
    const userId = req.authUser!.id;
    const currentPassword = typeof req.body?.currentPassword === 'string' ? req.body.currentPassword : '';
    const newPassword = typeof req.body?.newPassword === 'string' ? req.body.newPassword : '';
    if (newPassword.length < 8 || newPassword.length > 128) {
      res.status(400).json({ error: 'رمز عبور جدید باید بین ۸ تا ۱۲۸ نویسه باشد.' });
      return;
    }
    const credentials = Object.entries(db.credentials).filter(([, credential]) => credential.userId === userId);
    const currentCredential = credentials.find(([, credential]) => verifyPassword(currentPassword, credential.passwordHash));
    if (!currentCredential) {
      res.status(401).json({ error: 'رمز عبور فعلی نادرست است.' });
      return;
    }
    const passwordHash = hashPassword(newPassword);
    for (const [key, credential] of credentials) {
      db.credentials[key] = { ...credential, passwordHash };
    }
    db.authSessions = db.authSessions.filter((session) => session.userId !== userId || session.tokenHash === req.session?.tokenHash);
    db.authChallenges = db.authChallenges.filter((challenge) => challenge.userId !== userId);
    addAudit(db, req.authUser!.name, 'تغییر رمز عبور و خروج از نشست‌های دیگر', 'success');
    await saveDb(db);
    res.json({ ok: true });
  });

  app.get('/api/auth/me', async (req: AuthRequest, res) => {
    const db = await getDb();
    res.json({
      isAuthenticated: Boolean(req.authUser),
      isAdmin: Boolean(req.session?.isAdmin && req.authUser?.role === 'super_admin'),
      adminSetupRequired: isAdminSetupRequired(db),
      user: req.authUser ?? null,
    });
  });

  app.get('/api/push/config', async (_req, res) => {
    res.json({
      configured: isPushConfigured(),
      publicKey: isPushConfigured() ? getPushPublicKey() : null,
    });
  });

  app.post('/api/push/subscriptions', requireAuth, async (req: AuthRequest, res) => {
    const db = await getDb();
    if (!isPushConfigured()) {
      res.status(503).json({ error: 'Web Push با VAPID در سرور تنظیم نشده است.' });
      return;
    }
    const subscription = validatePushSubscription(req.body?.subscription);
    if (!subscription) {
      res.status(400).json({ error: 'اشتراک Push معتبر نیست.' });
      return;
    }
    const userId = req.authUser!.id;
    const existing = db.pushSubscriptions.find((item) => item.endpoint === subscription.endpoint);
    if (existing && existing.userId !== userId) {
      res.status(409).json({ error: 'این endpoint متعلق به حساب دیگری است.' });
      return;
    }
    if (existing) {
      existing.p256dh = subscription.p256dh;
      existing.auth = subscription.auth;
    } else {
      db.pushSubscriptions.push({
        id: crypto.randomUUID(),
        userId,
        ...subscription,
        createdAt: Date.now(),
      });
    }
    await saveDb(db);
    res.status(201).json({ ok: true });
  });

  app.delete('/api/push/subscriptions', requireAuth, async (req: AuthRequest, res) => {
    const db = await getDb();
    const endpoint = typeof req.body?.endpoint === 'string' ? req.body.endpoint : '';
    db.pushSubscriptions = db.pushSubscriptions.filter(
      (subscription) => subscription.userId !== req.authUser!.id || subscription.endpoint !== endpoint
    );
    await saveDb(db);
    res.json({ ok: true });
  });

  // --- Admin Status & Login ---
  app.get('/api/admin/status', async (req: AuthRequest, res) => {
    const db = await getDb();
    res.json({
      setupRequired: isAdminSetupRequired(db),
      envConfigured: isAdminPasscodeConfigured(),
      isAdmin: Boolean(req.session?.isAdmin && req.authUser?.role === 'super_admin'),
    });
  });

  app.post('/api/admin/login', adminLoginRateLimit, async (req: AuthRequest, res) => {
    const db = await getDb();
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    if (!password) {
      res.status(400).json({ error: 'رمز عبور مدیر را وارد کنید.' });
      return;
    }
    if (password.length > 128) {
      res.status(400).json({ error: 'رمز عبور ورودی نامعتبر است.' });
      return;
    }
    if (!isAdminPasscodeConfigured()) {
      res.status(503).json({ error: 'ADMIN_PASSCODE با حداقل ۱۲ نویسه باید در محیط سرور تنظیم شود.' });
      return;
    }
    const valid = timingSafeStringEqual(password, (process.env.ADMIN_PASSCODE ?? '').trim());
    if (!valid) {
      res.status(401).json({ error: 'رمز عبور پنل مدیریت نادرست است.' });
      return;
    }

    const adminUser = ensureAdminUser(db);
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
    await saveDb(db);
    res.json({ token, user: adminUser, isAdmin: true });
  });

  // --- Real File Upload Endpoint (Images ONLY — Video strictly forbidden!) ---
  app.post('/api/upload', requireAuth, async (req: AuthRequest, res) => {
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
    if (isS3Configured()) {
      const contentType = detectedExt === 'jpg' ? 'image/jpeg' : `image/${detectedExt}`;
      try {
        await putS3Object(`uploads/${filename}`, buf, contentType);
        res.status(201).json({ url: `/api/files/${filename}` });
      } catch {
        res.status(502).json({ error: 'ذخیره تصویر در object storage انجام نشد.' });
      }
      return;
    }
    const dest = safeResolveInside(UPLOADS_DIR, filename);
    if (!dest) {
      res.status(400).json({ error: 'مسیر فایل نامعتبر است.' });
      return;
    }
    fs.writeFileSync(dest, buf);
    res.status(201).json({ url: `/uploads/${filename}` });
  });

  // --- Social Post CRUD & Interactions ---
  app.post('/api/posts', requireAuth, async (req: AuthRequest, res) => {
    const db = await getDb();
    const user = req.authUser!;
    if (rejectIfMuted(db, user.id, res)) return;
    const content = sanitizeTextInput(req.body?.content, 500);
    if (db.systemSettings.autoSpamFilter && isSpamContent(content)) {
      res.status(400).json({ error: 'محتوای شما به‌عنوان اسپم شناسایی شد.' });
      return;
    }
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
    let groupId: string | undefined;
    if (audience === 'group') {
      const requestedGroupId = sanitizeTextInput(req.body?.groupId, 80);
      const group = db.groups.find((item) => item.id === requestedGroupId);
      if (!group || !group.memberIds.includes(user.id)) {
        res.status(400).json({ error: 'برای انتشار در گروه باید عضو آن گروه باشید.' });
        return;
      }
      groupId = group.id;
    }
    const pollQuestion = req.body?.poll ? sanitizeTextInput(req.body.poll.question, 160) : '';
    const pollOptions = req.body?.poll && Array.isArray(req.body.poll.options)
      ? req.body.poll.options
          .slice(0, 4)
          .map((option: { text?: string }, index: number) => ({
            id: `opt-${Date.now()}-${index}`,
            text: sanitizeTextInput(option?.text, 80),
            votes: 0,
          }))
          .filter((option: { text: string }) => option.text.length > 0)
      : [];
    if (req.body?.poll && (!pollQuestion || pollOptions.length < 2)) {
      res.status(400).json({ error: 'نظرسنجی باید سوال و حداقل دو گزینه معتبر داشته باشد.' });
      return;
    }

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
      groupId,
      likes: 1,
      likedByMe: true,
      commentsCount: 0,
      bookmarks: 0,
      reposts: 0,
      views: 1,
      poll: req.body?.poll && pollQuestion && pollOptions.length >= 2
        ? {
            question: pollQuestion,
            endsLabel: sanitizeTextInput(req.body.poll.endsLabel, 60) || 'تا ۲۴ ساعت آینده',
            options: pollOptions,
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

    getPostActivity(db, user.id, newPost.id).liked = true;
    db.posts.unshift(newPost);
    const dbUser = db.users.find((u) => u.id === user.id);
    if (dbUser) dbUser.postsCount += 1;
    await saveDb(db);
    broadcastEvent('posts');
    res.status(201).json(newPost);
  });

  app.patch('/api/posts/:id', requireAuth, async (req: AuthRequest, res) => {
    const db = await getDb();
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
    await saveDb(db);
    broadcastEvent('posts');
    res.json(post);
  });

  app.delete('/api/posts/:id', requireAuth, async (req: AuthRequest, res) => {
    const db = await getDb();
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
    const author = db.users.find((user) => user.id === post.authorId);
    if (author) author.postsCount = Math.max(0, author.postsCount - 1);
    for (const userActivity of Object.values(db.postActivityByUser)) delete userActivity[post.id];
    addAudit(db, req.authUser!.name, `حذف پست «${post.content.slice(0, 32)}...»`, 'warning');
    await saveDb(db);
    broadcastEvent('posts');
    res.json({ ok: true });
  });

  app.post('/api/posts/:id/like', requireAuth, async (req: AuthRequest, res) => {
    const db = await getDb();
    const post = db.posts.find((p) => p.id === req.params.id);
    if (!post) return void res.status(404).json({ error: 'پست یافت نشد.' });
    const activity = getPostActivity(db, req.authUser!.id, post.id);
    const next = !activity.liked;
    if (next && activity.disliked) {
      activity.disliked = false;
      post.dislikes = Math.max(0, (post.dislikes ?? 0) - 1);
    }
    activity.liked = next;
    post.likes = Math.max(0, post.likes + (next ? 1 : -1));
    if (next && post.authorId !== req.authUser!.id) {
      await createNotification(db, {
        userId: post.authorId,
        type: 'like',
        text: 'پست شما را پسندید.',
        actor: req.authUser!,
        targetPostId: post.id,
        excerpt: post.content.slice(0, 100),
      });
    }
    await saveDb(db);
    broadcastEvent('posts');
    res.json(post);
  });

  app.post('/api/posts/:id/dislike', requireAuth, async (req: AuthRequest, res) => {
    const db = await getDb();
    const post = db.posts.find((p) => p.id === req.params.id);
    if (!post) return void res.status(404).json({ error: 'پست یافت نشد.' });
    const activity = getPostActivity(db, req.authUser!.id, post.id);
    const next = !activity.disliked;
    if (next && activity.liked) {
      activity.liked = false;
      post.likes = Math.max(0, post.likes - 1);
    }
    activity.disliked = next;
    post.dislikes = Math.max(0, (post.dislikes ?? 0) + (next ? 1 : -1));
    await saveDb(db);
    broadcastEvent('posts');
    res.json(post);
  });

  app.post('/api/posts/:id/heart', requireAuth, async (req: AuthRequest, res) => {
    const db = await getDb();
    const post = db.posts.find((p) => p.id === req.params.id);
    if (!post) return void res.status(404).json({ error: 'پست یافت نشد.' });
    const activity = getPostActivity(db, req.authUser!.id, post.id);
    const next = !activity.hearted;
    activity.hearted = next;
    post.hearts = Math.max(0, (post.hearts ?? Math.floor(post.likes * 0.6)) + (next ? 1 : -1));
    if (next && post.authorId !== req.authUser!.id) {
      await createNotification(db, {
        userId: post.authorId,
        type: 'like',
        text: 'پست شما را دوست داشت.',
        actor: req.authUser!,
        targetPostId: post.id,
        excerpt: post.content.slice(0, 100),
      });
    }
    await saveDb(db);
    broadcastEvent('posts');
    res.json(post);
  });

  app.post('/api/posts/:id/bookmark', requireAuth, async (req: AuthRequest, res) => {
    const db = await getDb();
    const post = db.posts.find((p) => p.id === req.params.id);
    if (!post) return void res.status(404).json({ error: 'پست یافت نشد.' });
    const activity = getPostActivity(db, req.authUser!.id, post.id);
    const next = !activity.bookmarked;
    activity.bookmarked = next;
    post.bookmarks = Math.max(0, post.bookmarks + (next ? 1 : -1));
    await saveDb(db);
    broadcastEvent('posts');
    res.json(post);
  });

  app.post('/api/posts/:id/repost', requireAuth, async (req: AuthRequest, res) => {
    const db = await getDb();
    const post = db.posts.find((p) => p.id === req.params.id);
    if (!post) return void res.status(404).json({ error: 'پست یافت نشد.' });
    const activity = getPostActivity(db, req.authUser!.id, post.id);
    const next = !activity.reposted;
    activity.reposted = next;
    post.reposts = Math.max(0, post.reposts + (next ? 1 : -1));
    await saveDb(db);
    broadcastEvent('posts');
    res.json(post);
  });

  app.post('/api/posts/:id/vote', requireAuth, async (req: AuthRequest, res) => {
    const db = await getDb();
    const post = db.posts.find((p) => p.id === req.params.id);
    if (!post || !post.poll) return void res.status(404).json({ error: 'نظرسنجی یافت نشد.' });
    const activity = getPostActivity(db, req.authUser!.id, post.id);
    if (activity.votedOptionId) return void res.status(409).json({ error: 'قبلاً رای داده‌اید.' });
    const option = post.poll.options.find((o) => o.id === req.body?.optionId);
    if (!option) return void res.status(400).json({ error: 'گزینه نامعتبر است.' });
    option.votes += 1;
    activity.votedOptionId = option.id;
    await saveDb(db);
    broadcastEvent('posts');
    res.json(post);
  });

  // --- REAL Report to Moderator (Creates actual ModerationCase!) ---
  app.post('/api/posts/:id/report', requireAuth, async (req: AuthRequest, res) => {
    const db = await getDb();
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
    await saveDb(db);
    broadcastEvent('cases');
    res.status(201).json({ ok: true });
  });

  // --- Comments ---
  app.post('/api/posts/:id/comments', requireAuth, async (req: AuthRequest, res) => {
    const db = await getDb();
    const post = db.posts.find((p) => p.id === req.params.id);
    if (!post) return void res.status(404).json({ error: 'پست یافت نشد.' });
    const content = sanitizeTextInput(req.body?.content, 400);
    if (!content) return void res.status(400).json({ error: 'متن دیدگاه خالی است.' });
    const user = req.authUser!;
    if (rejectIfMuted(db, user.id, res)) return;
    if (db.systemSettings.autoSpamFilter && isSpamContent(content)) {
      res.status(400).json({ error: 'محتوای شما به‌عنوان اسپم شناسایی شد.' });
      return;
    }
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
    if (post.authorId !== user.id) {
      await createNotification(db, {
        userId: post.authorId,
        type: 'comment',
        text: 'دیدگاهی درباره پست شما ثبت کرد.',
        actor: user,
        targetPostId: post.id,
        excerpt: content.slice(0, 100),
      });
    }
    await saveDb(db);
    broadcastEvent('posts');
    res.status(201).json(comment);
  });

  app.delete('/api/comments/:id', requireAuth, async (req: AuthRequest, res) => {
    const db = await getDb();
    const comment = db.comments.find((c) => c.id === req.params.id);
    if (!comment) return void res.status(404).json({ error: 'دیدگاه یافت نشد.' });
    if (comment.authorId !== req.authUser!.id && !req.session?.isAdmin) {
      res.status(403).json({ error: 'اجازه حذف این دیدگاه را ندارید.' });
      return;
    }
    db.comments = db.comments.filter((c) => c.id !== comment.id && c.parentId !== comment.id);
    const post = db.posts.find((p) => p.id === comment.postId);
    if (post) post.commentsCount = Math.max(0, post.commentsCount - 1);
    await saveDb(db);
    broadcastEvent('posts');
    res.json({ ok: true });
  });

  app.post('/api/comments/:id/like', requireAuth, async (req: AuthRequest, res) => {
    const db = await getDb();
    const cm = db.comments.find((c) => c.id === req.params.id);
    if (!cm) return void res.status(404).json({ error: 'دیدگاه یافت نشد.' });
    const userId = req.authUser!.id;
    const likes = db.commentLikesByUser[userId] ?? (db.commentLikesByUser[userId] = []);
    const next = !likes.includes(cm.id);
    if (next) likes.push(cm.id);
    else db.commentLikesByUser[userId] = likes.filter((id) => id !== cm.id);
    cm.likes = Math.max(0, cm.likes + (next ? 1 : -1));
    await saveDb(db);
    res.json(cm);
  });

  // --- Drafts ---
  app.post('/api/drafts', requireAuth, async (req: AuthRequest, res) => {
    const db = await getDb();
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
      groupId: req.body?.audience === 'group' ? sanitizeTextInput(req.body?.groupId, 80) || undefined : undefined,
      savedAt: 'هم‌اکنون',
    };
    const list = db.draftsByUser[userId] ?? [];
    db.draftsByUser[userId] = [draft, ...list].slice(0, 20);
    await saveDb(db);
    res.status(201).json(draft);
  });

  app.delete('/api/drafts/:id', requireAuth, async (req: AuthRequest, res) => {
    const db = await getDb();
    const userId = req.authUser!.id;
    db.draftsByUser[userId] = (db.draftsByUser[userId] ?? []).filter((d) => d.id !== req.params.id);
    await saveDb(db);
    res.json({ ok: true });
  });

  // --- Follow / Block / Mute ---
  app.post('/api/users/:id/follow', requireAuth, async (req: AuthRequest, res) => {
    const db = await getDb();
    const target = db.users.find((u) => u.id === req.params.id);
    if (!target) return void res.status(404).json({ error: 'کاربر یافت نشد.' });
    const willFollow = followUser(db, req.authUser!.id, target.id);
    if (willFollow) {
      await createNotification(db, {
        userId: target.id,
        type: 'follow',
        text: 'شما را دنبال کرد.',
        actor: req.authUser!,
      });
    }
    await saveDb(db);
    broadcastEvent('users');
    res.json({ isFollowing: willFollow });
  });

  app.post('/api/users/:id/block', requireAuth, async (req: AuthRequest, res) => {
    const db = await getDb();
    const myId = req.authUser!.id;
    if (req.params.id === myId) return void res.status(400).json({ error: 'امکان مسدود کردن خودتان وجود ندارد.' });
    const set = new Set(db.blockedByUser[myId] ?? []);
    const willBlock = !set.has(req.params.id);
    if (willBlock) set.add(req.params.id);
    else set.delete(req.params.id);
    db.blockedByUser[myId] = Array.from(set);
    await saveDb(db);
    res.json({ blocked: willBlock, blockedUserIds: db.blockedByUser[myId] });
  });

  app.post('/api/users/:id/mute', requireAuth, async (req: AuthRequest, res) => {
    const db = await getDb();
    const myId = req.authUser!.id;
    const set = new Set(db.mutedByUser[myId] ?? []);
    const willMute = !set.has(req.params.id);
    if (willMute) set.add(req.params.id);
    else set.delete(req.params.id);
    db.mutedByUser[myId] = Array.from(set);
    await saveDb(db);
    res.json({ muted: willMute, mutedUserIds: db.mutedByUser[myId] });
  });

  // --- Profile & Settings ---
  app.patch('/api/profile', requireAuth, async (req: AuthRequest, res) => {
    const db = await getDb();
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
    await saveDb(db);
    res.json(user);
  });

  app.patch('/api/settings/privacy', requireAuth, async (req: AuthRequest, res) => {
    const db = await getDb();
    const userId = req.authUser!.id;
    const key = req.body?.key;
    const allowed = [
      'privateAccount',
      'showOnlineStatus',
      'browserNotifications',
      'directMentionAlerts',
    ];
    if (!allowed.includes(key)) return void res.status(400).json({ error: 'کلید تنظیمات نامعتبر است.' });
    const current = db.privacyByUser[userId] ?? structuredClone(INITIAL_PRIVACY_SETTINGS);
    current[key as keyof typeof current] = typeof req.body?.value === 'boolean'
      ? req.body.value
      : !current[key as keyof typeof current];
    db.privacyByUser[userId] = current;
    await saveDb(db);
    res.json(current);
  });

  app.post('/api/settings/logout-others', requireAuth, async (req: AuthRequest, res) => {
    const db = await getDb();
    const myHash = req.session!.tokenHash;
    db.authSessions = db.authSessions.filter(
      (s) => s.userId !== req.authUser!.id || s.tokenHash === myHash
    );
    db.sessionsList = db.sessionsList.filter(
      (session) => session.userId !== req.authUser!.id || session.isCurrent
    );
    await saveDb(db);
    res.json({ ok: true });
  });

  // --- Conversations & Messages ---
  app.post('/api/conversations', requireAuth, async (req: AuthRequest, res) => {
    const db = await getDb();
    const currentUser = req.authUser!;
    const handle = sanitizeTextInput(req.body?.handle, 60);
    const targetUser = db.users.find((user) => user.handle === handle);
    if (!targetUser || targetUser.id === currentUser.id) {
      res.status(404).json({ error: 'کاربر مقصد یافت نشد.' });
      return;
    }
    const existing = db.conversations.find(
      (conversation) =>
        !conversation.isGroup &&
        conversation.userIds.length === 2 &&
        conversation.userIds.includes(currentUser.id) &&
        conversation.userIds.includes(targetUser.id)
    );
    if (existing) {
      res.json(existing);
      return;
    }
    const conv: Conversation = {
      id: `conv-${Date.now()}-${crypto.randomInt(10, 99)}`,
      userIds: [currentUser.id, targetUser.id],
      participantName: targetUser.name,
      participantHandle: targetUser.handle,
      participantAvatarUrl: targetUser.avatarUrl,
      participantInitials: targetUser.avatarInitials,
      participantTint: targetUser.avatarTint,
      isOnline: targetUser.isOnline,
      verified: targetUser.verified,
      isGroup: false,
      unreadCount: 0,
      lastTime: 'هم‌اکنون',
      messages: [],
    };
    db.conversations.unshift(conv);
    await saveDb(db);
    res.status(201).json(conv);
  });

  app.post('/api/conversations/:id/messages', requireAuth, async (req: AuthRequest, res) => {
    const db = await getDb();
    const conv = db.conversations.find(
      (conversation) =>
        conversation.id === req.params.id && conversation.userIds.includes(req.authUser!.id)
    );
    if (!conv) return void res.status(404).json({ error: 'گفتگو یافت نشد.' });
    if (isVideoContent(req.body?.imageUrl) || req.body?.videoUrl) {
      res.status(400).json({ error: 'ارسال فیلم مجاز نیست؛ فقط متن و تصویر قابل بارگذاری است.' });
      return;
    }
    if (rejectIfMuted(db, req.authUser!.id, res)) return;
    const text = sanitizeTextInput(req.body?.text, 1000);
    if (db.systemSettings.autoSpamFilter && isSpamContent(text)) {
      res.status(400).json({ error: 'محتوای شما به‌عنوان اسپم شناسایی شد.' });
      return;
    }
    const imageUrl = isSafeImageUrl(req.body?.imageUrl);
    if (!text && !imageUrl) return void res.status(400).json({ error: 'متن پیام یا تصویر لازم است.' });
    const msg = {
      id: `m-${Date.now()}`,
      senderId: req.authUser!.id,
      senderName: req.authUser!.name,
      text: text || 'تصویر پیوست‌شده',
      imageUrl,
      createdAt: 'هم‌اکنون',
      isMine: false,
      read: false,
    };
    conv.messages.push(msg);
    conv.lastTime = 'هم‌اکنون';
    conv.unreadCount = 0;
    for (const recipientId of conv.userIds.filter((id) => id !== req.authUser!.id)) {
      await createNotification(db, {
        userId: recipientId,
        type: 'mention',
        text: 'پیام جدیدی برای شما ارسال کرد.',
        actor: req.authUser!,
        url: '/messages',
        excerpt: text.slice(0, 100),
      });
    }
    await saveDb(db);
    broadcastEvent('messages');
    res.status(201).json({ ...msg, isMine: true });
  });

  app.post('/api/conversations/:id/read', requireAuth, async (req: AuthRequest, res) => {
    const db = await getDb();
    const conv = db.conversations.find(
      (conversation) =>
        conversation.id === req.params.id && conversation.userIds.includes(req.authUser!.id)
    );
    if (!conv) return void res.status(404).json({ error: 'گفتگو یافت نشد.' });
    conv.unreadCount = 0;
    await saveDb(db);
    res.json({ ok: true });
  });

  // --- Notifications / Friends / Groups ---
  app.post('/api/notifications/read-all', requireAuth, async (req: AuthRequest, res) => {
    const db = await getDb();
    db.notifications = db.notifications.map((notification) =>
      notification.userId === req.authUser!.id ? { ...notification, read: true } : notification
    );
    await saveDb(db);
    res.json({ ok: true });
  });

  app.post('/api/notifications/:id/read', requireAuth, async (req: AuthRequest, res) => {
    const db = await getDb();
    const notification = db.notifications.find(
      (item) => item.id === req.params.id && item.userId === req.authUser!.id
    );
    if (!notification) return void res.status(404).json({ error: 'اعلان یافت نشد.' });
    notification.read = true;
    await saveDb(db);
    res.json({ ok: true });
  });

  app.post('/api/notifications/:id/action', requireAuth, async (req: AuthRequest, res) => {
    const db = await getDb();
    const notification = db.notifications.find(
      (item) => item.id === req.params.id && item.userId === req.authUser!.id
    );
    const action = req.body?.action;
    if (!notification) return void res.status(404).json({ error: 'اعلان یافت نشد.' });
    if (action === 'followed' || action === 'accepted' || action === 'rejected') {
      if (action === 'followed' && notification.actorUserId) {
        followUser(db, req.authUser!.id, notification.actorUserId);
      }
      notification.read = true;
      notification.actionTaken = action;
      await saveDb(db);
      broadcastEvent('users');
    }
    res.json({ ok: true });
  });

  app.post('/api/friends/:id/respond', requireAuth, async (req: AuthRequest, res) => {
    const db = await getDb();
    const request = db.friendRequests.find(
      (item) => item.id === req.params.id && item.toUserId === req.authUser!.id
    );
    if (!request) return void res.status(404).json({ error: 'درخواست دوستی یافت نشد.' });
    const accepted = req.body?.accept === true;
    if (accepted) followUser(db, request.fromUserId, request.toUserId);
    db.friendRequests = db.friendRequests.filter((item) => item.id !== request.id);
    await saveDb(db);
    broadcastEvent('users');
    res.json({ ok: true, accepted });
  });

  app.post('/api/groups', requireAuth, async (req: AuthRequest, res) => {
    const db = await getDb();
    const name = sanitizeTextInput(req.body?.name, 80);
    if (name.length < 3) return void res.status(400).json({ error: 'نام گروه حداقل ۳ نویسه باشد.' });
    const group: CommunityGroup = {
      id: `grp-${Date.now()}`,
      memberIds: [req.authUser!.id],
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
    await saveDb(db);
    broadcastEvent('groups');
    res.status(201).json(group);
  });

  app.post('/api/groups/:id/membership', requireAuth, async (req: AuthRequest, res) => {
    const db = await getDb();
    const userId = req.authUser!.id;
    const grp = db.groups.find((group) => group.id === req.params.id);
    if (!grp) return void res.status(404).json({ error: 'گروه یافت نشد.' });
    const joined = !grp.memberIds.includes(userId);
    grp.memberIds = joined
      ? [...new Set([...grp.memberIds, userId])]
      : grp.memberIds.filter((id) => id !== userId);
    grp.membersCount = Math.max(0, grp.membersCount + (joined ? 1 : -1));
    const groupConversation = db.conversations.find((conversation) => conversation.id === `conv-grp-${grp.id}`);
    if (groupConversation) {
      groupConversation.userIds = [...grp.memberIds];
      groupConversation.memberCount = grp.membersCount;
    }
    await saveDb(db);
    broadcastEvent('groups');
    res.json({ ...grp, isMember: joined });
  });

  app.post('/api/groups/:id/open-chat', requireAuth, async (req: AuthRequest, res) => {
    const db = await getDb();
    const userId = req.authUser!.id;
    const grp = db.groups.find((group) => group.id === req.params.id);
    if (!grp) return void res.status(404).json({ error: 'گروه یافت نشد.' });
    if (!grp.memberIds.includes(userId)) {
      res.status(403).json({ error: 'برای باز کردن این گروه‌چت ابتدا عضو گروه شوید.' });
      return;
    }
    const convId = `conv-grp-${grp.id}`;
    let conv = db.conversations.find((conversation) => conversation.id === convId);
    if (!conv) {
      conv = {
        id: convId,
        userIds: [...grp.memberIds],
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
    } else {
      conv.userIds = [...grp.memberIds];
      conv.memberCount = grp.membersCount;
    }
    await saveDb(db);
    broadcastEvent('messages');
    res.json(conv);
  });

  app.get('/api/contests/:id/draw-verification', async (req, res) => {
    const db = await getDb();
    const contest = db.contests.find((item) => item.id === req.params.id);
    if (!contest) return void res.status(404).json({ error: 'مسابقه یافت نشد.' });
    if (contest.status !== 'completed' || !contest.autoPublishWinners) {
      res.json({ available: false });
      return;
    }
    res.json({
      available: true,
      verified: verifyContestDraw(contest),
      drawSeed: contest.drawSeed,
      drawSeedHash: contest.drawSeedHash,
      drawProof: contest.drawProof,
    });
  });

  // --- Server-Authoritative Contest Submission (Zero Client Answer-Key Exposure!) ---
  app.post('/api/contests/:id/submit', requireAuth, async (req: AuthRequest, res) => {
    const db = await getDb();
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
    for (const admin of db.users.filter((candidate) => candidate.role === 'super_admin')) {
      await createNotification(db, {
        userId: admin.id,
        type: 'contest',
        text: 'پاسخ تازه‌ای در مسابقه ثبت شد.',
        actor: user,
        url: '/admin/contests',
        excerpt: contest.title,
      });
    }

    await saveDb(db);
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
  app.post('/api/admin/users/:id/role', requireAdmin, async (req: AuthRequest, res) => {
    const db = await getDb();
    const role = req.body?.role as UserRole;
    const validRoles: UserRole[] = ['user', 'moderator', 'contest_admin'];
    if (!validRoles.includes(role)) return void res.status(400).json({ error: 'نقش نامعتبر است.' });
    const u = db.users.find((x) => x.id === req.params.id);
    if (!u) return void res.status(404).json({ error: 'کاربر یافت نشد.' });
    if (u.role === 'super_admin' || u.id === req.authUser!.id) {
      res.status(403).json({ error: 'تغییر نقش این حساب مجاز نیست.' });
      return;
    }
    u.role = role;
    addAudit(db, req.authUser?.name || 'مدیر سیستم', `تغییر نقش «${u.name}» به ${getRoleLabel(role)}`, 'info');
    await saveDb(db);
    broadcastEvent('users');
    res.json(u);
  });

  app.post('/api/admin/users/:id/suspend', requireAdmin, async (req: AuthRequest, res) => {
    const db = await getDb();
    const u = db.users.find((x) => x.id === req.params.id);
    if (!u) return void res.status(404).json({ error: 'کاربر یافت نشد.' });
    if (u.role === 'super_admin' || u.id === req.authUser!.id) {
      res.status(403).json({ error: 'محدودسازی این حساب مجاز نیست.' });
      return;
    }
    const suspending = u.status !== 'suspended';
    u.status = suspending ? 'suspended' : u.verified ? 'verified' : 'active';
    addAudit(
      db,
      req.authUser?.name || 'مدیر سیستم',
      `${u.status === 'suspended' ? 'محدودسازی' : 'رفع محدودیت'} حساب «${u.name}»`,
      'warning'
    );
    await saveDb(db);
    broadcastEvent('users');
    res.json(u);
  });

  app.post('/api/admin/users/:id/verify', requireAdmin, async (req: AuthRequest, res) => {
    const db = await getDb();
    const u = db.users.find((x) => x.id === req.params.id);
    if (!u) return void res.status(404).json({ error: 'کاربر یافت نشد.' });
    if (u.role === 'super_admin' || u.id === req.authUser!.id) {
      res.status(403).json({ error: 'تغییر تیک این حساب مجاز نیست.' });
      return;
    }
    u.verified = !u.verified;
    if (u.status !== 'suspended') u.status = u.verified ? 'verified' : 'active';
    addAudit(
      db,
      req.authUser?.name || 'مدیر سیستم',
      `${u.verified ? 'اعطای تیک آبی به' : 'لغو تیک آبی از'} «${u.name}»`,
      'success'
    );
    await saveDb(db);
    broadcastEvent('users');
    res.json(u);
  });

  app.post('/api/admin/verifications/:id', requireAdmin, async (req: AuthRequest, res) => {
    const db = await getDb();
    const vr = db.verificationRequests.find((v) => v.id === req.params.id);
    if (!vr) return void res.status(404).json({ error: 'درخواست یافت نشد.' });
    const approved = req.body?.approved === true;
    vr.status = approved ? 'approved' : 'rejected';
    const user = db.users.find((u) => u.id === vr.userId);
    if (user && user.role !== 'super_admin') {
      user.verified = approved;
      if (user.status !== 'suspended') user.status = approved ? 'verified' : 'active';
    }
    addAudit(db, req.authUser?.name || 'مدیر سیستم', `${approved ? 'تایید' : 'رد'} تیک آبی «${vr.name}»`, 'success');
    await saveDb(db);
    broadcastEvent('users');
    res.json(vr);
  });

  app.post('/api/admin/posts/:id/pin', requireAdmin, async (req: AuthRequest, res) => {
    const db = await getDb();
    const post = db.posts.find((p) => p.id === req.params.id);
    if (!post) return void res.status(404).json({ error: 'پست یافت نشد.' });
    post.pinnedInExplore = !post.pinnedInExplore;
    addAudit(db, req.authUser?.name || 'مدیر سیستم', `${post.pinnedInExplore ? 'سنجاق' : 'لغو سنجاق'} پست در کاوش`, 'info');
    await saveDb(db);
    broadcastEvent('posts');
    res.json(post);
  });

  app.post('/api/admin/groups/:id/status', requireAdmin, async (req: AuthRequest, res) => {
    const db = await getDb();
    const grp = db.groups.find((g) => g.id === req.params.id);
    if (!grp) return void res.status(404).json({ error: 'گروه یافت نشد.' });
    const status = req.body?.status === 'approved' ? 'approved' : 'rejected';
    grp.status = status;
    addAudit(db, req.authUser?.name || 'مدیر سیستم', `${status === 'approved' ? 'تایید' : 'رد'} گروه «${grp.name}»`, status === 'approved' ? 'success' : 'warning');
    await saveDb(db);
    broadcastEvent('groups');
    res.json(grp);
  });

  app.patch('/api/admin/groups/:id', requireAdmin, async (req: AuthRequest, res) => {
    const db = await getDb();
    const grp = db.groups.find((group) => group.id === req.params.id);
    if (!grp) return void res.status(404).json({ error: 'گروه یافت نشد.' });
    const name = sanitizeTextInput(req.body?.name, 80);
    const description = sanitizeTextInput(req.body?.description, 240);
    const city = sanitizeTextInput(req.body?.city, 60);
    if (!name) return void res.status(400).json({ error: 'نام گروه الزامی است.' });
    grp.name = name;
    grp.description = description || grp.description;
    grp.city = city || grp.city;
    addAudit(db, req.authUser?.name || 'مدیر سیستم', `به‌روزرسانی تنظیمات گروه «${grp.name}»`, 'info');
    await saveDb(db);
    broadcastEvent('groups');
    res.json(grp);
  });

  app.post('/api/admin/group-reports/:id', requireAdmin, async (req: AuthRequest, res) => {
    const db = await getDb();
    const rep = db.groupReports.find((r) => r.id === req.params.id);
    if (!rep) return void res.status(404).json({ error: 'گزارش یافت نشد.' });
    const status = req.body?.status === 'muted' ? 'muted' : 'dismissed';
    rep.status = status;
    if (status === 'muted' && rep.senderUserId) {
      const sender = db.users.find((user) => user.id === rep.senderUserId);
      if (sender && sender.role !== 'super_admin') {
        db.moderationByUser[sender.id] = {
          ...db.moderationByUser[sender.id],
          mutedUntil: Date.now() + 24 * 60 * 60 * 1000,
        };
      }
    }
    addAudit(db, req.authUser?.name || 'مدیر سیستم', `${status === 'muted' ? 'سکوت ۲۴ ساعته' : 'بستن'} گزارش گروه «${rep.groupName}»`, status === 'muted' ? 'warning' : 'info');
    await saveDb(db);
    broadcastEvent('groups');
    res.json(rep);
  });

  app.post('/api/admin/events', requireAdmin, async (req: AuthRequest, res) => {
    const db = await getDb();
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
    await saveDb(db);
    broadcastEvent('groups');
    res.status(201).json(ev);
  });

  app.post('/api/admin/contests', requireAdmin, async (req: AuthRequest, res) => {
    const db = await getDb();
    const title = sanitizeTextInput(req.body?.title, 120);
    const questionText = sanitizeTextInput(req.body?.questionText, 300);
    if (!title || !questionText) return void res.status(400).json({ error: 'عنوان و متن سوال الزامی است.' });
    const questionType = req.body?.questionType === 'descriptive' ? 'descriptive' : 'mcq';
    const labels = ['الف', 'ب', 'ج', 'د'];
    const optsInput: unknown[] = Array.isArray(req.body?.options) ? req.body.options : [];
    const options = questionType === 'mcq'
      ? optsInput
          .slice(0, 4)
          .map((text: unknown, idx: number) => ({
            id: `opt-${Date.now()}-${idx}`,
            text: sanitizeTextInput(text, 120),
            shortLabel: labels[idx] ?? String(idx + 1),
            count: 0,
          }))
          .filter((option) => option.text)
      : [];
    if (questionType === 'mcq' && options.length < 2) {
      res.status(400).json({ error: 'برای مسابقه چهارگزینه‌ای حداقل دو گزینه معتبر وارد کنید.' });
      return;
    }
    const correctIndex = Number(req.body?.correctIndex);
    if (
      questionType === 'mcq' &&
      (!Number.isInteger(correctIndex) || correctIndex < 0 || correctIndex >= options.length)
    ) {
      res.status(400).json({ error: 'گزینه صحیح معتبر نیست.' });
      return;
    }
    const prizeCount = Number(req.body?.prizeCount);
    if (!Number.isInteger(prizeCount) || prizeCount < 1 || prizeCount > 20) {
      res.status(400).json({ error: 'تعداد برندگان باید بین ۱ تا ۲۰ باشد.' });
      return;
    }
    const prizeAmountLabel = sanitizeTextInput(req.body?.prizeAmountLabel, 60) || '۲,۰۰۰,۰۰۰ تومان';
    const now = Date.now();
    const hasStartsAt = req.body?.startsAt !== undefined && req.body?.startsAt !== null && req.body?.startsAt !== '';
    const hasEndsAt = req.body?.endsAt !== undefined && req.body?.endsAt !== null && req.body?.endsAt !== '';
    const startsAt = optionalTimestamp(req.body?.startsAt) ?? now;
    const endsAt = optionalTimestamp(req.body?.endsAt) ?? startsAt + 86400 * 1000;
    if ((hasStartsAt && optionalTimestamp(req.body?.startsAt) === undefined) || (hasEndsAt && optionalTimestamp(req.body?.endsAt) === undefined)) {
      res.status(400).json({ error: 'تاریخ شروع یا پایان مسابقه معتبر نیست.' });
      return;
    }
    if (endsAt <= startsAt || endsAt <= now) {
      res.status(400).json({ error: 'زمان پایان باید بعد از شروع و در آینده باشد.' });
      return;
    }
    const isScheduled = startsAt > now;
    const maxCycle = Math.max(24, ...db.contests.map((c) => c.cycleNumber));
    const contest: ContestItem = {
      id: `c-${Date.now()}`,
      cycleNumber: maxCycle + 1,
      title,
      description: 'مسابقه ایجادشده از مرکز فرماندهی میدان‌یار',
      questionType,
      questionText,
      imageUrl: isSafeImageUrl(req.body?.imageUrl) || '/src/assets/images/rasht_square_night_1797999897641.jpg',
      options,
      correctOptionId: questionType === 'mcq' ? options[correctIndex].id : undefined,
      hideAnswerWhileActive: true,
      autoPublishWinners: true,
      oneEntryPerUser: true,
      status: isScheduled ? 'scheduled' : 'active',
      remainingSeconds: Math.max(1, Math.floor((endsAt - (isScheduled ? startsAt : now)) / 1000)),
      startsAt,
      endsAt,
      scheduleLabel: isScheduled ? 'زمان‌بندی‌شده' : 'فعال • در حال برگزاری',
      prizeCount,
      prizeAmountLabel,
      totalBudgetLabel: `${prizeCount} × ${prizeAmountLabel}`,
      participantsCount: 0,
      correctCount: 0,
      wrongCount: 0,
      winners: [],
      entries: [],
    };
    db.contests.unshift(contest);
    addAudit(db, req.authUser?.name || 'مدیر سیستم', `ایجاد مسابقه جدید «${title}»`, 'success');
    await saveDb(db);
    broadcastEvent('contests');
    res.status(201).json(contest);
  });

  app.patch('/api/admin/contests/:id', requireAdmin, async (req: AuthRequest, res) => {
    const db = await getDb();
    const contest = db.contests.find((item) => item.id === req.params.id);
    if (!contest) return void res.status(404).json({ error: 'مسابقه یافت نشد.' });
    const title = sanitizeTextInput(req.body?.title, 120);
    const questionText = sanitizeTextInput(req.body?.questionText, 300);
    if (!title || !questionText) return void res.status(400).json({ error: 'عنوان و متن سوال الزامی است.' });
    contest.title = title;
    contest.questionText = questionText;
    if (contest.status === 'scheduled') {
      const hasStartsAt = req.body?.startsAt !== undefined && req.body?.startsAt !== null && req.body?.startsAt !== '';
      const hasEndsAt = req.body?.endsAt !== undefined && req.body?.endsAt !== null && req.body?.endsAt !== '';
      const startsAt = optionalTimestamp(req.body?.startsAt) ?? contest.startsAt ?? Date.now();
      const endsAt = optionalTimestamp(req.body?.endsAt) ?? contest.endsAt ?? startsAt + 86400 * 1000;
      if ((hasStartsAt && optionalTimestamp(req.body?.startsAt) === undefined) || (hasEndsAt && optionalTimestamp(req.body?.endsAt) === undefined)) {
        res.status(400).json({ error: 'تاریخ شروع یا پایان مسابقه معتبر نیست.' });
        return;
      }
      if (endsAt <= startsAt || endsAt <= Date.now()) {
        res.status(400).json({ error: 'زمان پایان باید بعد از شروع و در آینده باشد.' });
        return;
      }
      contest.startsAt = startsAt;
      contest.endsAt = endsAt;
      contest.remainingSeconds = Math.max(1, Math.floor((endsAt - startsAt) / 1000));
      contest.scheduleLabel = startsAt > Date.now() ? 'زمان‌بندی‌شده' : 'فعال • در حال برگزاری';
      if (startsAt <= Date.now()) contest.status = 'active';
    }
    if (contest.status !== 'active' && contest.questionType === 'mcq') {
      const labels = ['الف', 'ب', 'ج', 'د'];
      const optsInput: unknown[] = Array.isArray(req.body?.options) ? req.body.options : [];
      const options = optsInput
        .slice(0, 4)
        .map((text: unknown, idx: number) => ({
          id: `opt-${Date.now()}-${idx}`,
          text: sanitizeTextInput(text, 120),
          shortLabel: labels[idx] ?? String(idx + 1),
          count: 0,
        }))
        .filter((option) => option.text);
      const correctIndex = Number(req.body?.correctIndex);
      if (options.length < 2 || !Number.isInteger(correctIndex) || correctIndex < 0 || correctIndex >= options.length) {
        res.status(400).json({ error: 'گزینه‌ها یا کلید صحیح معتبر نیستند.' });
        return;
      }
      contest.options = options;
      contest.correctOptionId = options[correctIndex].id;
    }
    const prizeCount = Number(req.body?.prizeCount);
    if (!Number.isInteger(prizeCount) || prizeCount < 1 || prizeCount > 20) {
      res.status(400).json({ error: 'تعداد برندگان باید بین ۱ تا ۲۰ باشد.' });
      return;
    }
    contest.prizeCount = prizeCount;
    contest.prizeAmountLabel = sanitizeTextInput(req.body?.prizeAmountLabel, 60) || contest.prizeAmountLabel;
    contest.totalBudgetLabel = `${prizeCount} × ${contest.prizeAmountLabel}`;
    addAudit(db, req.authUser?.name || 'مدیر سیستم', `ویرایش مسابقه «${contest.title}»`, 'info');
    await saveDb(db);
    broadcastEvent('contests');
    res.json(contest);
  });

  app.post('/api/admin/contests/:id/toggle', requireAdmin, async (req: AuthRequest, res) => {
    const db = await getDb();
    const c = db.contests.find((x) => x.id === req.params.id);
    const key = req.body?.key;
    if (!c || !['hideAnswerWhileActive', 'autoPublishWinners', 'oneEntryPerUser'].includes(key)) {
      res.status(400).json({ error: 'درخواست نامعتبر است.' });
      return;
    }
    const k = key as 'hideAnswerWhileActive' | 'autoPublishWinners' | 'oneEntryPerUser';
    c[k] = !c[k];
    await saveDb(db);
    broadcastEvent('contests');
    res.json(c);
  });

  app.post('/api/admin/contests/:id/draw', requireAdmin, async (req: AuthRequest, res) => {
    const db = await getDb();
    const c = db.contests.find((x) => x.id === req.params.id);
    if (!c) return void res.status(404).json({ error: 'مسابقه یافت نشد.' });
    if (c.status !== 'active') {
      res.status(400).json({ error: 'قرعه‌کشی فقط برای مسابقه فعال مجاز است.' });
      return;
    }
    if (c.entries.some((entry) => entry.isCorrect === null)) {
      res.status(400).json({ error: 'ابتدا همه پاسخ‌های تشریحی را داوری کنید.' });
      return;
    }
    const { winners, drawSeed, drawSeedHash, drawProof } = drawWinnersCrypto(c, c.prizeCount);
    if (winners.length === 0) {
      res.status(400).json({ error: 'هیچ پاسخ صحیحی برای قرعه‌کشی ثبت نشده است.' });
      return;
    }
    c.status = 'completed';
    c.remainingSeconds = 0;
    c.endsAt = undefined;
    c.hideAnswerWhileActive = false;
    c.scheduleLabel = 'پایان‌یافته';
    c.winners = winners;
    c.drawSeed = drawSeed;
    c.drawSeedHash = drawSeedHash;
    c.drawProof = drawProof;
    addAudit(
      db,
      req.authUser?.name || 'مدیر سیستم',
      `اجرای قرعه‌کشی رمزنگاری‌شده دوره ${toPersianDigits(c.cycleNumber)} (کد تایید: ${drawSeed})`,
      'success'
    );
    await saveDb(db);
    broadcastEvent('contests');
    res.json({ winners, drawSeed, drawSeedHash, drawProof, contest: c });
  });

  app.post('/api/admin/contests/:id/grade', requireAdmin, async (req: AuthRequest, res) => {
    const db = await getDb();
    const c = db.contests.find((x) => x.id === req.params.id);
    if (!c) return void res.status(404).json({ error: 'مسابقه یافت نشد.' });
    if (c.questionType !== 'descriptive') {
      res.status(400).json({ error: 'داوری فقط برای پاسخ‌های تشریحی است.' });
      return;
    }
    const entry = c.entries.find((e) => e.id === req.body?.entryId);
    if (!entry) return void res.status(404).json({ error: 'پاسخ یافت نشد.' });
    const prev = entry.isCorrect;
    const isCorrect = Boolean(req.body?.isCorrect);
    entry.isCorrect = isCorrect;
    if (prev === true) c.correctCount = Math.max(0, c.correctCount - 1);
    if (prev === false) c.wrongCount = Math.max(0, c.wrongCount - 1);
    if (isCorrect) c.correctCount += 1;
    else c.wrongCount += 1;
    addAudit(db, req.authUser?.name || 'مدیر سیستم', `داوری پاسخ ${entry.id} در دوره ${toPersianDigits(c.cycleNumber)}`, 'info');
    await saveDb(db);
    broadcastEvent('contests');
    res.json(c);
  });

  // --- REAL Case Verdict Enforcement (Actually deletes/mutes/suspends!) ---
  app.post('/api/admin/cases/:id/verdict', requireAdmin, async (req: AuthRequest, res) => {
    const db = await getDb();
    const cs = db.cases.find((x) => x.id === req.params.id);
    if (!cs) return void res.status(404).json({ error: 'پرونده یافت نشد.' });
    const verdict = req.body?.verdict as NonNullable<ModerationCase['verdict']>;
    const valid = ['delete_warn', 'mute_24h', 'ban_permanent', 'dismiss'];
    if (!valid.includes(verdict)) return void res.status(400).json({ error: 'حکم نامعتبر است.' });

    const accused = db.users.find((u) => u.handle === cs.accusedHandle);
    if (accused?.role === 'super_admin' && verdict !== 'dismiss') {
      res.status(403).json({ error: 'اجرای حکم روی حساب سوپرادمین مجاز نیست.' });
      return;
    }
    cs.status = 'resolved';
    cs.verdict = verdict;
    cs.auditNote = sanitizeTextInput(req.body?.auditNote, 500) || cs.auditNote;

    if (verdict === 'delete_warn') {
      if (cs.commentId) {
        const comment = db.comments.find((item) => item.id === cs.commentId);
        db.comments = db.comments.filter((item) => item.id !== cs.commentId);
        if (comment) {
          const post = db.posts.find((item) => item.id === comment.postId);
          if (post) post.commentsCount = Math.max(0, post.commentsCount - 1);
        }
      } else {
        db.posts = db.posts.filter((post) => post.id !== cs.postId);
      }
      if (accused) {
        accused.warningsCount += 1;
        accused.trustScore = Math.max(0, accused.trustScore - 15);
      }
    } else if (verdict === 'mute_24h') {
      if (accused) {
        db.moderationByUser[accused.id] = {
          ...db.moderationByUser[accused.id],
          mutedUntil: Date.now() + 24 * 60 * 60 * 1000,
        };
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
    await saveDb(db);
    broadcastEvent('cases');
    res.json(cs);
  });

  app.post('/api/admin/cases/:id/reopen', requireAdmin, async (req: AuthRequest, res) => {
    const db = await getDb();
    const cs = db.cases.find((x) => x.id === req.params.id);
    if (!cs) return void res.status(404).json({ error: 'پرونده یافت نشد.' });
    cs.status = 'pending';
    cs.verdict = undefined;
    await saveDb(db);
    broadcastEvent('cases');
    res.json(cs);
  });

  app.post('/api/admin/system/toggle', requireAdmin, async (req: AuthRequest, res) => {
    const db = await getDb();
    const key = req.body?.key;
    const allowed = ['openRegistration', 'autoSpamFilter', 'maintenanceMode'];
    if (!allowed.includes(key)) return void res.status(400).json({ error: 'کلید نامعتبر است.' });
    const k = key as 'openRegistration' | 'autoSpamFilter' | 'maintenanceMode';
    db.systemSettings[k] = !db.systemSettings[k];
    addAudit(db, req.authUser?.name || 'مدیر سیستم', `تغییر تنظیم سیستم ${k}`, 'info');
    await saveDb(db);
    res.json(db.systemSettings);
  });

  app.post('/api/admin/system/clear-cache', requireAdmin, async (req: AuthRequest, res) => {
    const db = await getDb();
    db.systemSettings.cacheSizeMb = 0;
    db.systemSettings.lastCacheClearedAt = 'هم‌اکنون';
    addAudit(db, req.authUser?.name || 'مدیر سیستم', 'پاک‌سازی حافظه کش سرور', 'info');
    await saveDb(db);
    clearDbCache();
    clearRateLimitBuckets();
    res.json(db.systemSettings);
  });

  app.get('/api/admin/system/backup', requireAdmin, async (_req, res) => {
    const db = await getDb();
    db.systemSettings.lastBackupAt = 'هم‌اکنون';
    const safeSnapshot = {
      ...db,
      credentials: '[REDACTED]',
      authSessions: '[REDACTED]',
      totpByUser: '[REDACTED]',
      authChallenges: '[REDACTED]',
      pushSubscriptions: '[REDACTED]',
    };
    await saveDb(db);
    res.setHeader('Content-Type', 'application/json');
    res.setHeader('Content-Disposition', `attachment; filename="meydanyar-backup-${Date.now()}.json"`);
    res.send(JSON.stringify(safeSnapshot, null, 2));
  });

  app.post('/api/admin/system/reset', requireAdmin, async (_req, res) => {
    const fresh = await resetDb();
    ensureAdminUser(fresh);
    await saveDb(fresh);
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
      app.get('/@vite/client', async (_req, res) => {
        res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
        res.setHeader('Cache-Control', 'no-store');
        res.send(viteClientStub);
      });
    }
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', async (req, res, next) => {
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
