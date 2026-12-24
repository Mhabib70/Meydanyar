import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  Ban,
  Bookmark,
  Grid3X3,
  Heart,
  Image as ImageIcon,
  Layers,
  Link2,
  List,
  MapPin,
  MessageCircle,
  MessageSquare,
  Pin,
  PlusSquare,
  Settings,
  Share2,
  ThumbsUp,
  UserMinus,
  UserPlus,
} from 'lucide-react';
import type { HamnavaStore } from '../../store/useHamnavaStore';
import type { PostItem } from '../../types/hamnava';
import { formatCompactPersian, formatPersianNumber, routeToPath } from '../../utils/hamnavaLogic';
import { CalmButton, FramedAvatar, MediaImage, VerifiedBadge } from '../ui/CalmKit';
import { PostCard } from './PostCard';

type ProfileTab = 'posts' | 'media' | 'saved' | 'likes';

export const ProfileView: React.FC<{ store: HamnavaStore }> = ({ store }) => {
  const {
    state,
    selectedProfileHandle,
    navigate,
    pushToast,
    toggleFollowUser,
    toggleBlockUser,
    startConversation,
  } = store;

  const user =
    (selectedProfileHandle
      ? state.users.find(
          (u) => u.handle.toLowerCase() === selectedProfileHandle.toLowerCase()
        )
      : null) ?? state.currentUser;
  const isMe = user.id === state.currentUser.id;

  const [activeTab, setActiveTab] = useState<ProfileTab>('posts');
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');

  const userPosts = useMemo(
    () =>
      state.posts
        .filter((p) => p.authorId === user.id || (isMe && p.pinnedInProfile))
        .sort((a, b) => {
          if (a.pinnedInProfile && !b.pinnedInProfile) return -1;
          if (!a.pinnedInProfile && b.pinnedInProfile) return 1;
          return b.timestamp - a.timestamp;
        }),
    [state.posts, user.id, isMe]
  );

  const mediaPosts = useMemo(
    () =>
      userPosts.filter(
        (p) => Boolean(p.imageUrl) || Boolean(p.imageUrls && p.imageUrls.length > 0)
      ),
    [userPosts]
  );

  const savedPosts = useMemo(
    () => state.posts.filter((p) => p.bookmarkedByMe),
    [state.posts]
  );

  const likedPosts = useMemo(
    () => state.posts.filter((p) => p.likedByMe || p.heartedByMe),
    [state.posts]
  );

  const displayedPosts: PostItem[] = !isMe
    ? activeTab === 'media'
      ? mediaPosts
      : userPosts
    : activeTab === 'posts'
    ? userPosts
    : activeTab === 'media'
    ? mediaPosts
    : activeTab === 'saved'
    ? savedPosts
    : likedPosts;

  const copyProfileLink = () => {
    const url = `${window.location.origin}${routeToPath('profile', { handle: user.handle })}`;
    navigator.clipboard?.writeText(url).catch(() => {});
    pushToast('لینک مستقیم پروفایل کپی شد.', 'info');
  };

  const tabs: { id: ProfileTab; label: string; icon: React.ReactNode }[] = isMe
    ? [
        { id: 'posts', label: 'پست‌ها', icon: <Grid3X3 className="w-4 h-4" /> },
        { id: 'media', label: 'رسانه‌ها', icon: <ImageIcon className="w-4 h-4" /> },
        { id: 'saved', label: 'ذخیره‌شده', icon: <Bookmark className="w-4 h-4" /> },
        { id: 'likes', label: 'پسندیده', icon: <Heart className="w-4 h-4" /> },
      ]
    : [
        { id: 'posts', label: 'پست‌ها', icon: <Grid3X3 className="w-4 h-4" /> },
        { id: 'media', label: 'رسانه‌ها', icon: <ImageIcon className="w-4 h-4" /> },
      ];

  const resolvedTab: ProfileTab = !isMe && (activeTab === 'saved' || activeTab === 'likes') ? 'posts' : activeTab;

  return (
    <div className="max-w-[935px] mx-auto flex flex-col">
      {/* Top Instagram-Style Compact Bar */}
      <div className="flex items-center justify-between gap-3 pb-3 sm:pb-4">
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={() => navigate('timeline')}
            aria-label="بازگشت به خانه"
            className="calm-control w-9 h-9 flex items-center justify-center bg-white dark:bg-[#0E1110] text-[#111815] dark:text-[#F1F5F3] shrink-0 cursor-pointer"
          >
            <ArrowRight className="w-4 h-4" />
          </button>
          <div className="flex items-center gap-1.5 min-w-0">
            <span
              dir="ltr"
              className="text-[16px] sm:text-[18px] font-extrabold text-[#111815] dark:text-[#F3F6F4] truncate"
            >
              {user.handle}
            </span>
            {user.verified && <VerifiedBadge className="w-4 h-4 shrink-0" />}
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {isMe && (
            <button
              type="button"
              onClick={() => navigate('create-post')}
              aria-label="ایجاد پست جدید"
              title="پست جدید"
              className="calm-control w-9 h-9 flex items-center justify-center bg-[#006B47] border-[#005638] text-white hover:bg-[#005638] cursor-pointer"
            >
              <PlusSquare className="w-4 h-4" />
            </button>
          )}
          <button
            type="button"
            onClick={copyProfileLink}
            aria-label="اشتراک‌گذاری پروفایل"
            title="اشتراک‌گذاری"
            className="calm-control w-9 h-9 flex items-center justify-center bg-white dark:bg-[#0E1110] text-[#43504A] dark:text-[#C8D3CD] cursor-pointer"
          >
            <Share2 className="w-4 h-4" />
          </button>
          {isMe && (
            <button
              type="button"
              onClick={() => navigate('settings')}
              aria-label="تنظیمات"
              title="تنظیمات"
              className="calm-control w-9 h-9 flex items-center justify-center bg-white dark:bg-[#0E1110] text-[#43504A] dark:text-[#C8D3CD] cursor-pointer"
            >
              <Settings className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* Main Profile Header Card (Instagram Layout) */}
      <section className="calm-card p-4 sm:p-6 md:p-8">
        <div className="flex flex-col md:flex-row md:items-center gap-5 md:gap-10">
          {/* Avatar + Mobile Stats Row */}
          <div className="flex items-center gap-5 sm:gap-7 md:gap-0">
            <div className="shrink-0">
              <FramedAvatar
                src={user.avatarUrl}
                initials={user.avatarInitials}
                tint={user.avatarTint}
                alt={user.name}
                isOnline={user.isOnline}
                size="xl"
              />
            </div>

            {/* Mobile horizontal stats next to avatar */}
            <div className="flex-1 grid grid-cols-3 gap-2 text-center md:hidden">
              <button
                type="button"
                onClick={() => setActiveTab('posts')}
                className="flex flex-col items-center cursor-pointer"
              >
                <span className="text-[17px] font-extrabold text-[#111815] dark:text-[#F3F6F4] tabular-nums leading-tight">
                  {formatCompactPersian(user.postsCount)}
                </span>
                <span className="text-[11.5px] text-[#64736C] dark:text-[#9AA8A1] mt-0.5">
                  پست
                </span>
              </button>
              <div className="flex flex-col items-center">
                <span className="text-[17px] font-extrabold text-[#111815] dark:text-[#F3F6F4] tabular-nums leading-tight">
                  {formatCompactPersian(user.followersCount)}
                </span>
                <span className="text-[11.5px] text-[#64736C] dark:text-[#9AA8A1] mt-0.5">
                  دنبال‌کننده
                </span>
              </div>
              <div className="flex flex-col items-center">
                <span className="text-[17px] font-extrabold text-[#111815] dark:text-[#F3F6F4] tabular-nums leading-tight">
                  {formatCompactPersian(user.followingCount)}
                </span>
                <span className="text-[11.5px] text-[#64736C] dark:text-[#9AA8A1] mt-0.5">
                  دنبال‌شده
                </span>
              </div>
            </div>
          </div>

          {/* Desktop Right Column: Name, Actions, Stats, Bio */}
          <div className="flex-1 min-w-0 space-y-3.5">
            {/* Name + Desktop Action Buttons */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <h1 className="text-[19px] sm:text-[21px] font-extrabold text-[#111815] dark:text-[#F3F6F4] leading-snug">
                    {user.name}
                  </h1>
                  {user.verified && <VerifiedBadge className="w-4 h-4" />}
                </div>
                {(user.title || user.city) && (
                  <p className="text-[12.5px] text-[#64736C] dark:text-[#9AA8A1] mt-0.5 flex items-center gap-1.5 flex-wrap">
                    {user.title && <span>{user.title}</span>}
                    {user.title && user.city && <span aria-hidden="true">•</span>}
                    {user.city && (
                      <span className="inline-flex items-center gap-1">
                        <MapPin className="w-3.5 h-3.5" />
                        {user.city}
                      </span>
                    )}
                  </p>
                )}
              </div>

              {/* Desktop inline actions */}
              <div className="hidden md:flex items-center gap-2 shrink-0">
                {isMe ? (
                  <>
                    <CalmButton
                      variant="primary"
                      size="sm"
                      onClick={() => navigate('create-post')}
                      className="px-3.5 h-9 whitespace-nowrap"
                    >
                      <PlusSquare className="w-4 h-4" />
                      <span>پست جدید</span>
                    </CalmButton>
                    <CalmButton
                      variant="secondary"
                      size="sm"
                      onClick={() => navigate('settings')}
                      className="px-3.5 h-9 whitespace-nowrap"
                    >
                      ویرایش پروفایل
                    </CalmButton>
                  </>
                ) : (
                  <>
                    <CalmButton
                      variant={user.isFollowing ? 'secondary' : 'primary'}
                      size="sm"
                      onClick={() => toggleFollowUser(user.id)}
                      className={`px-4 h-9 whitespace-nowrap ${
                        user.isFollowing
                          ? 'hover:bg-[#F9ECEE] hover:text-[#8C2D3D] hover:border-[#EBCED3]'
                          : ''
                      }`}
                    >
                      {user.isFollowing ? (
                        <>
                          <UserMinus className="w-4 h-4" />
                          <span>دنبال نکردن</span>
                        </>
                      ) : (
                        <>
                          <UserPlus className="w-4 h-4" />
                          <span>دنبال کردن</span>
                        </>
                      )}
                    </CalmButton>
                    <CalmButton
                      variant="secondary"
                      size="sm"
                      onClick={() =>
                        startConversation({ name: user.name, handle: user.handle })
                      }
                      className="px-3.5 h-9 whitespace-nowrap"
                    >
                      <MessageSquare className="w-4 h-4" />
                      <span>پیام</span>
                    </CalmButton>
                    <CalmButton
                      variant="danger"
                      size="sm"
                      onClick={() => toggleBlockUser(user.id)}
                      aria-label="مسدود کردن کاربر"
                      title="مسدود کردن"
                      className="h-9 px-2.5"
                    >
                      <Ban className="w-4 h-4" />
                    </CalmButton>
                  </>
                )}
              </div>
            </div>

            {/* Desktop horizontal stats */}
            <div className="hidden md:flex items-center gap-8 text-[14px]">
              <button
                type="button"
                onClick={() => setActiveTab('posts')}
                className="inline-flex items-baseline gap-1.5 cursor-pointer hover:opacity-80"
              >
                <span className="font-extrabold text-[#111815] dark:text-[#F3F6F4] tabular-nums">
                  {formatPersianNumber(user.postsCount)}
                </span>
                <span className="text-[#43504A] dark:text-[#A9B6AF]">پست</span>
              </button>
              <div className="inline-flex items-baseline gap-1.5">
                <span className="font-extrabold text-[#111815] dark:text-[#F3F6F4] tabular-nums">
                  {formatPersianNumber(user.followersCount)}
                </span>
                <span className="text-[#43504A] dark:text-[#A9B6AF]">دنبال‌کننده</span>
              </div>
              <div className="inline-flex items-baseline gap-1.5">
                <span className="font-extrabold text-[#111815] dark:text-[#F3F6F4] tabular-nums">
                  {formatPersianNumber(user.followingCount)}
                </span>
                <span className="text-[#43504A] dark:text-[#A9B6AF]">دنبال‌شده</span>
              </div>
            </div>

            {/* Bio + Website */}
            <div className="space-y-1.5">
              {user.bio && (
                <p className="text-[13.5px] leading-[1.75] text-[#2D3833] dark:text-[#D9E2DD] max-w-xl whitespace-pre-line">
                  {user.bio}
                </p>
              )}
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[12px] text-[#64736C] dark:text-[#9AA8A1]">
                {user.website && (
                  <span className="inline-flex items-center gap-1 text-[#006B47] dark:text-[#34D399] font-semibold">
                    <Link2 className="w-3.5 h-3.5" />
                    <span dir="ltr">{user.website}</span>
                  </span>
                )}
                {user.joinedAt && <span>{user.joinedAt}</span>}
              </div>
            </div>
          </div>
        </div>

        {/* Mobile Full-Width Action Buttons Row (Instagram style) */}
        <div className="mt-4 flex md:hidden items-center gap-2">
          {isMe ? (
            <>
              <CalmButton
                variant="primary"
                size="sm"
                onClick={() => navigate('create-post')}
                className="flex-1 h-9 text-[12.5px]"
              >
                <PlusSquare className="w-4 h-4" />
                <span>پست جدید</span>
              </CalmButton>
              <CalmButton
                variant="secondary"
                size="sm"
                onClick={() => navigate('settings')}
                className="flex-1 h-9 text-[12.5px]"
              >
                ویرایش پروفایل
              </CalmButton>
            </>
          ) : (
            <>
              <CalmButton
                variant={user.isFollowing ? 'secondary' : 'primary'}
                size="sm"
                onClick={() => toggleFollowUser(user.id)}
                className={`flex-1 h-9 text-[12.5px] ${
                  user.isFollowing
                    ? 'hover:bg-[#F9ECEE] hover:text-[#8C2D3D] hover:border-[#EBCED3]'
                    : ''
                }`}
              >
                {user.isFollowing ? (
                  <>
                    <UserMinus className="w-4 h-4" />
                    <span>دنبال نکردن</span>
                  </>
                ) : (
                  <>
                    <UserPlus className="w-4 h-4" />
                    <span>دنبال کردن</span>
                  </>
                )}
              </CalmButton>
              <CalmButton
                variant="secondary"
                size="sm"
                onClick={() => startConversation({ name: user.name, handle: user.handle })}
                className="flex-1 h-9 text-[12.5px]"
              >
                <MessageSquare className="w-4 h-4" />
                <span>پیام</span>
              </CalmButton>
              <CalmButton
                variant="danger"
                size="sm"
                onClick={() => toggleBlockUser(user.id)}
                aria-label="مسدود کردن کاربر"
                className="h-9 px-2.5 shrink-0"
              >
                <Ban className="w-4 h-4" />
              </CalmButton>
            </>
          )}
        </div>
      </section>

      {/* Instagram Hairline Underline Icon Tabs */}
      <div className="mt-5 border-t border-[#D8E1DC] dark:border-[#242926]">
        <div
          role="tablist"
          aria-label="تب‌های پروفایل"
          className={`grid ${isMe ? 'grid-cols-4' : 'grid-cols-2'} max-w-lg mx-auto`}
        >
          {tabs.map((tab) => {
            const active = resolvedTab === tab.id;
            return (
              <button
                key={tab.id}
                role="tab"
                aria-selected={active}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`relative -mt-[1px] h-12 inline-flex items-center justify-center gap-1.5 text-[12px] sm:text-[12.5px] font-bold transition-colors cursor-pointer ${
                  active
                    ? 'border-t-2 border-[#006B47] dark:border-[#34D399] text-[#005437] dark:text-[#34D399]'
                    : 'border-t-2 border-transparent text-[#64736C] dark:text-[#8E9B94] hover:text-[#111815] dark:hover:text-[#F3F6F4]'
                }`}
              >
                {tab.icon}
                <span className="hidden sm:inline">{tab.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Subtle View Switcher Row (Grid vs Feed List) */}
      <div className="flex items-center justify-between px-1 pb-2.5 text-[12px] text-[#64736C] dark:text-[#8E9B94]">
        <span className="font-semibold tabular-nums">
          {formatPersianNumber(displayedPosts.length)}{' '}
          {resolvedTab === 'media'
            ? 'تصویر'
            : resolvedTab === 'saved'
            ? 'پست ذخیره‌شده'
            : resolvedTab === 'likes'
            ? 'پست پسندیده'
            : 'پست'}
        </span>
        {displayedPosts.length > 0 && (
          <div className="inline-flex items-center gap-1">
            <button
              type="button"
              onClick={() => setViewMode('grid')}
              aria-label="نمای شبکه‌ای"
              title="نمای شبکه‌ای"
              className={`w-8 h-8 rounded-lg flex items-center justify-center transition-colors cursor-pointer ${
                viewMode === 'grid'
                  ? 'bg-[#E1F2E9] dark:bg-[#0D2B1F] text-[#005437] dark:text-[#34D399]'
                  : 'text-[#64736C] hover:bg-[#EDF2EE] dark:hover:bg-[#171B19]'
              }`}
            >
              <Grid3X3 className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setViewMode('list')}
              aria-label="نمای فید"
              title="نمای فید"
              className={`w-8 h-8 rounded-lg flex items-center justify-center transition-colors cursor-pointer ${
                viewMode === 'list'
                  ? 'bg-[#E1F2E9] dark:bg-[#0D2B1F] text-[#005437] dark:text-[#34D399]'
                  : 'text-[#64736C] hover:bg-[#EDF2EE] dark:hover:bg-[#171B19]'
              }`}
            >
              <List className="w-4 h-4" />
            </button>
          </div>
        )}
      </div>

      {/* Content Area: Instagram 3-Column Square Grid or Full Feed Cards */}
      {displayedPosts.length === 0 ? (
        <div className="calm-card p-10 text-center space-y-3">
          <div className="w-14 h-14 mx-auto rounded-2xl bg-[#EEF4F0] dark:bg-[#121916] text-[#006B47] dark:text-[#34D399] flex items-center justify-center border border-[#D4E2DA] dark:border-[#203329]">
            {resolvedTab === 'media' ? (
              <ImageIcon className="w-6 h-6" />
            ) : resolvedTab === 'saved' ? (
              <Bookmark className="w-6 h-6" />
            ) : resolvedTab === 'likes' ? (
              <Heart className="w-6 h-6" />
            ) : (
              <Grid3X3 className="w-6 h-6" />
            )}
          </div>
          <h2 className="text-[15px] font-bold text-[#111815] dark:text-[#F3F6F4]">
            {resolvedTab === 'posts'
              ? isMe
                ? 'اولین پست خود را منتشر کنید'
                : 'هنوز پستی منتشر نشده است'
              : resolvedTab === 'media'
              ? 'هنوز تصویری بارگذاری نشده است'
              : resolvedTab === 'saved'
              ? 'هنوز پستی ذخیره نکرده‌اید'
              : 'هنوز پستی پسندیده نشده است'}
          </h2>
          <p className="text-[12.5px] text-[#64736C] dark:text-[#8E9B94] max-w-sm mx-auto leading-relaxed">
            {resolvedTab === 'posts' && isMe
              ? 'متن یا تصویر گزارش خود را با اعضای میدان یار به اشتراک بگذارید.'
              : 'با ثبت فعالیت و تعامل در صفحه خانه، پست‌های این بخش تکمیل می‌شوند.'}
          </p>
          {resolvedTab === 'posts' && isMe && (
            <div className="pt-1">
              <CalmButton
                variant="primary"
                size="md"
                onClick={() => navigate('create-post')}
              >
                <PlusSquare className="w-4 h-4" />
                <span>ایجاد اولین پست</span>
              </CalmButton>
            </div>
          )}
        </div>
      ) : viewMode === 'grid' ? (
        <div className="grid grid-cols-3 gap-1 sm:gap-2">
          {displayedPosts.map((post) => {
            const cover = post.imageUrls?.[0] || post.imageUrl;
            const hasMultiple = Boolean(post.imageUrls && post.imageUrls.length > 1);
            return (
              <button
                key={post.id}
                type="button"
                onClick={() => navigate('post-detail', { postId: post.id })}
                className="group relative aspect-square overflow-hidden rounded-[6px] sm:rounded-lg bg-[#E9F0EC] dark:bg-[#0D1210] border border-[#DDE5E0]/70 dark:border-[#1D2421] cursor-pointer text-right focus:outline-none focus-visible:ring-2 focus-visible:ring-[#006B47]"
                aria-label={post.content.slice(0, 60)}
              >
                {cover ? (
                  <MediaImage
                    src={cover}
                    alt={post.imageAlt || post.city}
                    className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
                  />
                ) : (
                  <div className="w-full h-full p-2.5 sm:p-4 flex flex-col justify-between bg-gradient-to-br from-[#ECF6F0] via-[#F6FAF8] to-[#DCEEE4] dark:from-[#0C2118] dark:via-[#0A0E0C] dark:to-[#07140E]">
                    <span className="text-[10px] sm:text-[11px] font-bold text-[#006B47] dark:text-[#34D399] truncate">
                      {post.city}
                    </span>
                    <p className="text-[11px] sm:text-[13.5px] font-semibold leading-snug sm:leading-relaxed text-[#14201B] dark:text-[#E8EFEA] line-clamp-4 sm:line-clamp-5">
                      {post.content}
                    </p>
                    <span className="text-[9.5px] sm:text-[10.5px] text-[#64736C] dark:text-[#8FA097]">
                      {post.createdAt}
                    </span>
                  </div>
                )}

                {/* Top-left subtle indicators */}
                {(post.pinnedInProfile || hasMultiple) && (
                  <div className="absolute top-1.5 left-1.5 sm:top-2.5 sm:left-2.5 flex items-center gap-1">
                    {post.pinnedInProfile && (
                      <span className="w-6 h-6 rounded-full bg-black/55 backdrop-blur-sm text-white flex items-center justify-center">
                        <Pin className="w-3 h-3" />
                      </span>
                    )}
                    {hasMultiple && (
                      <span className="w-6 h-6 rounded-full bg-black/55 backdrop-blur-sm text-white flex items-center justify-center">
                        <Layers className="w-3 h-3" />
                      </span>
                    )}
                  </div>
                )}

                {/* Instagram Hover Overlay with Stats */}
                <div className="absolute inset-0 bg-black/55 opacity-0 group-hover:opacity-100 transition-opacity duration-200 flex items-center justify-center gap-3 sm:gap-5 text-white px-2">
                  <span className="inline-flex items-center gap-1 text-[11px] sm:text-[13px] font-extrabold tabular-nums">
                    <Heart className="w-3.5 h-3.5 sm:w-4 sm:h-4 fill-white" />
                    {formatCompactPersian(post.hearts ?? Math.floor(post.likes * 0.6))}
                  </span>
                  <span className="hidden sm:inline-flex items-center gap-1 text-[13px] font-extrabold tabular-nums">
                    <ThumbsUp className="w-4 h-4 fill-white" />
                    {formatCompactPersian(post.likes)}
                  </span>
                  <span className="inline-flex items-center gap-1 text-[11px] sm:text-[13px] font-extrabold tabular-nums">
                    <MessageCircle className="w-3.5 h-3.5 sm:w-4 sm:h-4 fill-white" />
                    {formatCompactPersian(post.commentsCount)}
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      ) : (
        <div className="max-w-2xl mx-auto w-full flex flex-col gap-4">
          {displayedPosts.map((post) => (
            <PostCard key={post.id} post={post} store={store} showPinnedBadge />
          ))}
        </div>
      )}
    </div>
  );
};
