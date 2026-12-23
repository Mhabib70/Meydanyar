import React, { useState } from 'react';
import {
  Bookmark,
  ChevronLeft,
  ChevronRight,
  Edit3,
  Heart,
  MapPin,
  MessageCircle,
  MoreVertical,
  Pin,
  Repeat2,
  Send,
  Share2,
  ThumbsDown,
  ThumbsUp,
  Trash2,
  UserMinus,
  UserPlus,
} from 'lucide-react';
import type { HamnavaStore } from '../../store/useHamnavaStore';
import type { PostItem } from '../../types/hamnava';
import { formatPersianNumber, routeToPath, toPersianDigits } from '../../utils/hamnavaLogic';
import { CalmBadge, FramedAvatar, MediaImage, VerifiedBadge } from '../ui/CalmKit';

interface PostCardProps {
  post: PostItem;
  store: HamnavaStore;
  showPinnedBadge?: boolean;
  compact?: boolean;
}

export const PostCard: React.FC<PostCardProps> = ({
  post,
  store,
  showPinnedBadge = false,
  compact = false,
}) => {
  const {
    navigate,
    toggleLike,
    toggleDislike,
    toggleHeart,
    toggleBookmark,
    toggleRepost,
    toggleFollowUser,
    voteInPoll,
    reportPost,
    editPost,
    deletePost,
    toggleBlockUser,
    toggleMuteUser,
    addComment,
    setLightboxImage,
    pushToast,
    state,
    setGlobalSearch,
  } = store;

  const [quickComment, setQuickComment] = useState('');
  const [menuOpen, setMenuOpen] = useState(false);
  const [editing, setEditing] = useState(false);
  const [editText, setEditText] = useState(post.content);
  const [slideIdx, setSlideIdx] = useState(0);

  const images =
    post.imageUrls && post.imageUrls.length > 0
      ? post.imageUrls
      : post.imageUrl
      ? [post.imageUrl]
      : [];
  const activeImg = images[slideIdx] ?? images[0];
  const isOwner = state.isAuthenticated && post.authorId === state.currentUser.id;
  const canManage = isOwner || state.isAdmin;
  const authorUser = state.users.find(
    (u) => u.id === post.authorId || u.handle === post.authorHandle
  );
  const isFollowingAuthor = Boolean(authorUser?.isFollowing);
  const resolvedAuthorAvatar = authorUser?.avatarUrl || post.authorAvatarUrl;
  const postComments = state.comments.filter((c) => c.postId === post.id && !c.parentId);
  const previewComments = postComments.slice(0, 3);
  const totalCommentCount = Math.max(post.commentsCount, state.comments.filter((c) => c.postId === post.id).length);

  const handleQuickComment = (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickComment.trim()) return;
    addComment(post.id, quickComment);
    setQuickComment('');
  };

  const totalPollVotes = post.poll
    ? post.poll.options.reduce((sum, o) => sum + o.votes, 0)
    : 0;

  return (
    <article className="calm-card p-4 sm:p-5 transition-shadow hover:shadow-md">
      {showPinnedBadge && post.pinnedInProfile && (
        <div className="mb-3">
          <CalmBadge tone="emerald">
            <Pin className="w-3 h-3" />
            <span>پست سنجاق‌شده</span>
          </CalmBadge>
        </div>
      )}

      {/* Header */}
      <div className="flex items-start justify-between gap-2">
        <button
          type="button"
          onClick={() => navigate('profile', { handle: post.authorHandle })}
          className="flex items-center gap-2.5 text-right min-w-0 flex-1 cursor-pointer"
        >
          <FramedAvatar
            src={resolvedAuthorAvatar}
            initials={post.authorInitials}
            tint={post.authorTint}
            alt={post.authorName}
            isOnline={post.authorOnline}
            size="md"
          />
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <span className="text-[14px] font-bold text-[#111815] truncate">
                {post.authorName}
              </span>
              {post.authorVerified && <VerifiedBadge />}
            </div>
            <div className="flex items-center gap-1.5 text-[11.5px] text-[#64736C] mt-0.5 flex-wrap">
              <span>{post.createdAt}</span>
              <span aria-hidden="true">•</span>
              <span className="truncate">{post.city}</span>
            </div>
          </div>
        </button>

        <div className="flex items-center gap-1.5 shrink-0">
          {!isOwner && (
            <button
              type="button"
              onClick={() => toggleFollowUser(authorUser?.id ?? post.authorId)}
              className={`calm-control inline-flex items-center gap-1 h-8 px-2.5 text-[11px] font-bold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                isFollowingAuthor
                  ? 'bg-[#F4F7F5] dark:bg-[#161A18] text-[#43504A] dark:text-[#C5CFC9] border-[#CBD5CF] dark:border-[#2C3530] hover:bg-[#F9ECEE] hover:text-[#8C2D3D] hover:border-[#EBCED3]'
                  : 'bg-[#006B47] text-white border-[#005638] hover:bg-[#005638]'
              }`}
            >
              {isFollowingAuthor ? (
                <>
                  <UserMinus className="w-3.5 h-3.5" />
                  <span>دنبال نکردن</span>
                </>
              ) : (
                <>
                  <UserPlus className="w-3.5 h-3.5" />
                  <span>دنبال کردن</span>
                </>
              )}
            </button>
          )}

          <div className="relative">
            <button
              type="button"
              onClick={() => setMenuOpen((v) => !v)}
              aria-label="گزینه‌های بیشتر"
              className="calm-control w-8 h-8 flex items-center justify-center bg-white text-[#64736C] hover:text-[#111815] cursor-pointer"
            >
              <MoreVertical className="w-4 h-4" />
            </button>
          {menuOpen && (
            <div
              onMouseLeave={() => setMenuOpen(false)}
              className="absolute left-0 top-9 z-20 w-44 calm-card p-1.5 shadow-lg"
            >
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  navigate('post-detail', { postId: post.id });
                }}
                className="w-full text-right px-3 py-2 text-[12px] font-semibold text-[#111815] hover:bg-[#F4F7F5] rounded-md cursor-pointer"
              >
                مشاهده جزئیات پست
              </button>
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  toggleBookmark(post.id);
                }}
                className="w-full text-right px-3 py-2 text-[12px] font-semibold text-[#111815] hover:bg-[#F4F7F5] rounded-md cursor-pointer"
              >
                {post.bookmarkedByMe ? 'حذف از نشان‌شده‌ها' : 'ذخیره در نشان‌شده‌ها'}
              </button>
              {canManage && (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      setEditText(post.content);
                      setEditing(true);
                    }}
                    className="w-full flex items-center gap-1.5 text-right px-3 py-2 text-[12px] font-semibold text-[#005437] hover:bg-[#E1F2E9] rounded-md cursor-pointer"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                    <span>ویرایش پست</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      deletePost(post.id);
                    }}
                    className="w-full flex items-center gap-1.5 text-right px-3 py-2 text-[12px] font-semibold text-[#8C2D3D] hover:bg-[#F9ECEE] rounded-md cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>حذف پست</span>
                  </button>
                </>
              )}
              {!isOwner && (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      toggleMuteUser(post.authorId);
                    }}
                    className="w-full text-right px-3 py-2 text-[12px] font-semibold text-[#43504A] hover:bg-[#F4F7F5] rounded-md cursor-pointer"
                  >
                    بی‌صدا کردن نویسنده
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      toggleBlockUser(post.authorId);
                    }}
                    className="w-full text-right px-3 py-2 text-[12px] font-semibold text-[#8C2D3D] hover:bg-[#F9ECEE] rounded-md cursor-pointer"
                  >
                    مسدود کردن نویسنده
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      reportPost(post.id, `گزارش محتوای پست از ${post.authorHandle}`);
                    }}
                    className="w-full text-right px-3 py-2 text-[12px] font-semibold text-[#8C2D3D] hover:bg-[#F9ECEE] rounded-md cursor-pointer"
                  >
                    گزارش محتوا به ناظر
                  </button>
                </>
              )}
            </div>
          )}
          </div>
        </div>
      </div>

      {/* Body text or inline editor */}
      {editing ? (
        <div className="mt-3 space-y-2">
          <textarea
            rows={3}
            value={editText}
            onChange={(e) => setEditText(e.target.value)}
            className="calm-input w-full p-2.5 text-[13.5px]"
          />
          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setEditing(false)}
              className="calm-control h-8 px-3 text-[12px] font-semibold bg-white cursor-pointer"
            >
              انصراف
            </button>
            <button
              type="button"
              onClick={async () => {
                const ok = await editPost(post.id, editText);
                if (ok) setEditing(false);
              }}
              className="calm-control h-8 px-3 text-[12px] font-bold bg-[#006B47] text-white border-[#005638] cursor-pointer"
            >
              ذخیره تغییر
            </button>
          </div>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => navigate('post-detail', { postId: post.id })}
          className="block text-right w-full mt-3 text-[14px] leading-[1.85] text-[#1D2722] cursor-pointer"
        >
          {post.content}
          {post.editedAt && (
            <span className="mr-2 text-[11px] font-medium text-[#64736C]">({post.editedAt})</span>
          )}
        </button>
      )}

      {/* Event info */}
      {post.eventInfo && (
        <div className="mt-3 flex items-center gap-2 text-[12px] font-semibold text-[#005437] bg-[#F1F7F4] border border-[#CDE3D7] rounded-lg px-3 py-2">
          <MapPin className="w-4 h-4 shrink-0" />
          <span>{post.eventInfo.dateLabel}</span>
          <span aria-hidden="true">·</span>
          <span>{post.eventInfo.location}</span>
        </div>
      )}

      {/* Hashtags */}
      {post.hashtags.length > 0 && (
        <div className="mt-3 flex flex-wrap gap-1.5">
          {post.hashtags.map((tag) => (
            <button
              key={tag}
              type="button"
              onClick={() => {
                setGlobalSearch(tag);
                navigate('timeline');
              }}
              className="text-[12px] font-semibold text-[#006B47] bg-[#F4F8F6] hover:bg-[#E1F2E9] border border-[#D8E5DD] px-2.5 py-0.5 rounded-[6px] transition-colors cursor-pointer"
            >
              #{tag}
            </button>
          ))}
        </div>
      )}

      {/* Poll */}
      {post.poll && (
        <div className="mt-3.5 p-3.5 rounded-xl bg-[#F7FAF8] border border-[#DEE5E0]">
          <div className="text-[13px] font-bold text-[#111815] mb-2.5">
            {post.poll.question}
          </div>
          <div className="space-y-2">
            {post.poll.options.map((opt) => {
              const pct = totalPollVotes > 0 ? Math.round((opt.votes / totalPollVotes) * 100) : 0;
              const selected = post.poll?.votedOptionId === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  disabled={Boolean(post.poll?.votedOptionId)}
                  onClick={() => voteInPoll(post.id, opt.id)}
                  className={`relative w-full text-right overflow-hidden rounded-lg border px-3 py-2 text-[12px] font-semibold transition-colors cursor-pointer disabled:cursor-default ${
                    selected
                      ? 'border-[#006B47] bg-[#E1F2E9] text-[#005437]'
                      : 'border-[#D5DDD8] bg-white hover:bg-[#F1F5F2] text-[#111815]'
                  }`}
                >
                  {post.poll?.votedOptionId && (
                    <span
                      style={{ width: `${pct}%` }}
                      className={`absolute inset-y-0 right-0 transition-all ${
                        selected ? 'bg-[#006B47]/18' : 'bg-[#006B47]/8'
                      }`}
                    />
                  )}
                  <span className="relative flex items-center justify-between gap-2">
                    <span>{opt.text}</span>
                    {post.poll?.votedOptionId && (
                      <span className="tabular-nums font-bold">
                        {toPersianDigits(pct)}٪
                      </span>
                    )}
                  </span>
                </button>
              );
            })}
          </div>
          <div className="mt-2 text-[11px] text-[#64736C] tabular-nums">
            {formatPersianNumber(totalPollVotes)} رای ثبت‌شده • {post.poll.endsLabel}
          </div>
        </div>
      )}

      {/* Image / Multi-image Gallery Carousel */}
      {activeImg && (
        <div className="relative mt-3.5 overflow-hidden rounded-xl border border-[#E0E7E2] bg-[#111815]/5">
          <MediaImage
            src={activeImg}
            alt={post.imageAlt || post.city}
            onClick={() => setLightboxImage({ url: activeImg, alt: post.imageAlt || post.city })}
            className={`w-full object-cover ${compact ? 'max-h-72' : 'aspect-[16/10]'}`}
          />
          {images.length > 1 && (
            <>
              <button
                type="button"
                onClick={() => setSlideIdx((i) => (i - 1 + images.length) % images.length)}
                aria-label="تصویر قبلی"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full bg-black/55 text-white flex items-center justify-center cursor-pointer"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setSlideIdx((i) => (i + 1) % images.length)}
                aria-label="تصویر بعدی"
                className="absolute left-2.5 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full bg-black/55 text-white flex items-center justify-center cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <div className="absolute bottom-2.5 left-1/2 -translate-x-1/2 px-2.5 py-0.5 rounded-full bg-black/60 text-white text-[11px] font-bold tabular-nums">
                {toPersianDigits(slideIdx + 1)} / {toPersianDigits(images.length)}
              </div>
            </>
          )}
        </div>
      )}

      {/* Full Actions Row: Heart, Like, Dislike, Comment, Bookmark, Repost, Share */}
      <div className="mt-3.5 flex items-center justify-between gap-1 flex-nowrap overflow-x-auto no-scrollbar">
        <div className="flex items-center gap-1 sm:gap-1.5 flex-nowrap shrink-0">
          <button
            type="button"
            onClick={() => toggleHeart(post.id)}
            aria-label={post.heartedByMe ? 'برداشتن قلب' : 'قلب'}
            title="قلب"
            className={`calm-control inline-flex items-center gap-1 px-2 sm:px-2.5 h-8 text-[11px] sm:text-[11.5px] font-bold tabular-nums whitespace-nowrap shrink-0 cursor-pointer ${
              post.heartedByMe
                ? 'bg-[#F9ECEE] border-[#EBCED3] text-[#E11D48]'
                : 'bg-white text-[#43504A] hover:bg-[#F7FAF8]'
            }`}
          >
            <Heart className={`w-3.5 h-3.5 shrink-0 ${post.heartedByMe ? 'fill-[#E11D48] text-[#E11D48]' : ''}`} />
            <span>{formatPersianNumber(post.hearts ?? Math.floor(post.likes * 0.6))}</span>
          </button>

          <button
            type="button"
            onClick={() => toggleLike(post.id)}
            aria-label={post.likedByMe ? 'برداشتن پسند' : 'پسندیدن پست'}
            title="پسندیدن"
            className={`calm-control inline-flex items-center gap-1 px-2 sm:px-2.5 h-8 text-[11px] sm:text-[11.5px] font-bold tabular-nums whitespace-nowrap shrink-0 cursor-pointer ${
              post.likedByMe
                ? 'bg-[#E1F2E9] border-[#A8D5BE] text-[#005437]'
                : 'bg-white text-[#43504A] hover:bg-[#F7FAF8]'
            }`}
          >
            <ThumbsUp className={`w-3.5 h-3.5 shrink-0 ${post.likedByMe ? 'fill-[#006B47] text-[#006B47]' : ''}`} />
            <span>{formatPersianNumber(post.likes)}</span>
          </button>

          <button
            type="button"
            onClick={() => toggleDislike(post.id)}
            aria-label={post.dislikedByMe ? 'برداشتن نپسندیدن' : 'نپسندیدن پست'}
            title="نپسندیدن"
            className={`calm-control inline-flex items-center gap-1 px-2 sm:px-2.5 h-8 text-[11px] sm:text-[11.5px] font-bold tabular-nums whitespace-nowrap shrink-0 cursor-pointer ${
              post.dislikedByMe
                ? 'bg-[#F9ECEE] border-[#EBCED3] text-[#8C2D3D]'
                : 'bg-white text-[#43504A] hover:bg-[#F7FAF8]'
            }`}
          >
            <ThumbsDown className={`w-3.5 h-3.5 shrink-0 ${post.dislikedByMe ? 'fill-[#8C2D3D] text-[#8C2D3D]' : ''}`} />
            <span>{formatPersianNumber(post.dislikes ?? 0)}</span>
          </button>

          <button
            type="button"
            onClick={() => navigate('post-detail', { postId: post.id })}
            aria-label="مشاهده و ثبت دیدگاه"
            title="دیدگاه‌ها"
            className="calm-control inline-flex items-center gap-1 px-2 sm:px-2.5 h-8 text-[11px] sm:text-[11.5px] font-bold tabular-nums whitespace-nowrap shrink-0 bg-white text-[#43504A] hover:bg-[#F7FAF8] cursor-pointer"
          >
            <MessageCircle className="w-3.5 h-3.5 shrink-0" />
            <span>{formatPersianNumber(totalCommentCount)}</span>
          </button>

          <button
            type="button"
            onClick={() => toggleBookmark(post.id)}
            aria-label="ذخیره پست"
            title="ذخیره"
            className={`calm-control inline-flex items-center gap-1 px-2 sm:px-2.5 h-8 text-[11px] sm:text-[11.5px] font-bold tabular-nums whitespace-nowrap shrink-0 cursor-pointer ${
              post.bookmarkedByMe
                ? 'bg-[#E1F2E9] border-[#A8D5BE] text-[#005437]'
                : 'bg-white text-[#43504A] hover:bg-[#F7FAF8]'
            }`}
          >
            <Bookmark className={`w-3.5 h-3.5 shrink-0 ${post.bookmarkedByMe ? 'fill-[#006B47]' : ''}`} />
            <span>{formatPersianNumber(post.bookmarks)}</span>
          </button>

          <button
            type="button"
            onClick={() => toggleRepost(post.id)}
            aria-label="بازنشر پست"
            title="بازنشر"
            className={`hidden sm:inline-flex calm-control items-center gap-1 px-2.5 h-8 text-[11.5px] font-bold tabular-nums whitespace-nowrap shrink-0 cursor-pointer ${
              post.repostedByMe
                ? 'bg-[#E1F2E9] border-[#A8D5BE] text-[#005437]'
                : 'bg-white text-[#43504A] hover:bg-[#F7FAF8]'
            }`}
          >
            <Repeat2 className="w-3.5 h-3.5 shrink-0" />
            <span>{formatPersianNumber(post.reposts)}</span>
          </button>
        </div>

        <button
          type="button"
          onClick={() => {
            const url = `${window.location.origin}${routeToPath('post-detail', { postId: post.id })}`;
            navigator.clipboard?.writeText(url).catch(() => {});
            pushToast('لینک مستقیم پست کپی شد.', 'info');
          }}
          aria-label="اشتراک‌گذاری پست"
          title="اشتراک‌گذاری"
          className="calm-control w-8 h-8 flex items-center justify-center bg-white text-[#43504A] hover:bg-[#F7FAF8] cursor-pointer shrink-0"
        >
          <Share2 className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Threaded Dashed-Line Mini Comment Previews (2-3 comments) */}
      {!compact && previewComments.length > 0 && (
        <div className="mt-3 pt-2.5 border-t border-[#EDF2EE]">
          <div className="relative mr-3.5 pr-4 border-r-2 border-dashed border-[#A8D5BE] dark:border-[#1E6B4B] space-y-2.5">
            {previewComments.map((cm) => {
              const cmUser = state.users.find(
                (u) => u.id === cm.authorId || u.handle === cm.authorHandle
              );
              const cmAvatar = cmUser?.avatarUrl || cm.authorAvatarUrl;
              return (
                <div key={cm.id} className="relative flex items-start gap-2">
                  {/* Horizontal dashed connector tick */}
                  <span
                    aria-hidden="true"
                    className="absolute top-3 -right-4 w-3.5 border-t-2 border-dashed border-[#A8D5BE] dark:border-[#1E6B4B]"
                  />
                  <button
                    type="button"
                    onClick={() => navigate('profile', { handle: cm.authorHandle })}
                    className="shrink-0 cursor-pointer"
                    aria-label={cm.authorName}
                  >
                    {cmAvatar ? (
                      <img
                        src={cmAvatar}
                        alt={cm.authorName}
                        referrerPolicy="no-referrer"
                        className="w-6 h-6 rounded-md object-cover border border-[#A8D5BE] dark:border-[#1E6B4B]"
                      />
                    ) : (
                      <div
                        style={{ backgroundColor: cm.authorTint }}
                        className="w-6 h-6 rounded-md flex items-center justify-center text-[9px] font-bold text-white"
                      >
                        {cm.authorInitials}
                      </div>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => navigate('post-detail', { postId: post.id })}
                    className="flex-1 min-w-0 text-right cursor-pointer group"
                  >
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="text-[11.5px] font-bold text-[#111815] group-hover:text-[#006B47] transition-colors">
                        {cm.authorName}
                      </span>
                      <span className="text-[10px] text-[#64736C]">{cm.createdAt}</span>
                    </div>
                    <p className="text-[11.5px] leading-snug text-[#43504A] line-clamp-2 mt-0.5">
                      {cm.content}
                    </p>
                  </button>
                </div>
              );
            })}

            <div className="relative pt-0.5">
              <span
                aria-hidden="true"
                className="absolute top-2.5 -right-4 w-3.5 border-t-2 border-dashed border-[#A8D5BE] dark:border-[#1E6B4B]"
              />
              <button
                type="button"
                onClick={() => navigate('post-detail', { postId: post.id })}
                className="text-[11.5px] font-bold text-[#006B47] hover:underline cursor-pointer"
              >
                {postComments.length > 3 || totalCommentCount > previewComments.length
                  ? `مشاهده همه نظرات (${formatPersianNumber(totalCommentCount)} نظر) ←`
                  : 'ورود به صفحه اختصاصی پست و گفتگو ←'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Quick Comment Composer */}
      {!compact && (
        <form onSubmit={handleQuickComment} className="mt-3 pt-2.5 border-t border-[#EDF2EE] flex items-center gap-2">
          <FramedAvatar
            src={state.currentUser.avatarUrl}
            initials={state.currentUser.avatarInitials}
            tint={state.currentUser.avatarTint}
            alt={state.currentUser.name}
            isOnline={state.isAuthenticated}
            size="xs"
          />
          <input
            type="text"
            value={quickComment}
            onChange={(e) => setQuickComment(e.target.value)}
            placeholder="نظر خود را بنویسید..."
            aria-label="نوشتن دیدگاه سریع"
            className="calm-input flex-1 h-9 px-3 text-[12px]"
          />
          {quickComment.trim() && (
            <button
              type="submit"
              aria-label="ارسال دیدگاه"
              className="calm-control h-9 px-3 bg-[#006B47] hover:bg-[#005638] text-white flex items-center justify-center cursor-pointer"
            >
              <Send className="w-3.5 h-3.5" />
            </button>
          )}
        </form>
      )}
    </article>
  );
};
