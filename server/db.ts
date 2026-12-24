import fs from 'node:fs';
import path from 'node:path';
import {
  INITIAL_AUDIT_LOGS,
  INITIAL_COMMENTS,
  INITIAL_CONTESTS,
  INITIAL_CONVERSATIONS,
  INITIAL_CURRENT_USER,
  INITIAL_EVENTS,
  INITIAL_FRIEND_REQUESTS,
  INITIAL_GROUP_REPORTS,
  INITIAL_GROUPS,
  INITIAL_MODERATION_CASES,
  INITIAL_NOTIFICATIONS,
  INITIAL_POSTS,
  INITIAL_PRIVACY_SETTINGS,
  INITIAL_SESSIONS,
  INITIAL_SYSTEM_SETTINGS,
  INITIAL_USERS,
  INITIAL_VERIFICATION_REQUESTS,
} from '../src/data/seedData.ts';
import type {
  ActiveSession,
  AuditLogItem,
  CommunityGroup,
  ContestItem,
  Conversation,
  FriendRequest,
  GatheringEvent,
  GroupReport,
  ModerationCase,
  NotificationItem,
  PostComment,
  PostDraft,
  PostItem,
  SystemSettings,
  UserAccount,
  UserPrivacySettings,
  VerificationRequest,
} from '../src/types/hamnava.ts';

export interface StoredCredential {
  userId: string;
  passwordHash: string;
}

export interface StoredSession {
  tokenHash: string;
  userId: string;
  isAdmin: boolean;
  createdAt: number;
  expiresAt: number;
  device: string;
}

export interface PostActivity {
  liked?: boolean;
  disliked?: boolean;
  hearted?: boolean;
  bookmarked?: boolean;
  reposted?: boolean;
  votedOptionId?: string;
}

export interface ServerDatabase {
  users: UserAccount[];
  posts: PostItem[];
  comments: PostComment[];
  conversations: Conversation[];
  notifications: NotificationItem[];
  friendRequests: FriendRequest[];
  groups: CommunityGroup[];
  events: GatheringEvent[];
  contests: ContestItem[];
  cases: ModerationCase[];
  groupReports: GroupReport[];
  verificationRequests: VerificationRequest[];
  auditLogs: AuditLogItem[];
  systemSettings: SystemSettings;
  privacyByUser: Record<string, UserPrivacySettings>;
  sessionsList: ActiveSession[];
  draftsByUser: Record<string, PostDraft[]>;
  postActivityByUser: Record<string, Record<string, PostActivity>>;
  commentLikesByUser: Record<string, string[]>;
  blockedByUser: Record<string, string[]>;
  mutedByUser: Record<string, string[]>;
  moderationByUser: Record<string, { mutedUntil?: number }>;
  followingByUser: Record<string, string[]>;
  credentials: Record<string, StoredCredential>;
  authSessions: StoredSession[];
}

export const DATA_DIR = path.resolve(process.env.DATA_DIR || path.join(process.cwd(), 'data'));
export const UPLOADS_DIR = path.resolve(DATA_DIR, 'uploads');
const DB_FILE = path.resolve(DATA_DIR, 'hamnava-db.json');

function ensureDirs() {
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
  if (!fs.existsSync(UPLOADS_DIR)) fs.mkdirSync(UPLOADS_DIR, { recursive: true });
}

