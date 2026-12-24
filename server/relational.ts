import type { Prisma } from '@prisma/client';
import { prisma } from './prisma.ts';
import type {
  AuthChallenge,
  ServerDatabase,
  StoredPushSubscription,
  StoredSession,
  StoredTotp,
} from './db.ts';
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

function toJsonValue(value: unknown): Prisma.InputJsonValue {
  return JSON.parse(JSON.stringify(value)) as Prisma.InputJsonValue;
}

type MapScope =
  | 'privacyByUser'
  | 'draftsByUser'
  | 'postActivityByUser'
  | 'commentLikesByUser'
  | 'blockedByUser'
  | 'mutedByUser'
  | 'moderationByUser'
  | 'followingByUser';

const mapScopes: MapScope[] = [
  'privacyByUser',
  'draftsByUser',
  'postActivityByUser',
  'commentLikesByUser',
  'blockedByUser',
  'mutedByUser',
  'moderationByUser',
  'followingByUser',
];

export async function loadRelationalDb(): Promise<Partial<ServerDatabase> | null> {
  const [
    users,
    posts,
    comments,
    conversations,
    notifications,
    friendRequests,
    groups,
    events,
    contests,
    cases,
    groupReports,
    verificationRequests,
    auditLogs,
    credentials,
    authSessions,
    totpRecords,
    authChallenges,
    pushSubscriptions,
    keyValues,
    metadata,
  ] = await Promise.all([
    prisma.userRecord.findMany(),
    prisma.postRecord.findMany(),
    prisma.commentRecord.findMany(),
    prisma.conversationRecord.findMany(),
    prisma.notificationRecord.findMany(),
    prisma.friendRequestRecord.findMany(),
    prisma.groupRecord.findMany(),
    prisma.eventRecord.findMany(),
    prisma.contestRecord.findMany(),
    prisma.moderationCaseRecord.findMany(),
    prisma.groupReportRecord.findMany(),
    prisma.verificationRequestRecord.findMany(),
    prisma.auditLogRecord.findMany(),
    prisma.credentialRecord.findMany(),
    prisma.authSessionRecord.findMany(),
    prisma.totpRecord.findMany(),
    prisma.authChallengeRecord.findMany(),
    prisma.pushSubscriptionRecord.findMany(),
    prisma.keyValueRecord.findMany(),
    prisma.metadataRecord.findMany(),
  ]);
  const hasRecords = [
    users, posts, comments, conversations, notifications, friendRequests, groups, events, contests,
    cases, groupReports, verificationRequests, auditLogs, credentials, authSessions, totpRecords,
    authChallenges, pushSubscriptions, keyValues, metadata,
  ].some((records) => records.length > 0);
  if (!hasRecords) return null;

  const parsed: Partial<ServerDatabase> = {
    users: users.map((row) => row.payload as unknown as UserAccount),
    posts: posts.map((row) => ({ ...row.payload as unknown as PostItem, authorId: row.authorId })),
    comments: comments.map((row) => ({
      ...row.payload as unknown as PostComment,
      postId: row.postId,
      authorId: row.authorId,
    })),
    conversations: conversations.map((row) => row.payload as unknown as Conversation),
    notifications: notifications.map((row) => ({ ...row.payload as unknown as NotificationItem, userId: row.userId })),
    friendRequests: friendRequests.map((row) => ({
      ...row.payload as unknown as FriendRequest,
      fromUserId: row.fromUserId,
      toUserId: row.toUserId,
    })),
    groups: groups.map((row) => row.payload as unknown as CommunityGroup),
    events: events.map((row) => row.payload as unknown as GatheringEvent),
    contests: contests.map((row) => row.payload as unknown as ContestItem),
    cases: cases.map((row) => row.payload as unknown as ModerationCase),
    groupReports: groupReports.map((row) => row.payload as unknown as GroupReport),
    verificationRequests: verificationRequests.map((row) => ({
      ...row.payload as unknown as VerificationRequest,
      userId: row.userId,
    })),
    auditLogs: auditLogs.map((row) => row.payload as unknown as AuditLogItem),
    credentials: Object.fromEntries(credentials.map((row) => [row.key, { userId: row.userId, passwordHash: row.passwordHash }])),
    authSessions: authSessions.map((row) => ({ ...row.payload as unknown as StoredSession, userId: row.userId })),
    totpByUser: Object.fromEntries(totpRecords.map((row) => [row.userId, { secret: row.secret, enabled: row.enabled } satisfies StoredTotp])),
    authChallenges: authChallenges.map((row) => row.payload as unknown as AuthChallenge),
    pushSubscriptions: pushSubscriptions.map((row) => ({ ...row.payload as unknown as StoredPushSubscription, userId: row.userId, endpoint: row.endpoint })),
  };

  for (const row of keyValues) {
    if (!mapScopes.includes(row.scope as MapScope)) continue;
    const scope = row.scope as MapScope;
    const target = parsed[scope] as unknown as Record<string, unknown> | undefined;
    if (target) target[row.key] = row.payload;
  }
  const systemSettings = metadata.find((row) => row.key === 'systemSettings');
  const sessionsList = metadata.find((row) => row.key === 'sessionsList');
  if (systemSettings) parsed.systemSettings = systemSettings.payload as unknown as SystemSettings;
  if (sessionsList) parsed.sessionsList = sessionsList.payload as unknown as ActiveSession[];
  return parsed;
}

