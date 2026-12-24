export type AppRoute =
  | 'timeline'
  | 'messages'
  | 'notifications'
  | 'friends'
  | 'group-detail'
  | 'profile'
  | 'post-detail'
  | 'settings'
  | 'create-post'
  | 'bookmarks'
  | 'contests'
  | 'auth'
  | 'admin-dashboard'
  | 'admin-users'
  | 'admin-posts'
  | 'admin-groups'
  | 'admin-contests'
  | 'admin-settings'
  | 'admin-case-review';

export type UserRole = 'user' | 'moderator' | 'contest_admin' | 'super_admin';
export type UserStatus = 'active' | 'verified' | 'pending' | 'suspended';

export interface UserAccount {
  id: string;
  name: string;
  handle: string;
  phone?: string;
  bio: string;
  city: string;
  website?: string;
  joinedAt: string;
  avatarUrl?: string;
  avatarInitials: string;
  avatarTint: string;
  isOnline: boolean;
  verified: boolean;
  role: UserRole;
  status: UserStatus;
  followersCount: number;
  followingCount: number;
  postsCount: number;
  contestsWon: number;
  contestsEntered: number;
  warningsCount: number;
  trustScore: number;
  title?: string;
  isFollowing?: boolean;
  isMuted?: boolean;
}

export interface PollOption {
  id: string;
  text: string;
  votes: number;
}

export interface PostPoll {
  question: string;
  options: PollOption[];
  votedOptionId?: string | null;
  endsLabel: string;
}

export interface PostComment {
  id: string;
  postId: string;
  authorId: string;
  authorName: string;
  authorHandle: string;
  authorAvatarUrl?: string;
  authorInitials: string;
  authorTint: string;
  authorOnline: boolean;
  isAuthor?: boolean;
  content: string;
  createdAt: string;
  likes: number;
  likedByMe?: boolean;
  parentId?: string | null;
}

export interface PostItem {
  id: string;
  authorId: string;
  authorName: string;
  authorHandle: string;
  authorAvatarUrl?: string;
  authorInitials: string;
  authorTint: string;
  authorOnline: boolean;
  authorVerified: boolean;
  city: string;
  createdAt: string;
  timestamp: number;
  content: string;
  hashtags: string[];
  imageUrl?: string;
  imageUrls?: string[];
  imageAlt?: string;
  editedAt?: string;
  audience: 'public' | 'followers' | 'group';
  groupId?: string;
  pinnedInProfile?: boolean;
  pinnedInExplore?: boolean;
  reported?: boolean;
  reportCount?: number;
  likes: number;
  dislikes?: number;
  hearts?: number;
  commentsCount: number;
  bookmarks: number;
  reposts: number;
  views: number;
  likedByMe?: boolean;
  dislikedByMe?: boolean;
  heartedByMe?: boolean;
  bookmarkedByMe?: boolean;
  repostedByMe?: boolean;
  poll?: PostPoll;
  eventInfo?: {
    dateLabel: string;
    location: string;
  };
  category: 'night-gathering' | 'rasht-square' | 'iran-flag' | 'mirza';
}

export interface ChatMessage {
  id: string;
  senderId: string;
  senderName?: string;
  text: string;
  imageUrl?: string;
  createdAt: string;
  isMine: boolean;
  read: boolean;
}

export interface Conversation {
  id: string;
  userIds: string[];
  participantName: string;
  participantHandle: string;
  participantAvatarUrl?: string;
  participantInitials: string;
  participantTint: string;
  isOnline: boolean;
  verified?: boolean;
  isGroup: boolean;
  memberCount?: number;
  unreadCount: number;
  lastTime: string;
  messages: ChatMessage[];
}

export interface NotificationItem {
  id: string;
  userId: string;
  type: 'follow' | 'comment' | 'mention' | 'like' | 'event' | 'invite' | 'contest';
  actorUserId?: string;
  actorName: string;
  actorAvatarUrl?: string;
  actorInitials: string;
  actorTint: string;
  actorOnline: boolean;
  text: string;
  excerpt?: string;
  createdAt: string;
  group: 'today' | 'earlier';
  read: boolean;
  previewImageUrl?: string;
  actionTaken?: 'followed' | 'accepted' | 'rejected' | null;
  targetPostId?: string;
}

export interface FriendRequest {
  id: string;
  fromUserId: string;
  toUserId: string;
  name: string;
  handle: string;
  bio: string;
  mutualCount: number;
  avatarInitials: string;
  avatarTint: string;
  isOnline: boolean;
}

