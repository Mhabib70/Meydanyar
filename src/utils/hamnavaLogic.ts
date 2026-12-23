import type {
  AppRoute,
  ContestEntry,
  ContestItem,
  ModerationCase,
  PostItem,
  UserAccount,
  UserRole,
} from '../types/hamnava';

const PERSIAN_DIGITS = ['۰', '۱', '۲', '۳', '۴', '۵', '۶', '۷', '۸', '۹'];

export function toPersianDigits(input: string | number): string {
  return String(input).replace(/\d/g, (d) => PERSIAN_DIGITS[Number(d)] ?? d);
}

export function formatPersianNumber(value: number): string {
  const safe = Number.isFinite(value) ? Math.round(value) : 0;
  return toPersianDigits(safe.toLocaleString('en-US'));
}

export function formatCompactPersian(value: number): string {
  if (value >= 1_000_000) {
    return `${toPersianDigits((value / 1_000_000).toFixed(1).replace(/\.0$/, ''))} میلیون`;
  }
  if (value >= 100_000) {
    return `${toPersianDigits(Math.round(value / 1000))} هزار`;
  }
  return formatPersianNumber(value);
}

export function formatCountdown(totalSeconds: number): string {
  const clamped = Math.max(0, Math.floor(totalSeconds));
  const hours = Math.floor(clamped / 3600);
  const minutes = Math.floor((clamped % 3600) / 60);
  const seconds = clamped % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  return toPersianDigits(`${pad(hours)}:${pad(minutes)}:${pad(seconds)}`);
}

export function generateTrackingCode(cycleNumber: number, seed: number): string {
  const suffix = String(Math.abs(seed) % 9000 + 1000);
  return `HN-${cycleNumber}-${suffix}`;
}