export function createSeedDatabase(): ServerDatabase {
  const now = Date.now();
  const contests: ContestItem[] = structuredClone(INITIAL_CONTESTS).map((c) => ({
    ...c,
    endsAt:
      c.status === 'active'
        ? now + c.remainingSeconds * 1000
        : undefined,
  }));

  const defaultFollowing = INITIAL_USERS.filter((u) => u.isFollowing).map((u) => u.id);

  return {
    users: structuredClone(INITIAL_USERS),
    posts: structuredClone(INITIAL_POSTS),
    comments: structuredClone(INITIAL_COMMENTS),
    conversations: structuredClone(INITIAL_CONVERSATIONS),
    notifications: structuredClone(INITIAL_NOTIFICATIONS),
    friendRequests: structuredClone(INITIAL_FRIEND_REQUESTS),
    groups: structuredClone(INITIAL_GROUPS),
    events: structuredClone(INITIAL_EVENTS),
    contests,
    cases: structuredClone(INITIAL_MODERATION_CASES),
    groupReports: structuredClone(INITIAL_GROUP_REPORTS),
    verificationRequests: structuredClone(INITIAL_VERIFICATION_REQUESTS),
    auditLogs: structuredClone(INITIAL_AUDIT_LOGS),
    systemSettings: structuredClone(INITIAL_SYSTEM_SETTINGS),
    privacyByUser: {
      [INITIAL_CURRENT_USER.id]: structuredClone(INITIAL_PRIVACY_SETTINGS),
    },
    sessionsList: structuredClone(INITIAL_SESSIONS),
    draftsByUser: {},
    postActivityByUser: {},
    commentLikesByUser: {},
    blockedByUser: {},
    mutedByUser: {},
    moderationByUser: {},
    followingByUser: {
      [INITIAL_CURRENT_USER.id]: defaultFollowing,
    },
    credentials: {},
    authSessions: [],
  };
}

let cachedDb: ServerDatabase | null = null;

export function clearDbCache(): void {
  cachedDb = null;
}

export function migrateDatabase(parsed: Partial<ServerDatabase>, seed: ServerDatabase): ServerDatabase {
  const legacyUserId = INITIAL_CURRENT_USER.id;
  return {
    ...seed,
    ...parsed,
    conversations: (parsed.conversations ?? seed.conversations).map((conversation) => ({
      ...conversation,
      userIds:
        Array.isArray(conversation.userIds) && conversation.userIds.length > 0
          ? conversation.userIds
          : [legacyUserId],
    })),
    notifications: (parsed.notifications ?? seed.notifications).map((notification) => ({
      ...notification,
      userId: notification.userId || legacyUserId,
    })),
    friendRequests: (parsed.friendRequests ?? seed.friendRequests).map((request) => ({
      ...request,
      fromUserId: request.fromUserId || '',
      toUserId: request.toUserId || legacyUserId,
    })),
    groups: (parsed.groups ?? seed.groups).map((group) => ({
      ...group,
      memberIds: Array.isArray(group.memberIds)
        ? group.memberIds
        : group.isMember
          ? [legacyUserId]
          : [],
    })),
    sessionsList: (parsed.sessionsList ?? seed.sessionsList).map((session) => ({
      ...session,
      userId: session.userId || legacyUserId,
    })),
    draftsByUser: parsed.draftsByUser ?? {},
    postActivityByUser: parsed.postActivityByUser ?? {},
    commentLikesByUser: parsed.commentLikesByUser ?? {},
    blockedByUser: parsed.blockedByUser ?? {},
    mutedByUser: parsed.mutedByUser ?? {},
    moderationByUser: parsed.moderationByUser ?? {},
    followingByUser: parsed.followingByUser ?? seed.followingByUser,
    credentials: parsed.credentials ?? {},
    authSessions: parsed.authSessions ?? [],
  };
}

export function getDb(): ServerDatabase {
  ensureDirs();
  if (cachedDb) return cachedDb;
  if (fs.existsSync(DB_FILE)) {
    try {
      const raw = fs.readFileSync(DB_FILE, 'utf-8');
      const parsed = JSON.parse(raw) as Partial<ServerDatabase>;
      const seed = createSeedDatabase();
      cachedDb = migrateDatabase(parsed, seed);
      return cachedDb;
    } catch {
      // Fallback to fresh seed if JSON file was corrupted
    }
  }
  cachedDb = createSeedDatabase();
  saveDb(cachedDb);
  return cachedDb;
}

export function saveDb(db: ServerDatabase): void {
  ensureDirs();
  cachedDb = db;
  const tmpFile = `${DB_FILE}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tmpFile, JSON.stringify(db, null, 2), 'utf-8');
  fs.renameSync(tmpFile, DB_FILE);
}

export function resetDb(): ServerDatabase {
  const fresh = createSeedDatabase();
  saveDb(fresh);
  return fresh;
}
