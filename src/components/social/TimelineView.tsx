import React, { useMemo, useState } from 'react';
import {
  ChevronDown,
  Image as ImageIcon,
  Search,
  Send,
  Trophy,
  X,
} from 'lucide-react';
import { ASSETS } from '../../data/seedData';
import type { HamnavaStore } from '../../store/useHamnavaStore';
import {
  filterAndSortPosts,
  formatCountdown,
  formatPersianNumber,
} from '../../utils/hamnavaLogic';
import {
  CalmBadge,
  CalmButton,
  FramedAvatar,
  MediaImage,
} from '../ui/CalmKit';
import { PostCard } from './PostCard';

export const TimelineView: React.FC<{ store: HamnavaStore }> = ({ store }) => {
  const { state, navigate, createPost, toggleFollowUser, globalSearch, setGlobalSearch } = store;
  const [composerText, setComposerText] = useState('');
  const [sortBy, setSortBy] = useState<'latest' | 'popular' | 'discussed'>('latest');
  const [feedFilter, setFeedFilter] = useState<'all' | 'following' | 'groups'>('all');

  // Show contest banner ONLY when a contest is actively running right now
  const activeContest =
    state.contests.find((c) => c.status === 'active' && c.remainingSeconds > 0) ?? null;

  const trimmedQuery = globalSearch.trim();

  const audienceFilteredPosts = useMemo(
    () => state.posts.filter((post) => {
      if (feedFilter === 'following') {
        return state.users.find((user) => user.id === post.authorId)?.isFollowing === true;
      }
      if (feedFilter === 'groups') {
        return post.audience === 'group' && state.groups.find((group) => group.id === post.groupId)?.isMember === true;
      }
      return true;
    }),
    [state.posts, state.users, state.groups, feedFilter]
  );

  const feedPosts = useMemo(
    () =>
      filterAndSortPosts(audienceFilteredPosts, {
        sortBy,
        category: 'all',
        query: trimmedQuery,
      }),
    [audienceFilteredPosts, sortBy, trimmedQuery]
  );

  const normalizedQuery = trimmedQuery.toLowerCase();
  const matchingUsers = normalizedQuery
    ? state.users.filter((user) =>
        [user.name, user.handle, user.city].some((value) => value.toLowerCase().includes(normalizedQuery))
      ).slice(0, 3)
    : [];
  const matchingGroups = normalizedQuery
    ? state.groups.filter((group) =>
        [group.name, group.description, group.city].some((value) => value.toLowerCase().includes(normalizedQuery))
      ).slice(0, 3)
    : [];
  const matchingContests = normalizedQuery
    ? state.contests.filter((contest) =>
        [contest.title, contest.questionText].some((value) => value.toLowerCase().includes(normalizedQuery))
      ).slice(0, 3)
    : [];

  const suggestedUsers = state.users.filter((u) => u.id !== state.currentUser.id).slice(0, 4);
  const recentActivities = state.notifications.slice(0, 4);

  const handleQuickPost = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await createPost({
      content: composerText,
      city: 'رشت، میدان شهرداری',
    });
    if (res.ok) setComposerText('');
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
      {/* Right Column (3 cols): Profile Card + Shortcuts */}
      <aside className="hidden lg:flex lg:col-span-3 flex-col gap-4 sticky top-20">
        {/* Mini Profile Card */}
        <section className="calm-card overflow-hidden">
          <div className="h-24 relative bg-[#006B47]">
            <MediaImage
              src={ASSETS.azadiTower}
              alt="برج آزادی تهران"
              className="w-full h-full object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-black/40 to-transparent" />
          </div>
          <div className="px-4 pb-4 text-center">
            <div className="-mt-8 mb-2 flex justify-center">
              <FramedAvatar
                src={state.currentUser.avatarUrl}
                initials={state.currentUser.avatarInitials}
                tint={state.currentUser.avatarTint}
                alt={state.currentUser.name}
                isOnline={true}
                size="lg"
              />
            </div>
            <h2 className="text-[15px] font-extrabold text-[#111815]">
              {state.currentUser.name}
            </h2>
            <p dir="ltr" className="text-[12px] text-[#64736C] mt-0.5 inline-block">
              {state.currentUser.handle}
            </p>

            <div className="grid grid-cols-3 gap-2 my-4 pt-3 border-t border-[#EDF2EE]">
              <div>
                <div className="text-[14px] font-extrabold tabular-nums text-[#111815]">
                  {formatPersianNumber(state.currentUser.postsCount)}
                </div>
                <div className="text-[11px] text-[#64736C]">پست</div>
              </div>
              <div>
                <div className="text-[14px] font-extrabold tabular-nums text-[#111815]">
                  {formatPersianNumber(state.currentUser.followersCount)}
                </div>
                <div className="text-[11px] text-[#64736C]">دنبال‌کننده</div>
              </div>
              <div>
                <div className="text-[14px] font-extrabold tabular-nums text-[#111815]">
                  {formatPersianNumber(state.currentUser.followingCount)}
                </div>
                <div className="text-[11px] text-[#64736C]">دنبال‌شده</div>
              </div>
            </div>

            <CalmButton
              variant="primary"
              size="md"
              className="w-full"
              onClick={() => navigate('profile')}
            >
              پروفایل من
            </CalmButton>
          </div>
        </section>

      </aside>

      {/* Center Column (6 cols): Optional Live Contest + Posts Directly */}
      <div className="lg:col-span-6 flex flex-col gap-3.5 min-w-0">

        {/* Live Contest Spotlight Banner */}
        {activeContest && (
          <button
            type="button"
            onClick={() => navigate('contests')}
            className="calm-card p-3.5 sm:p-4 text-right flex items-center justify-between gap-3 bg-gradient-to-l from-[#EBF6F0] via-white to-white dark:from-[#0A1F16] dark:via-[#0A0A0A] dark:to-[#0A0A0A] border-[#A8D5BE] dark:border-[#1A5C40] hover:border-[#006B47] transition-colors cursor-pointer"
          >
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-11 h-11 rounded-xl bg-[#006B47] text-white flex items-center justify-center shrink-0">
                <Trophy className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-[13.5px] font-extrabold text-[#111815]">
                    مسابقه زنده دوره {formatPersianNumber(activeContest.cycleNumber)}
                  </span>
                  <CalmBadge tone="emerald">
                    {formatCountdown(activeContest.remainingSeconds)}
                  </CalmBadge>
                </div>
                <p className="text-[12px] text-[#43504A] truncate mt-0.5">
                  {formatPersianNumber(activeContest.participantsCount)} شرکت‌کننده تا این لحظه • جایزه {activeContest.prizeAmountLabel}
                </p>
              </div>
            </div>
            <span className="text-[12px] font-bold text-[#006B47] whitespace-nowrap shrink-0">
              شرکت در مسابقه ←
            </span>
          </button>
        )}

        {/* Compact Single-Row Quick Post Composer */}
        <form onSubmit={handleQuickPost} className="calm-card p-3 flex items-center gap-2">
          <FramedAvatar
            src={state.currentUser.avatarUrl}
            initials={state.currentUser.avatarInitials}
            tint={state.currentUser.avatarTint}
            alt={state.currentUser.name}
            isOnline={state.isAuthenticated}
            size="sm"
          />
          <input
            type="text"
            value={composerText}
            onChange={(e) => setComposerText(e.target.value)}
            placeholder="پست جدید بنویسید..."
            aria-label="متن پست جدید"
            className="calm-input flex-1 h-10 px-3 text-[13px] min-w-0"
          />
          <button
            type="button"
            onClick={() => navigate('create-post')}
            aria-label="افزودن تصویر"
            title="پست تصویری"
            className="calm-control w-10 h-10 flex items-center justify-center bg-white text-[#006B47] shrink-0 cursor-pointer"
          >
            <ImageIcon className="w-4 h-4" />
          </button>
          <CalmButton type="submit" variant="primary" size="sm" className="h-10 px-3 shrink-0" aria-label="ارسال پست">
            <Send className="w-4 h-4" />
            <span className="hidden sm:inline">ارسال</span>
          </CalmButton>
        </form>

        {/* Feed Sort Row */}
        <div className="flex items-center justify-between gap-2 px-0.5">
          <label className="relative inline-flex items-center">
            <span className="sr-only">مرتب‌سازی فید</span>
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
              className="calm-control appearance-none bg-white pl-8 pr-3 h-8 text-[12px] font-bold text-[#111815] cursor-pointer"
            >
              <option value="latest">جدیدترین</option>
              <option value="popular">محبوب‌ترین</option>
              <option value="discussed">پربحث‌ترین</option>
            </select>
            <ChevronDown className="w-3.5 h-3.5 text-[#43504A] absolute left-2.5 pointer-events-none" />
          </label>

          <label className="relative inline-flex items-center">
            <span className="sr-only">فیلتر مخاطبان فید</span>
            <select
              value={feedFilter}
              onChange={(event) => setFeedFilter(event.target.value as typeof feedFilter)}
              className="calm-control appearance-none bg-white pl-8 pr-3 h-8 text-[12px] font-bold text-[#111815] cursor-pointer"
            >
              <option value="all">همه پست‌ها</option>
              <option value="following">دنبال‌شده‌ها</option>
              <option value="groups">گروه‌های من</option>
            </select>
            <ChevronDown className="w-3.5 h-3.5 text-[#43504A] absolute left-2.5 pointer-events-none" />
          </label>

          <span className="text-[12px] text-[#64736C] tabular-nums">
            {formatPersianNumber(feedPosts.length)} پست
          </span>
        </div>

        {/* Active Search Filter Indicator */}
        {trimmedQuery && (
          <div className="calm-card px-3.5 py-2.5 flex items-center justify-between gap-2 border-[#A8D5BE] dark:border-[#1A5C40] bg-[#F2FAF5] dark:bg-[#0A1A13]">
            <div className="flex items-center gap-2 min-w-0 text-[12.5px] font-semibold text-[#005437] dark:text-[#6EE7B7]">
              <Search className="w-4 h-4 shrink-0" />
              <span className="truncate">
                نتایج جستجو برای «{trimmedQuery}» ({formatPersianNumber(feedPosts.length)} پست)
              </span>
            </div>
            <button
              type="button"
              onClick={() => setGlobalSearch('')}
              className="calm-control h-7 px-2.5 text-[11px] font-bold bg-white dark:bg-[#111513] text-[#43504A] dark:text-[#D1DBD5] inline-flex items-center gap-1 shrink-0 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
              <span>پاک کردن</span>
            </button>
          </div>
        )}

        {trimmedQuery && matchingUsers.length + matchingGroups.length + matchingContests.length > 0 && (
          <section className="calm-card p-3.5 space-y-3" aria-label="نتایج جستجوی سراسری">
            <div className="text-[12.5px] font-bold text-[#111815]">نتایج در کاربران، گروه‌ها و مسابقات</div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              {matchingUsers.map((user) => (
                <button
                  key={`user-${user.id}`}
                  type="button"
                  onClick={() => navigate('profile', { handle: user.handle })}
                  className="flex items-center gap-2 p-2 rounded-lg border border-[#DEE5E0] bg-white text-right cursor-pointer"
                >
                  <FramedAvatar src={user.avatarUrl} initials={user.avatarInitials} tint={user.avatarTint} alt={user.name} size="sm" />
                  <span className="min-w-0">
                    <span className="block text-[12px] font-bold truncate">{user.name}</span>
                    <span dir="ltr" className="block text-[10.5px] text-[#64736C] truncate">{user.handle}</span>
                  </span>
                </button>
              ))}
              {matchingGroups.map((group) => (
                <button
                  key={`group-${group.id}`}
                  type="button"
                  onClick={() => navigate('group-detail', { groupId: group.id })}
                  className="p-2 rounded-lg border border-[#DEE5E0] bg-white text-right cursor-pointer"
                >
                  <span className="block text-[12px] font-bold truncate">{group.name}</span>
                  <span className="block text-[10.5px] text-[#64736C] truncate">{group.city} • گروه</span>
                </button>
              ))}
              {matchingContests.map((contest) => (
                <button
                  key={`contest-${contest.id}`}
                  type="button"
                  onClick={() => navigate('contests')}
                  className="p-2 rounded-lg border border-[#DEE5E0] bg-white text-right cursor-pointer"
                >
                  <span className="block text-[12px] font-bold truncate">{contest.title}</span>
                  <span className="block text-[10.5px] text-[#64736C]">مسابقه • دوره {formatPersianNumber(contest.cycleNumber)}</span>
                </button>
              ))}
            </div>
          </section>
        )}

        {/* Feed List */}
        <div className="flex flex-col gap-4">
          {feedPosts.length > 0 ? (
            feedPosts.map((post) => <PostCard key={post.id} post={post} store={store} />)
          ) : (
            <div className="calm-card p-8 text-center space-y-2.5">
              <p className="text-sm font-semibold text-[#43504A]">
                {trimmedQuery
                  ? `پستی مطابق با «${trimmedQuery}» پیدا نشد.`
                  : 'هنوز پستی ثبت نشده است.'}
              </p>
              {trimmedQuery && (
                <CalmButton variant="secondary" size="sm" onClick={() => setGlobalSearch('')}>
                  نمایش همه پست‌ها
                </CalmButton>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Left Column (3 cols): Activities + Suggestions */}
      <aside className="hidden lg:flex lg:col-span-3 flex-col gap-4 sticky top-20">
        {/* Recent Activities */}
        <section className="calm-card p-4">
          <div className="flex items-center justify-between mb-3.5">
            <h3 className="text-[13.5px] font-bold text-[#111815]">فعالیت‌ها</h3>
            <button
              type="button"
              onClick={() => navigate('notifications')}
              className="calm-control px-2.5 py-1 text-[11px] font-semibold bg-white text-[#43504A] cursor-pointer"
            >
              مشاهده همه
            </button>
          </div>
          <div className="space-y-3">
            {recentActivities.length === 0 ? (
              <p className="text-[12px] text-[#64736C] leading-relaxed">
                {state.isAuthenticated
                  ? 'فعلاً فعالیت جدیدی ثبت نشده است.'
                  : 'برای مشاهده اعلان‌ها و فعالیت‌های اخیر، وارد حساب کاربری شوید.'}
              </p>
            ) : (
              recentActivities.map((act) => (
                <div key={act.id} className="flex items-center gap-2.5">
                  <FramedAvatar
                    src={act.actorAvatarUrl}
                    initials={act.actorInitials}
                    tint={act.actorTint}
                    alt={act.actorName}
                    isOnline={act.actorOnline}
                    size="sm"
                  />
                  <div className="flex-1 min-w-0">
                    <p className="text-[12px] leading-snug text-[#43504A] line-clamp-2">
                      <strong className="text-[#111815] font-bold">{act.actorName}</strong>{' '}
                      {act.text}
                    </p>
                    <span className="text-[10.5px] text-[#64736C]">{act.createdAt}</span>
                  </div>
                  {act.previewImageUrl && (
                    <MediaImage
                      src={act.previewImageUrl}
                      alt=""
                      className="w-10 h-10 rounded-lg object-cover shrink-0 border border-[#DEE5E0]"
                    />
                  )}
                </div>
              ))
            )}
          </div>
        </section>

        {/* Suggestions */}
        <section className="calm-card p-4">
          <div className="flex items-center justify-between mb-3.5">
            <h3 className="text-[13.5px] font-bold text-[#111815]">پیشنهاد برای شما</h3>
            <button
              type="button"
              onClick={() => navigate('friends')}
              className="calm-control px-2.5 py-1 text-[11px] font-semibold bg-white text-[#43504A] cursor-pointer"
            >
              مشاهده همه
            </button>
          </div>
          <div className="space-y-3">
            {suggestedUsers.map((user) => (
              <div key={user.id} className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => navigate('profile', { handle: user.handle })}
                  className="flex items-center gap-2.5 min-w-0 text-right hover:opacity-90 cursor-pointer"
                >
                  <FramedAvatar
                    src={user.avatarUrl}
                    initials={user.avatarInitials}
                    tint={user.avatarTint}
                    alt={user.name}
                    isOnline={user.isOnline}
                    size="sm"
                  />
                  <div className="min-w-0">
                    <div className="text-[12.5px] font-bold text-[#111815] truncate">
                      {user.name}
                    </div>
                    <div className="text-[11px] text-[#64736C] truncate">
                      {user.title || user.city}
                    </div>
                  </div>
                </button>
                <CalmButton
                  size="sm"
                  variant={user.isFollowing ? 'secondary' : 'primary'}
                  onClick={() => toggleFollowUser(user.id)}
                  className={`px-2.5 text-[11px] min-h-[30px] whitespace-nowrap ${
                    user.isFollowing
                      ? 'hover:bg-[#F9ECEE] hover:text-[#8C2D3D] hover:border-[#EBCED3]'
                      : ''
                  }`}
                >
                  {user.isFollowing ? 'دنبال نکردن' : 'دنبال کردن'}
                </CalmButton>
              </div>
            ))}
          </div>
        </section>

        {/* Hot Tags */}
        <section className="calm-card p-4">
          <h3 className="text-[13.5px] font-bold text-[#111815] mb-3">هشتگ‌های داغ امشب</h3>
          <div className="flex flex-wrap gap-1.5">
            {['میدان_شهرداری_رشت', 'پرچم_ایران', 'میرزا_کوچک_خان', 'همبستگی_ملی'].map((tag) => (
              <button
                key={tag}
                type="button"
                onClick={() => {
                  setGlobalSearch(tag);
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                className="calm-control px-2.5 py-1 text-[11.5px] font-semibold bg-[#F7FAF8] hover:bg-[#E1F2E9] text-[#005437] cursor-pointer"
              >
                #{tag}
              </button>
            ))}
          </div>
        </section>
      </aside>
    </div>
  );
};