export function extractHashtags(text: string): string[] {
  const matches = text.match(/#[\u0600-\u06FFa-zA-Z0-9_]+/g) ?? [];
  return Array.from(new Set(matches.map((tag) => tag.replace(/^#/, ''))));
}

export function validatePostInput(content: string, maxLength = 500): {
  valid: boolean;
  error?: string;
} {
  const trimmed = content.trim();
  if (!trimmed) {
    return { valid: false, error: 'متن پست نمی‌تواند خالی باشد.' };
  }
  if (trimmed.length > maxLength) {
    return {
      valid: false,
      error: `طول متن نباید بیش از ${toPersianDigits(maxLength)} نویسه باشد.`,
    };
  }
  return { valid: true };
}

export function validateContestSubmission(
  contest: ContestItem,
  selectedOptionId?: string,
  descriptiveAnswer?: string
): { valid: boolean; error?: string } {
  if (contest.status !== 'active') {
    return { valid: false, error: 'مهلت شرکت در این مسابقه به پایان رسیده است.' };
  }
  if (contest.oneEntryPerUser && contest.userSubmitted) {
    return { valid: false, error: 'شما قبلاً در این دوره شرکت کرده‌اید.' };
  }
  if (contest.questionType === 'mcq') {
    if (!selectedOptionId) {
      return { valid: false, error: 'لطفاً یکی از گزینه‌ها را انتخاب کنید.' };
    }
    const exists = contest.options.some((opt) => opt.id === selectedOptionId);
    if (!exists) {
      return { valid: false, error: 'گزینه انتخاب‌شده معتبر نیست.' };
    }
    return { valid: true };
  }
  const trimmed = (descriptiveAnswer ?? '').trim();
  if (trimmed.length < 10) {
    return {
      valid: false,
      error: 'پاسخ تشریحی باید حداقل ۱۰ نویسه باشد.',
    };
  }
  return { valid: true };
}

export function evaluateContestStats(contest: ContestItem): {
  correctPercent: number;
  wrongPercent: number;
} {
  const total = Math.max(1, contest.correctCount + contest.wrongCount);
  const correctPercent = Math.round((contest.correctCount / total) * 100);
  const wrongPercent = Math.max(0, 100 - correctPercent);
  return { correctPercent, wrongPercent };
}

export function applyContestSubmission(
  contest: ContestItem,
  payload: {
    userId: string;
    userName: string;
    userCity: string;
    selectedOptionId?: string;
    descriptiveAnswer?: string;
    nowLabel?: string;
  }
): { contest: ContestItem; trackingCode: string } {
  const validation = validateContestSubmission(
    contest,
    payload.selectedOptionId,
    payload.descriptiveAnswer
  );
  if (!validation.valid) {
    throw new Error(validation.error);
  }

  const isMcq = contest.questionType === 'mcq';
  const isCorrect = isMcq && contest.correctOptionId
    ? payload.selectedOptionId === contest.correctOptionId
    : null;
  const trackingCode = generateTrackingCode(
    contest.cycleNumber,
    contest.participantsCount * 37 + 1405
  );
  const submittedAt = payload.nowLabel ?? 'هم‌اکنون';

  const nextEntry: ContestEntry = {
    id: `entry-${Date.now()}-${contest.entries.length + 1}`,
    userId: payload.userId,
    userName: payload.userName,
    userCity: payload.userCity,
    submittedAt,
    trackingCode,
    selectedOptionId: payload.selectedOptionId,
    descriptiveAnswer: payload.descriptiveAnswer?.trim(),
    isCorrect,
  };

  const nextOptions = contest.options.map((opt) =>
    isMcq && opt.id === payload.selectedOptionId
      ? { ...opt, count: opt.count + 1 }
      : opt
  );

  return {
    trackingCode,
    contest: {
      ...contest,
      participantsCount: contest.participantsCount + 1,
      correctCount: isCorrect === true ? contest.correctCount + 1 : contest.correctCount,
      wrongCount: isCorrect === false ? contest.wrongCount + 1 : contest.wrongCount,
      options: nextOptions,
      entries: [nextEntry, ...contest.entries],
      userSubmitted: {
        trackingCode,
        selectedOptionId: payload.selectedOptionId,
        descriptiveAnswer: payload.descriptiveAnswer?.trim(),
        submittedAt,
      },
    },
  };
}

export function drawContestWinners(
  contest: ContestItem,
  winnerCount: number,
  seedFn: () => number = Math.random
): ContestItem['winners'] {
  const eligible = contest.entries.filter((entry) => entry.isCorrect === true);
  const pool = [...eligible];
  const count = Math.min(Math.max(1, winnerCount), pool.length);
  const selected: ContestItem['winners'] = [];

  for (let i = 0; i < count; i++) {
    const idx = Math.floor(seedFn() * pool.length);
    const [picked] = pool.splice(idx, 1);
    if (!picked) break;
    selected.push({
      id: `win-${contest.cycleNumber}-${i + 1}`,
      name: picked.userName,
      city: picked.userCity,
      prize: contest.prizeAmountLabel,
      trackingCode: picked.trackingCode,
    });
  }

  return selected;
}

export function filterAndSortPosts(
  posts: PostItem[],
  options: {
    sortBy?: 'latest' | 'popular' | 'discussed';
    category?: string;
    query?: string;
  }
): PostItem[] {
  const q = (options.query ?? '').trim().toLowerCase();
  const filtered = posts.filter((post) => {
    if (options.category && options.category !== 'all' && post.category !== options.category) {
      return false;
    }
    if (!q) return true;
    return (
      post.content.toLowerCase().includes(q) ||
      post.authorName.toLowerCase().includes(q) ||
      post.authorHandle.toLowerCase().includes(q) ||
      post.city.toLowerCase().includes(q) ||
      post.hashtags.some((h) => h.toLowerCase().includes(q))
    );
  });

  return [...filtered].sort((a, b) => {
    if (options.sortBy === 'popular') return b.likes - a.likes;
    if (options.sortBy === 'discussed') return b.commentsCount - a.commentsCount;
    return b.timestamp - a.timestamp;
  });
}

export function filterUsers(
  users: UserAccount[],
  query: string,
  filter: 'all' | 'verified' | 'moderators' | 'suspended'
): UserAccount[] {
  const q = query.trim().toLowerCase();
  return users.filter((u) => {
    if (filter === 'verified' && !u.verified) return false;
    if (filter === 'moderators' && u.role !== 'moderator' && u.role !== 'super_admin' && u.role !== 'contest_admin') return false;
    if (filter === 'suspended' && u.status !== 'suspended') return false;
    if (!q) return true;
    return (
      u.name.toLowerCase().includes(q) ||
      u.handle.toLowerCase().includes(q) ||
      u.city.toLowerCase().includes(q)
    );
  });
}

export function getRoleLabel(role: UserRole): string {
  switch (role) {
    case 'super_admin':
      return 'سوپرادمین';
    case 'moderator':
      return 'ناظر محتوا';
    case 'contest_admin':
      return 'مدیر مسابقات';
    default:
      return 'کاربر';
  }
}

export function getVerdictLabel(verdict: NonNullable<ModerationCase['verdict']>): string {
  switch (verdict) {
    case 'delete_warn':
      return 'حذف محتوا و اخطار رسمی';
    case 'mute_24h':
      return 'سکوت ۲۴ ساعته';
    case 'ban_permanent':
      return 'مسدودسازی دائم حساب';
    case 'dismiss':
      return 'رد گزارش (محتوا مجاز است)';
  }
}

export function validateIranianMobile(value: string): boolean {
  const normalized = value
    .replace(/[۰-۹]/g, (d) => String(PERSIAN_DIGITS.indexOf(d)))
    .replace(/\s|-/g, '');
  return /^09\d{9}$/.test(normalized);
}

export function validateLoginIdentifier(value: string): {
  valid: boolean;
  error?: string;
} {
  const trimmed = value.trim();
  if (!trimmed) {
    return { valid: false, error: 'شماره موبایل یا نام کاربری را وارد کنید.' };
  }
  if (trimmed.length < 3) {
    return { valid: false, error: 'شناسه کاربری باید حداقل ۳ نویسه باشد.' };
  }
  return { valid: true };
}

export function safeMediaUrl(url?: string): string | undefined {
  if (!url) return undefined;
  const trimmed = url.trim();
  if (trimmed.startsWith('/')) return trimmed;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return trimmed;
    }
  } catch {
    return undefined;
  }
  return undefined;
}

export function routeToPath(
  route: AppRoute,
  params?: { postId?: string; groupId?: string; caseId?: string; handle?: string }
): string {
  switch (route) {
    case 'timeline':
      return '/';
    case 'contests':
      return '/contests';
    case 'messages':
      return '/messages';
    case 'notifications':
      return '/notifications';
    case 'friends':
      return '/friends';
    case 'bookmarks':
      return '/bookmarks';
    case 'create-post':
      return '/create';
    case 'settings':
      return '/settings';
    case 'auth':
      return '/auth';
    case 'group-detail':
      return params?.groupId ? `/group/${encodeURIComponent(params.groupId)}` : '/friends';
    case 'profile':
      return params?.handle ? `/u/${encodeURIComponent(params.handle.replace(/^@/, ''))}` : '/profile';
    case 'post-detail':
      return params?.postId ? `/post/${encodeURIComponent(params.postId)}` : '/post/post-1';
    case 'admin-dashboard':
      return '/admin';
    case 'admin-users':
      return '/admin/users';
    case 'admin-posts':
      return '/admin/posts';
    case 'admin-groups':
      return '/admin/groups';
    case 'admin-contests':
      return '/admin/contests';
    case 'admin-settings':
      return '/admin/settings';
    case 'admin-case-review':
      return params?.caseId ? `/admin/cases/${encodeURIComponent(params.caseId)}` : '/admin/cases/case-4092';
  }
}

export function pathToRoute(pathname: string): {
  route: AppRoute;
  postId?: string;
  groupId?: string;
  caseId?: string;
  handle?: string;
} {
  const clean = pathname.replace(/\/+$/, '') || '/';
  if (clean === '/') return { route: 'timeline' };
  if (clean === '/explore') return { route: 'timeline' };
  if (clean === '/contests') return { route: 'contests' };
  if (clean === '/messages') return { route: 'messages' };
  if (clean === '/notifications') return { route: 'notifications' };
  if (clean === '/friends') return { route: 'friends' };
  if (clean === '/bookmarks') return { route: 'bookmarks' };
  if (clean === '/create') return { route: 'create-post' };
  if (clean === '/settings') return { route: 'settings' };
  if (clean === '/auth') return { route: 'auth' };
  if (clean === '/profile') return { route: 'profile' };
  if (clean === '/admin') return { route: 'admin-dashboard' };
  if (clean === '/admin/users') return { route: 'admin-users' };
  if (clean === '/admin/posts') return { route: 'admin-posts' };
  if (clean === '/admin/groups') return { route: 'admin-groups' };
  if (clean === '/admin/contests') return { route: 'admin-contests' };
  if (clean === '/admin/settings') return { route: 'admin-settings' };

  const userMatch = clean.match(/^\/u\/([^/]+)$/);
  if (userMatch) return { route: 'profile', handle: `@${decodeURIComponent(userMatch[1])}` };

  const groupMatch = clean.match(/^\/group\/([^/]+)$/);
  if (groupMatch) return { route: 'group-detail', groupId: decodeURIComponent(groupMatch[1]) };

  const postMatch = clean.match(/^\/post\/([^/]+)$/);
  if (postMatch) return { route: 'post-detail', postId: decodeURIComponent(postMatch[1]) };

  const caseMatch = clean.match(/^\/admin\/cases\/([^/]+)$/);
  if (caseMatch) return { route: 'admin-case-review', caseId: decodeURIComponent(caseMatch[1]) };

  return { route: 'timeline' };
}