export interface CommunityGroup {
  id: string;
  memberIds: string[];
  name: string;
  description: string;
  city: string;
  membersCount: number;
  postsToday: number;
  messagesToday: number;
  coverUrl: string;
  adminName: string;
  isMember: boolean;
  status: 'approved' | 'pending' | 'rejected';
  isSuggested?: boolean;
}

export interface GatheringEvent {
  id: string;
  title: string;
  city: string;
  location: string;
  timeLabel: string;
  coordinator: string;
  note: string;
  status: 'approved' | 'pending';
  attendeesCount: number;
}

export interface ContestOption {
  id: string;
  text: string;
  shortLabel: string;
  count: number;
}

export interface ContestEntry {
  id: string;
  userId: string;
  userName: string;
  userCity: string;
  submittedAt: string;
  trackingCode: string;
  selectedOptionId?: string;
  descriptiveAnswer?: string;
  isCorrect: boolean | null; // null = pending review for descriptive
}

export interface ContestItem {
  id: string;
  cycleNumber: number;
  title: string;
  description: string;
  questionType: 'mcq' | 'descriptive';
  questionText: string;
  imageUrl: string;
  options: ContestOption[];
  correctOptionId?: string;
  hideAnswerWhileActive: boolean;
  autoPublishWinners: boolean;
  oneEntryPerUser: boolean;
  status: 'active' | 'scheduled' | 'completed';
  remainingSeconds: number;
  startsAt?: number;
  endsAt?: number;
  drawSeed?: string;
  drawSeedHash?: string;
  drawProof?: {
    algorithm: 'sha256-seed-entry-v1';
    seedHash: string;
    entries: { id: string; commitment: string }[];
    winnerEntryIds: string[];
  };
  scheduleLabel: string;
  prizeCount: number;
  prizeAmountLabel: string;
  totalBudgetLabel: string;
  participantsCount: number;
  correctCount: number;
  wrongCount: number;
  winners: {
    id: string;
    entryId?: string;
    name: string;
    city: string;
    prize: string;
    trackingCode: string;
  }[];
  entries: ContestEntry[];
  userSubmitted?: {
    trackingCode: string;
    selectedOptionId?: string;
    descriptiveAnswer?: string;
    submittedAt: string;
  } | null;
}

export interface PostDraft {
  id: string;
  content: string;
  city: string;
  imageUrls: string[];
  audience: 'public' | 'followers' | 'group';
  groupId?: string;
  savedAt: string;
}

export interface ModerationCase {
  id: string;
  caseCode: string;
  title: string;
  postId: string;
  commentId?: string;
  postTitle: string;
  postAuthor: string;
  postImageUrl: string;
  reportedComment: string;
  reportedAt: string;
  accusedHandle: string;
  accusedAccountAge: string;
  accusedWarnings: string;
  accusedTrustScore: number;
  spamProbability: number;
  priority: 'urgent' | 'normal';
  reportCount: number;
  reportBreakdown: {
    label: string;
    count: number;
  }[];
  status: 'pending' | 'resolved';
  verdict?: 'delete_warn' | 'mute_24h' | 'ban_permanent' | 'dismiss';
  auditNote: string;
}

export interface GroupReport {
  id: string;
  groupId?: string;
  senderUserId?: string;
  groupName: string;
  summary: string;
  senderHandle: string;
  reportsCount: number;
  status: 'open' | 'muted' | 'dismissed';
}

export interface VerificationRequest {
  id: string;
  userId: string;
  name: string;
  roleLabel: string;
  statsLabel: string;
  status: 'pending' | 'approved' | 'rejected';
}

export interface AuditLogItem {
  id: string;
  actor: string;
  action: string;
  createdAt: string;
  kind: 'info' | 'warning' | 'success';
}

export interface SystemSettings {
  openRegistration: boolean;
  autoSpamFilter: boolean;
  maintenanceMode: boolean;
  lastBackupAt: string;
  cacheSizeMb: number;
  lastCacheClearedAt: string;
}

export interface UserPrivacySettings {
  privateAccount: boolean;
  showOnlineStatus: boolean;
  browserNotifications: boolean;
  directMentionAlerts: boolean;
}

export interface ActiveSession {
  id: string;
  userId: string;
  device: string;
  location: string;
  lastActive: string;
  isCurrent: boolean;
}

export interface ToastItem {
  id: string;
  message: string;
  tone: 'success' | 'error' | 'info';
}

export interface AuthState {
  isAuthenticated: boolean;
  isAdmin: boolean;
  adminSetupRequired: boolean;
  currentUser: UserAccount;
}
