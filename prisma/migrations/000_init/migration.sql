-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateTable
CREATE TABLE IF NOT EXISTS "AppState" (
    "id" INTEGER NOT NULL DEFAULT 1,
    "data" JSONB NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AppState_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE IF NOT EXISTS "UserRecord" (
    "id" TEXT NOT NULL,
    "payload" JSONB NOT NULL,

    CONSTRAINT "UserRecord_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE IF NOT EXISTS "PostRecord" (
    "id" TEXT NOT NULL,
    "authorId" TEXT NOT NULL,
    "payload" JSONB NOT NULL,

    CONSTRAINT "PostRecord_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE IF NOT EXISTS "CommentRecord" (
    "id" TEXT NOT NULL,
    "postId" TEXT NOT NULL,
    "authorId" TEXT NOT NULL,
    "payload" JSONB NOT NULL,

    CONSTRAINT "CommentRecord_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE IF NOT EXISTS "ConversationRecord" (
    "id" TEXT NOT NULL,
    "payload" JSONB NOT NULL,

    CONSTRAINT "ConversationRecord_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE IF NOT EXISTS "NotificationRecord" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "payload" JSONB NOT NULL,

    CONSTRAINT "NotificationRecord_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE IF NOT EXISTS "FriendRequestRecord" (
    "id" TEXT NOT NULL,
    "fromUserId" TEXT NOT NULL,
    "toUserId" TEXT NOT NULL,
    "payload" JSONB NOT NULL,

    CONSTRAINT "FriendRequestRecord_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE IF NOT EXISTS "GroupRecord" (
    "id" TEXT NOT NULL,
    "payload" JSONB NOT NULL,

    CONSTRAINT "GroupRecord_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE IF NOT EXISTS "EventRecord" (
    "id" TEXT NOT NULL,
    "payload" JSONB NOT NULL,

    CONSTRAINT "EventRecord_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE IF NOT EXISTS "ContestRecord" (
    "id" TEXT NOT NULL,
    "payload" JSONB NOT NULL,

    CONSTRAINT "ContestRecord_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE IF NOT EXISTS "ModerationCaseRecord" (
    "id" TEXT NOT NULL,
    "payload" JSONB NOT NULL,

    CONSTRAINT "ModerationCaseRecord_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE IF NOT EXISTS "GroupReportRecord" (
    "id" TEXT NOT NULL,
    "payload" JSONB NOT NULL,

    CONSTRAINT "GroupReportRecord_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE IF NOT EXISTS "VerificationRequestRecord" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "payload" JSONB NOT NULL,

    CONSTRAINT "VerificationRequestRecord_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE IF NOT EXISTS "AuditLogRecord" (
    "id" TEXT NOT NULL,
    "payload" JSONB NOT NULL,

    CONSTRAINT "AuditLogRecord_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE IF NOT EXISTS "CredentialRecord" (
    "key" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "passwordHash" TEXT NOT NULL,

    CONSTRAINT "CredentialRecord_pkey" PRIMARY KEY ("key")
);

-- CreateTable
CREATE TABLE IF NOT EXISTS "AuthSessionRecord" (
    "tokenHash" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "payload" JSONB NOT NULL,

    CONSTRAINT "AuthSessionRecord_pkey" PRIMARY KEY ("tokenHash")
);

-- CreateTable
CREATE TABLE IF NOT EXISTS "TotpRecord" (
    "userId" TEXT NOT NULL,
    "secret" TEXT NOT NULL,
    "enabled" BOOLEAN NOT NULL,

    CONSTRAINT "TotpRecord_pkey" PRIMARY KEY ("userId")
);

-- CreateTable
CREATE TABLE IF NOT EXISTS "AuthChallengeRecord" (
    "tokenHash" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "payload" JSONB NOT NULL,

    CONSTRAINT "AuthChallengeRecord_pkey" PRIMARY KEY ("tokenHash")
);

-- CreateTable
CREATE TABLE IF NOT EXISTS "PushSubscriptionRecord" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "endpoint" TEXT NOT NULL,
    "payload" JSONB NOT NULL,

    CONSTRAINT "PushSubscriptionRecord_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE IF NOT EXISTS "KeyValueRecord" (
    "scope" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "payload" JSONB NOT NULL,

    CONSTRAINT "KeyValueRecord_pkey" PRIMARY KEY ("scope","key")
);

-- CreateTable
CREATE TABLE IF NOT EXISTS "MetadataRecord" (
    "key" TEXT NOT NULL,
    "payload" JSONB NOT NULL,

    CONSTRAINT "MetadataRecord_pkey" PRIMARY KEY ("key")
);

-- CreateIndex
CREATE INDEX IF NOT EXISTS "PostRecord_authorId_idx" ON "PostRecord"("authorId");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "CommentRecord_postId_idx" ON "CommentRecord"("postId");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "CommentRecord_authorId_idx" ON "CommentRecord"("authorId");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "NotificationRecord_userId_idx" ON "NotificationRecord"("userId");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "FriendRequestRecord_toUserId_idx" ON "FriendRequestRecord"("toUserId");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "VerificationRequestRecord_userId_idx" ON "VerificationRequestRecord"("userId");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "CredentialRecord_userId_idx" ON "CredentialRecord"("userId");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "AuthSessionRecord_userId_idx" ON "AuthSessionRecord"("userId");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "AuthChallengeRecord_userId_idx" ON "AuthChallengeRecord"("userId");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "PushSubscriptionRecord_userId_idx" ON "PushSubscriptionRecord"("userId");

-- CreateIndex
CREATE UNIQUE INDEX IF NOT EXISTS "PushSubscriptionRecord_userId_endpoint_key" ON "PushSubscriptionRecord"("userId", "endpoint");

