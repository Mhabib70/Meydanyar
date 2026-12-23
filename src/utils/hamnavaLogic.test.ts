import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyContestSubmission,
  drawContestWinners,
  evaluateContestStats,
  extractHashtags,
  filterAndSortPosts,
  filterUsers,
  formatCountdown,
  formatPersianNumber,
  pathToRoute,
  routeToPath,
  safeMediaUrl,
  toPersianDigits,
  validateContestSubmission,
  validateIranianMobile,
  validatePostInput,
} from './hamnavaLogic';
import type { ContestItem, PostItem, UserAccount } from '../types/hamnava';

const baseContest: ContestItem = {
  id: 'c-24',
  cycleNumber: 24,
  title: 'دوره ۲۴',
  description: 'تست',
  questionType: 'mcq',
  questionText: 'سوال تستی؟',
  imageUrl: '/test.jpg',
  options: [
    { id: 'o1', text: 'گزینه ۱', shortLabel: '۱', count: 10 },
    { id: 'o2', text: 'گزینه ۲', shortLabel: '۲', count: 20 },
  ],
  correctOptionId: 'o2',
  hideAnswerWhileActive: true,
  autoPublishWinners: true,
  oneEntryPerUser: true,
  status: 'active',
  remainingSeconds: 3665,
  scheduleLabel: 'پنج‌شنبه ۲۱:۰۰',
  prizeCount: 2,
  prizeAmountLabel: '۲,۰۰۰,۰۰۰ تومان',
  totalBudgetLabel: '۴ م',
  participantsCount: 30,
  correctCount: 20,
  wrongCount: 10,
  winners: [],
  entries: [
    { id: 'e1', userId: 'u1', userName: 'فاطمه', userCity: 'رشت', submittedAt: 'الان', trackingCode: 'HN-24-1001', isCorrect: true },
    { id: 'e2', userId: 'u2', userName: 'علی', userCity: 'تهران', submittedAt: 'الان', trackingCode: 'HN-24-1002', isCorrect: false },
    { id: 'e3', userId: 'u3', userName: 'زهرا', userCity: 'اصفهان', submittedAt: 'الان', trackingCode: 'HN-24-1003', isCorrect: true },
  ],
  userSubmitted: null,
};

test('toPersianDigits and formatPersianNumber convert digits cleanly', () => {
  assert.equal(toPersianDigits('2026'), '۲۰۲۶');
  assert.equal(formatPersianNumber(1482), '۱,۴۸۲');
});

test('formatCountdown formats HH:MM:SS in Persian digits', () => {
  assert.equal(formatCountdown(3665), '۰۱:۰۱:۰۵');
  assert.equal(formatCountdown(-5), '۰۰:۰۰:۰۰');
});

test('extractHashtags parses Persian and Latin tags uniquely', () => {
  const tags = extractHashtags('تجمع #میدان_شهرداری_رشت و #پرچم_ایران #پرچم_ایران');
  assert.deepEqual(tags, ['میدان_شهرداری_رشت', 'پرچم_ایران']);
});

test('validatePostInput rejects empty and oversized posts', () => {
  assert.equal(validatePostInput('   ').valid, false);
  assert.equal(validatePostInput('متن معتبر همبستگی').valid, true);
  assert.equal(validatePostInput('الف'.repeat(501)).valid, false);
});

test('applyContestSubmission increments correct counts and locks duplicate entry', () => {
  const result = applyContestSubmission(baseContest, {
    userId: 'me',
    userName: 'امیرحسین',
    userCity: 'رشت',
    selectedOptionId: 'o2',
  });
  assert.equal(result.contest.participantsCount, 31);
  assert.equal(result.contest.correctCount, 21);
  assert.equal(result.contest.wrongCount, 10);
  assert.equal(result.trackingCode.startsWith('HN-24-'), true);

  const dup = validateContestSubmission(result.contest, 'o1');
  assert.equal(dup.valid, false);
});

test('evaluateContestStats returns percentages summing to 100', () => {
  const stats = evaluateContestStats({ ...baseContest, correctCount: 964, wrongCount: 518 });
  assert.equal(stats.correctPercent, 65);
  assert.equal(stats.wrongPercent, 35);
});

test('drawContestWinners picks only from correct entries', () => {
  const winners = drawContestWinners(baseContest, 2, () => 0);
  assert.equal(winners.length, 2);
  assert.equal(winners.every((w) => w.name !== 'علی'), true);
});