export async function saveRelationalDb(db: ServerDatabase): Promise<void> {
  const keyValues = mapScopes.flatMap((scope) => {
    const values = db[scope] as unknown as Record<string, unknown>;
    return Object.entries(values).map(([key, payload]) => ({ scope, key, payload: toJsonValue(payload) }));
  });
  const metadata = [
    { key: 'systemSettings', payload: toJsonValue(db.systemSettings) },
    { key: 'sessionsList', payload: toJsonValue(db.sessionsList) },
  ];

  await prisma.$transaction(async (tx) => {
    await tx.appState.upsert({
      where: { id: 1 },
      update: { data: toJsonValue(db) as Prisma.InputJsonObject },
      create: { id: 1, data: toJsonValue(db) as Prisma.InputJsonObject },
    });

    await tx.userRecord.deleteMany();
    await tx.postRecord.deleteMany();
    await tx.commentRecord.deleteMany();
    await tx.conversationRecord.deleteMany();
    await tx.notificationRecord.deleteMany();
    await tx.friendRequestRecord.deleteMany();
    await tx.groupRecord.deleteMany();
    await tx.eventRecord.deleteMany();
    await tx.contestRecord.deleteMany();
    await tx.moderationCaseRecord.deleteMany();
    await tx.groupReportRecord.deleteMany();
    await tx.verificationRequestRecord.deleteMany();
    await tx.auditLogRecord.deleteMany();
    await tx.credentialRecord.deleteMany();
    await tx.authSessionRecord.deleteMany();
    await tx.totpRecord.deleteMany();
    await tx.authChallengeRecord.deleteMany();
    await tx.pushSubscriptionRecord.deleteMany();
    await tx.keyValueRecord.deleteMany();
    await tx.metadataRecord.deleteMany();

    if (db.users.length) await tx.userRecord.createMany({ data: db.users.map((user) => ({ id: user.id, payload: toJsonValue(user) })) });
    if (db.posts.length) await tx.postRecord.createMany({ data: db.posts.map((post) => ({ id: post.id, authorId: post.authorId, payload: toJsonValue(post) })) });
    if (db.comments.length) await tx.commentRecord.createMany({ data: db.comments.map((comment) => ({ id: comment.id, postId: comment.postId, authorId: comment.authorId, payload: toJsonValue(comment) })) });
    if (db.conversations.length) await tx.conversationRecord.createMany({ data: db.conversations.map((conversation) => ({ id: conversation.id, payload: toJsonValue(conversation) })) });
    if (db.notifications.length) await tx.notificationRecord.createMany({ data: db.notifications.map((notification) => ({ id: notification.id, userId: notification.userId, payload: toJsonValue(notification) })) });
    if (db.friendRequests.length) await tx.friendRequestRecord.createMany({ data: db.friendRequests.map((request) => ({ id: request.id, fromUserId: request.fromUserId, toUserId: request.toUserId, payload: toJsonValue(request) })) });
    if (db.groups.length) await tx.groupRecord.createMany({ data: db.groups.map((group) => ({ id: group.id, payload: toJsonValue(group) })) });
    if (db.events.length) await tx.eventRecord.createMany({ data: db.events.map((event) => ({ id: event.id, payload: toJsonValue(event) })) });
    if (db.contests.length) await tx.contestRecord.createMany({ data: db.contests.map((contest) => ({ id: contest.id, payload: toJsonValue(contest) })) });
    if (db.cases.length) await tx.moderationCaseRecord.createMany({ data: db.cases.map((item) => ({ id: item.id, payload: toJsonValue(item) })) });
    if (db.groupReports.length) await tx.groupReportRecord.createMany({ data: db.groupReports.map((report) => ({ id: report.id, payload: toJsonValue(report) })) });
    if (db.verificationRequests.length) await tx.verificationRequestRecord.createMany({ data: db.verificationRequests.map((request) => ({ id: request.id, userId: request.userId, payload: toJsonValue(request) })) });
    if (db.auditLogs.length) await tx.auditLogRecord.createMany({ data: db.auditLogs.map((log) => ({ id: log.id, payload: toJsonValue(log) })) });
    const credentialRows = Object.entries(db.credentials).map(([key, credential]) => ({ key, userId: credential.userId, passwordHash: credential.passwordHash }));
    if (credentialRows.length) await tx.credentialRecord.createMany({ data: credentialRows });
    if (db.authSessions.length) await tx.authSessionRecord.createMany({ data: db.authSessions.map((session) => ({ tokenHash: session.tokenHash, userId: session.userId, payload: toJsonValue(session) })) });
    const totpRows = Object.entries(db.totpByUser).map(([userId, totp]) => ({ userId, secret: totp.secret, enabled: totp.enabled }));
    if (totpRows.length) await tx.totpRecord.createMany({ data: totpRows });
    if (db.authChallenges.length) await tx.authChallengeRecord.createMany({ data: db.authChallenges.map((challenge) => ({ tokenHash: challenge.tokenHash, userId: challenge.userId, payload: toJsonValue(challenge) })) });
    if (db.pushSubscriptions.length) await tx.pushSubscriptionRecord.createMany({ data: db.pushSubscriptions.map((subscription) => ({ id: subscription.id, userId: subscription.userId, endpoint: subscription.endpoint, payload: toJsonValue(subscription) })) });
    if (keyValues.length) await tx.keyValueRecord.createMany({ data: keyValues });
    await tx.metadataRecord.createMany({ data: metadata });
  });
}