test('filterAndSortPosts filters by query and sorts by popularity', () => {
  const posts: PostItem[] = [
    {
      id: 'p1', authorId: 'u1', authorName: 'محمد', authorHandle: '@mj', authorInitials: 'م', authorTint: '#006B47',
      authorOnline: true, authorVerified: true, city: 'رشت', createdAt: 'الان', timestamp: 100,
      content: 'میدان شهرداری رشت', hashtags: ['رشت'], audience: 'public',
      likes: 100, commentsCount: 10, bookmarks: 5, reposts: 2, views: 500, category: 'rasht-square',
    },
    {
      id: 'p2', authorId: 'u2', authorName: 'فاطمه', authorHandle: '@fz', authorInitials: 'ف', authorTint: '#006B47',
      authorOnline: true, authorVerified: false, city: 'تهران', createdAt: 'الان', timestamp: 200,
      content: 'میدان آزادی تهران', hashtags: ['آزادی'], audience: 'public',
      likes: 500, commentsCount: 20, bookmarks: 9, reposts: 4, views: 900, category: 'iran-flag',
    },
  ];
  const sorted = filterAndSortPosts(posts, { sortBy: 'popular' });
  assert.equal(sorted[0].id, 'p2');
  const queried = filterAndSortPosts(posts, { query: 'رشت' });
  assert.equal(queried.length, 1);
  assert.equal(queried[0].id, 'p1');
});

test('filterUsers filters by status and search text', () => {
  const users: UserAccount[] = [
    {
      id: 'u1', name: 'زهرا مرادی', handle: '@zahra', bio: '', city: 'اصفهان', joinedAt: '',
      avatarInitials: 'زم', avatarTint: '#006B47', isOnline: true, verified: true, role: 'user', status: 'verified',
      followersCount: 10, followingCount: 5, postsCount: 2, contestsWon: 0, contestsEntered: 1, warningsCount: 0, trustScore: 90,
    },
    {
      id: 'u2', name: 'علیرضا رضوی', handle: '@alireza', bio: '', city: 'مشهد', joinedAt: '',
      avatarInitials: 'عر', avatarTint: '#8C2D3D', isOnline: false, verified: false, role: 'user', status: 'suspended',
      followersCount: 10, followingCount: 5, postsCount: 2, contestsWon: 0, contestsEntered: 1, warningsCount: 2, trustScore: 40,
    },
  ];
  assert.equal(filterUsers(users, '', 'suspended').length, 1);
  assert.equal(filterUsers(users, 'اصفهان', 'all')[0].id, 'u1');
});

test('validateIranianMobile supports Persian and Latin digits', () => {
  assert.equal(validateIranianMobile('۰۹۱۲۳۴۵۶۷۸۹'), true);
  assert.equal(validateIranianMobile('09123456789'), true);
  assert.equal(validateIranianMobile('12345'), false);
});

test('routeToPath and pathToRoute handle routes, profiles, posts, and cases', () => {
  assert.equal(routeToPath('bookmarks'), '/bookmarks');
  assert.equal(pathToRoute('/bookmarks').route, 'bookmarks');

  assert.equal(routeToPath('profile', { handle: '@fatemeh_m' }), '/u/fatemeh_m');
  assert.deepEqual(pathToRoute('/u/fatemeh_m'), { route: 'profile', handle: '@fatemeh_m' });

  assert.equal(routeToPath('post-detail', { postId: 'p-123' }), '/post/p-123');
  assert.deepEqual(pathToRoute('/post/p-123'), { route: 'post-detail', postId: 'p-123' });

  assert.equal(routeToPath('admin-case-review', { caseId: 'case-4092' }), '/admin/cases/case-4092');
  assert.deepEqual(pathToRoute('/admin/cases/case-4092'), { route: 'admin-case-review', caseId: 'case-4092' });

  assert.equal(pathToRoute('/unknown-route').route, 'timeline');
});

test('safeMediaUrl permits local/https URLs and blocks javascript/data HTML URLs', () => {
  assert.equal(safeMediaUrl('/uploads/abc.png'), '/uploads/abc.png');
  assert.equal(safeMediaUrl('https://example.com/photo.jpg'), 'https://example.com/photo.jpg');
  assert.equal(safeMediaUrl('javascript:alert(1)'), undefined);
  assert.equal(safeMediaUrl('data:text/html,<script>alert(1)</script>'), undefined);
});

test('routeToPath and pathToRoute handle group-detail routes', () => {
  assert.equal(routeToPath('group-detail', { groupId: 'grp-rasht' }), '/group/grp-rasht');
  assert.deepEqual(pathToRoute('/group/grp-rasht'), { route: 'group-detail', groupId: 'grp-rasht' });
});
