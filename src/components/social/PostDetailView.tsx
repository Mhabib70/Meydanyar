import React, { useState } from 'react';
import {
  ArrowRight,
  Bookmark,
  Flag,
  Heart,
  MessageCircle,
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
import { formatPersianNumber } from '../../utils/hamnavaLogic';
import {
  CalmButton,
  FramedAvatar,
  MediaImage,
  VerifiedBadge,
} from '../ui/CalmKit';

export const PostDetailView: React.FC<{ store: HamnavaStore }> = ({ store }) => {
  const {
    state,
    selectedPostId,
    navigate,
    toggleLike,
    toggleDislike,
    toggleHeart,
    toggleBookmark,
    toggleRepost,
    toggleFollowUser,
    addComment,
    deleteComment,
    toggleCommentLike,
    reportPost,
    startConversation,
    setLightboxImage,
    pushToast,
    setGlobalSearch,
  } = store;

  const post = state.posts.find((p) => p.id === selectedPostId) ?? state.posts[0];
  const comments = state.comments.filter((c) => c.postId === post?.id);
  const topLevel = comments.filter((c) => !c.parentId);
  const relatedPosts = state.posts.filter((p) => p.id !== post?.id).slice(0, 2);

  const [commentText, setCommentText] = useState('');
  const [replyToId, setReplyToId] = useState<string | null>(null);
  const [replyText, setReplyText] = useState('');
  const [reportOpen, setReportOpen] = useState(false);
  const [reportReason, setReportReason] = useState('هرزنامه یا لینک مشکوک');

  if (!post) return null;

  const authorRecord =
    state.users.find((u) => u.id === post.authorId || u.handle === post.authorHandle) ?? null;
  const authorBio =
    authorRecord?.bio ||
    'مستندساز و عکاس تجمعات شبانه مردم ایران؛ روایتگر همدلی و پرچم سه‌رنگ.';
  const authorPostsCount =
    authorRecord?.postsCount ??
    state.posts.filter((p) => p.authorId === post.authorId || p.authorHandle === post.authorHandle)
      .length;
  const authorFollowersCount = authorRecord?.followersCount ?? 0;

  const galleryImages =
    post.imageUrls && post.imageUrls.length > 0
      ? post.imageUrls
      : post.imageUrl
      ? [post.imageUrl]
      : [];

  const handleAddComment = (e: React.FormEvent) => {
    e.preventDefault();
    if (!commentText.trim()) return;
    addComment(post.id, commentText, null);
    setCommentText('');
  };

  const handleAddReply = (parentId: string) => {
    if (!replyText.trim()) return;
    addComment(post.id, replyText, parentId);
    setReplyText('');
    setReplyToId(null);
  };

  const openAuthorProfile = () => {
    navigate('profile', { handle: post.authorHandle });
  };

  const handleCopyPermalink = () => {
    const url = `${window.location.origin}/post/${encodeURIComponent(post.id)}`;
    navigator.clipboard?.writeText(url).catch(() => {});
    pushToast('پیوند اختصاصی پست کپی شد.', 'info');
  };

  const handleSubmitReport = async (e: React.FormEvent) => {
    e.preventDefault();
    await reportPost(post.id, reportReason);
    setReportOpen(false);
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
      {/* Right Column: Author Card + Related */}
      <aside className="hidden lg:flex lg:col-span-3 flex-col gap-4 sticky top-20">
        <section className="calm-card p-4">
          <button
            type="button"
            onClick={openAuthorProfile}
            className="w-full flex items-center gap-3 text-right hover:opacity-90 cursor-pointer"
          >
            <FramedAvatar
              src={post.authorAvatarUrl}
              initials={post.authorInitials}
              tint={post.authorTint}
              alt={post.authorName}
              isOnline={post.authorOnline}
              size="md"
            />
            <div className="min-w-0">
              <div className="flex items-center gap-1">
                <span className="text-[14px] font-bold truncate">{post.authorName}</span>
                {post.authorVerified && <VerifiedBadge />}
              </div>
              <div dir="ltr" className="text-[12px] text-[#64736C] inline-block">
                {post.authorHandle}
              </div>
            </div>
          </button>
          <p className="mt-3 text-[12.5px] leading-relaxed text-[#43504A]">{authorBio}</p>
          <div className="mt-3 pt-3 border-t border-[#EDF2EE] grid grid-cols-2 gap-2 text-center">
            <div>
              <div className="text-[14px] font-extrabold tabular-nums">
                {formatPersianNumber(authorPostsCount)}
              </div>
              <div className="text-[11px] text-[#64736C]">پست</div>
            </div>
            <div>
              <div className="text-[14px] font-extrabold tabular-nums">
                {formatPersianNumber(authorFollowersCount)}
              </div>
              <div className="text-[11px] text-[#64736C]">دنبال‌کننده</div>
            </div>
          </div>
          {post.authorId !== state.currentUser.id && (
            <div className="flex items-center gap-2 mt-3">
              <CalmButton
                variant={authorRecord?.isFollowing ? 'secondary' : 'primary'}
                size="sm"
                className={`flex-1 ${
                  authorRecord?.isFollowing
                    ? 'hover:bg-[#F9ECEE] hover:text-[#8C2D3D] hover:border-[#EBCED3]'
                    : ''
                }`}
                onClick={() => toggleFollowUser(authorRecord?.id ?? post.authorId)}
              >
                {authorRecord?.isFollowing ? (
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
              </CalmButton>
              <CalmButton
                variant="secondary"
                size="sm"
                className="flex-1"
                onClick={() =>
                  startConversation({
                    name: post.authorName,
                    handle: post.authorHandle,
                  })
                }
              >
                ارسال پیام
              </CalmButton>
            </div>
          )}
        </section>

        <section className="calm-card p-4">
          <h2 className="text-[13.5px] font-bold text-[#111815] mb-3">مطالب مرتبط</h2>
          <div className="space-y-3">
            {relatedPosts.map((rp) => (
              <button
                key={rp.id}
                type="button"
                onClick={() => navigate('post-detail', { postId: rp.id })}
                className="w-full flex items-center gap-2.5 text-right hover:bg-[#F7FAF8] p-1 rounded-lg transition-colors cursor-pointer"
              >
                {rp.imageUrl && (
                  <MediaImage
                    src={rp.imageUrl}
                    alt=""
                    className="w-12 h-12 rounded-lg object-cover shrink-0 border border-[#DEE5E0]"
                  />
                )}
                <div className="min-w-0">
                  <div className="text-[12px] font-bold text-[#111815] line-clamp-1">
                    {rp.city}
                  </div>
                  <div className="text-[11px] text-[#64736C] tabular-nums">
                    {formatPersianNumber(rp.views)} بازدید • {rp.createdAt}
                  </div>
                </div>
              </button>
            ))}
          </div>
        </section>
      </aside>

      {/* Center Column: Post + Threaded Comments */}
      <div className="lg:col-span-6 flex flex-col gap-4">
        <div className="flex items-center justify-between gap-2">
          <CalmButton variant="secondary" size="sm" onClick={() => navigate('timeline')}>
            <ArrowRight className="w-4 h-4" />
            <span>بازگشت به تایم‌لاین</span>
          </CalmButton>
          <div className="flex items-center gap-2">
            <CalmButton
              variant="secondary"
              size="sm"
              onClick={() => setReportOpen((v) => !v)}
            >
              <Flag className="w-4 h-4 text-[#8C2D3D]" />
              <span>گزارش</span>
            </CalmButton>
            <CalmButton variant="secondary" size="sm" onClick={handleCopyPermalink}>
              <Share2 className="w-4 h-4" />
              <span>اشتراک‌گذاری</span>
            </CalmButton>
          </div>
        </div>

        {reportOpen && (
          <form onSubmit={handleSubmitReport} className="calm-card p-4 border-[#EBCED3] space-y-3">
            <div className="text-[13px] font-bold text-[#8C2D3D]">
              گزارش این پست به تیم نظارت میدان یار
            </div>
            <select
              value={reportReason}
              onChange={(e) => setReportReason(e.target.value)}
              className="calm-input w-full h-9 px-3 text-[12.5px]"
            >
              <option value="هرزنامه یا لینک مشکوک">هرزنامه یا لینک مشکوک</option>
              <option value="اطلاعات نادرست یا گمراه‌کننده">اطلاعات نادرست یا گمراه‌کننده</option>
              <option value="توهین یا نقض قوانین گفتگو">توهین یا نقض قوانین گفتگو</option>
              <option value="سایر موارد">سایر موارد</option>
            </select>
            <div className="flex items-center justify-end gap-2">
              <CalmButton type="button" variant="secondary" size="sm" onClick={() => setReportOpen(false)}>
                انصراف
              </CalmButton>
              <CalmButton type="submit" variant="danger-solid" size="sm">
                ثبت گزارش
              </CalmButton>
            </div>
          </form>
        )}

        <article className="calm-card p-5">
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={openAuthorProfile}
              className="flex items-center gap-3 text-right hover:opacity-90 cursor-pointer min-w-0"
            >
              <FramedAvatar
                src={authorRecord?.avatarUrl || post.authorAvatarUrl}
                initials={post.authorInitials}
                tint={post.authorTint}
                alt={post.authorName}
                isOnline={post.authorOnline}
                size="md"
              />
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <span className="text-[15px] font-extrabold text-[#111815] truncate">{post.authorName}</span>
                  {post.authorVerified && <VerifiedBadge />}
                </div>
                <div className="text-[12px] text-[#64736C]">
                  {post.createdAt} • {post.city}
                  {post.editedAt && <span className="mr-1.5">(ویرایش‌شده)</span>}
                </div>
              </div>
            </button>
            {post.authorId !== state.currentUser.id && (
              <CalmButton
                variant={authorRecord?.isFollowing ? 'secondary' : 'primary'}
                size="sm"
                onClick={() => toggleFollowUser(authorRecord?.id ?? post.authorId)}
                className={`shrink-0 ${
                  authorRecord?.isFollowing
                    ? 'hover:bg-[#F9ECEE] hover:text-[#8C2D3D] hover:border-[#EBCED3]'
                    : ''
                }`}
              >
                {authorRecord?.isFollowing ? (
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
              </CalmButton>
            )}
          </div>

          <p className="mt-4 text-[15px] leading-[1.9] text-[#111815] whitespace-pre-line">
            {post.content}
          </p>

          <div className="mt-3 flex flex-wrap gap-1.5">
            {post.hashtags.map((tag) => (
              <button
                key={tag}
                type="button"
                onClick={() => {
                  setGlobalSearch(tag);
                  navigate('timeline');
                }}
                className="text-[12px] font-semibold text-[#006B47] bg-[#F4F8F6] border border-[#D8E5DD] px-2.5 py-0.5 rounded-[6px] cursor-pointer"
              >
                #{tag}
              </button>
            ))}
          </div>

          {galleryImages.length === 1 && (
            <div className="mt-4 overflow-hidden rounded-xl border border-[#DEE5E0]">
              <MediaImage
                src={galleryImages[0]}
                alt={post.imageAlt || post.city}
                onClick={() => setLightboxImage({ url: galleryImages[0], alt: post.imageAlt || post.city })}
                className="w-full object-cover aspect-[16/10]"
              />
            </div>
          )}

          {galleryImages.length > 1 && (
            <div className="mt-4 grid grid-cols-2 gap-2">
              {galleryImages.map((url, idx) => (
                <div key={`${url}-${idx}`} className="overflow-hidden rounded-xl border border-[#DEE5E0]">
                  <MediaImage
                    src={url}
                    alt={post.imageAlt || post.city}
                    onClick={() => setLightboxImage({ url, alt: post.imageAlt || post.city })}
                    className="w-full object-cover aspect-[4/3]"
                  />
                </div>
              ))}
            </div>
          )}

          <div className="mt-4 pt-3 border-t border-[#EDF2EE] flex items-center justify-between text-[12px] text-[#64736C] tabular-nums">
            <span>{post.createdAt}</span>
            <span>{formatPersianNumber(post.views)} بازدید</span>
          </div>

          <div className="mt-3 pt-3 border-t border-[#EDF2EE] flex items-center gap-2 flex-wrap">
            <CalmButton
              variant={post.heartedByMe ? 'danger' : 'secondary'}
              size="sm"
              onClick={() => toggleHeart(post.id)}
              title="قلب"
            >
              <Heart className={`w-4 h-4 ${post.heartedByMe ? 'fill-[#E11D48] text-[#E11D48]' : ''}`} />
              <span className="tabular-nums">{formatPersianNumber(post.hearts ?? Math.floor(post.likes * 0.6))}</span>
            </CalmButton>
            <CalmButton
              variant={post.likedByMe ? 'soft' : 'secondary'}
              size="sm"
              onClick={() => toggleLike(post.id)}
              title="پسندیدن"
            >
              <ThumbsUp className={`w-4 h-4 ${post.likedByMe ? 'fill-[#006B47] text-[#006B47]' : ''}`} />
              <span className="tabular-nums">{formatPersianNumber(post.likes)}</span>
            </CalmButton>
            <CalmButton
              variant={post.dislikedByMe ? 'danger' : 'secondary'}
              size="sm"
              onClick={() => toggleDislike(post.id)}
              title="نپسندیدن"
            >
              <ThumbsDown className={`w-4 h-4 ${post.dislikedByMe ? 'fill-[#8C2D3D] text-[#8C2D3D]' : ''}`} />
              <span className="tabular-nums">{formatPersianNumber(post.dislikes ?? 0)}</span>
            </CalmButton>
            <CalmButton variant="secondary" size="sm" title="دیدگاه‌ها">
              <MessageCircle className="w-4 h-4" />
              <span className="tabular-nums">{formatPersianNumber(comments.length)}</span>
            </CalmButton>
            <CalmButton
              variant={post.bookmarkedByMe ? 'soft' : 'secondary'}
              size="sm"
              onClick={() => toggleBookmark(post.id)}
              title="ذخیره"
            >
              <Bookmark className={`w-4 h-4 ${post.bookmarkedByMe ? 'fill-[#006B47]' : ''}`} />
              <span className="tabular-nums">{formatPersianNumber(post.bookmarks)}</span>
            </CalmButton>
            <CalmButton
              variant={post.repostedByMe ? 'soft' : 'secondary'}
              size="sm"
              onClick={() => toggleRepost(post.id)}
              title="بازنشر"
            >
              <Repeat2 className="w-4 h-4" />
              <span className="tabular-nums">{formatPersianNumber(post.reposts)}</span>
            </CalmButton>
          </div>
        </article>

        {/* New Comment Box */}
        <form onSubmit={handleAddComment} className="calm-card p-4 flex items-center gap-3">
          <FramedAvatar
            src={state.currentUser.avatarUrl}
            initials={state.currentUser.avatarInitials}
            tint={state.currentUser.avatarTint}
            alt={state.currentUser.name}
            isOnline={true}
            size="sm"
          />
          <input
            type="text"
            value={commentText}
            onChange={(e) => setCommentText(e.target.value)}
            placeholder="دیدگاه خود را درباره این پست بنویسید..."
            className="calm-input flex-1 h-10 px-3.5 text-[13px]"
          />
          <CalmButton type="submit" variant="primary" size="md">
            <Send className="w-4 h-4" />
            <span className="hidden sm:inline">ارسال دیدگاه</span>
          </CalmButton>
        </form>

        {/* Comments Thread */}
        <section className="calm-card p-4 sm:p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-[14.5px] font-bold text-[#111815]">
              دیدگاه‌ها ({formatPersianNumber(comments.length)})
            </h2>
            <span className="text-[11.5px] text-[#64736C]">مرتب‌سازی: جدیدترین</span>
          </div>

          <div className="space-y-3">
            {topLevel.length === 0 && (
              <div className="text-center py-6 text-[13px] text-[#64736C]">
                هنوز دیدگاهی ثبت نشده است. اولین دیدگاه را بنویسید.
              </div>
            )}
            {topLevel.map((cm) => {
              const replies = comments.filter((r) => r.parentId === cm.id);
              const canDelete =
                state.isAdmin || cm.authorHandle === state.currentUser.handle;
              return (
                <div key={cm.id} className="space-y-2">
                  <div className="p-3.5 rounded-xl bg-[#F7FAF8] border border-[#E2EAE4]">
                    <div className="flex items-start justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => navigate('profile', { handle: cm.authorHandle })}
                        className="flex items-center gap-2.5 text-right cursor-pointer"
                      >
                        <FramedAvatar
                          src={cm.authorAvatarUrl}
                          initials={cm.authorInitials}
                          tint={cm.authorTint}
                          alt={cm.authorName}
                          isOnline={cm.authorOnline}
                          size="sm"
                        />
                        <div>
                          <div className="text-[13px] font-bold text-[#111815]">
                            {cm.authorName}{' '}
                            {cm.isAuthor && (
                              <span className="text-[11px] font-semibold text-[#006B47]">(نویسنده)</span>
                            )}
                          </div>
                          <div className="text-[11px] text-[#64736C]">{cm.createdAt}</div>
                        </div>
                      </button>
                      {canDelete && (
                        <button
                          type="button"
                          onClick={() => deleteComment(cm.id)}
                          aria-label="حذف دیدگاه"
                          className="p-1.5 rounded-lg text-[#64736C] hover:text-[#8C2D3D] hover:bg-[#F9ECEE] cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                    <p className="mt-2 text-[13px] leading-relaxed text-[#2D3833]">{cm.content}</p>
                    <div className="mt-2 flex items-center gap-4 text-[11.5px]">
                      <button
                        type="button"
                        onClick={() => toggleCommentLike(cm.id)}
                        className={`inline-flex items-center gap-1 font-semibold cursor-pointer ${
                          cm.likedByMe ? 'text-[#8C2D3D]' : 'text-[#64736C]'
                        }`}
                      >
                        <Heart className={`w-3.5 h-3.5 ${cm.likedByMe ? 'fill-[#8C2D3D]' : ''}`} />
                        <span className="tabular-nums">{formatPersianNumber(cm.likes)} پسند</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setReplyToId(replyToId === cm.id ? null : cm.id)}
                        className="font-semibold text-[#006B47] hover:underline cursor-pointer"
                      >
                        پاسخ
                      </button>
                    </div>

                    {replyToId === cm.id && (
                      <div className="mt-2.5 flex items-center gap-2">
                        <input
                          type="text"
                          value={replyText}
                          onChange={(e) => setReplyText(e.target.value)}
                          placeholder={`پاسخ به ${cm.authorName}...`}
                          className="calm-input flex-1 h-9 px-3 text-[12.5px]"
                        />
                        <CalmButton
                          size="sm"
                          variant="primary"
                          onClick={() => handleAddReply(cm.id)}
                        >
                          ثبت
                        </CalmButton>
                      </div>
                    )}
                  </div>

                  {replies.map((rp) => {
                    const canDeleteReply =
                      state.isAdmin || rp.authorHandle === state.currentUser.handle;
                    return (
                      <div
                        key={rp.id}
                        className="mr-6 sm:mr-10 p-3 rounded-xl bg-white border border-[#DCE5DF]"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <button
                            type="button"
                            onClick={() => navigate('profile', { handle: rp.authorHandle })}
                            className="flex items-center gap-2 text-right cursor-pointer"
                          >
                            <FramedAvatar
                              src={rp.authorAvatarUrl}
                              initials={rp.authorInitials}
                              tint={rp.authorTint}
                              alt={rp.authorName}
                              isOnline={rp.authorOnline}
                              size="xs"
                            />
                            <div className="text-[12.5px] font-bold text-[#111815]">
                              {rp.authorName}{' '}
                              {rp.isAuthor && (
                                <span className="text-[10.5px] text-[#006B47]">(نویسنده)</span>
                              )}
                            </div>
                            <span className="text-[10.5px] text-[#64736C]">{rp.createdAt}</span>
                          </button>
                          {canDeleteReply && (
                            <button
                              type="button"
                              onClick={() => deleteComment(rp.id)}
                              aria-label="حذف پاسخ"
                              className="p-1 rounded-lg text-[#64736C] hover:text-[#8C2D3D] cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                        <p className="mt-1.5 text-[12.5px] text-[#2D3833] leading-relaxed">
                          {rp.content}
                        </p>
                      </div>
                    );
                  })}
                </div>
              );
            })}
          </div>
        </section>
      </div>

      {/* Left Column: Post Stats + Tags */}
      <aside className="hidden lg:flex lg:col-span-3 flex-col gap-4 sticky top-20">
        <section className="calm-card p-4">
          <h2 className="text-[13.5px] font-bold text-[#111815] mb-3">آمار این پست</h2>
          <div className="grid grid-cols-2 gap-2.5">
            {[
              { label: 'بازدید کل', value: formatPersianNumber(post.views), color: 'text-[#111815]' },
              { label: 'پسندیدن', value: formatPersianNumber(post.likes), color: 'text-[#8C2D3D]' },
              { label: 'بازنشر', value: formatPersianNumber(post.reposts), color: 'text-[#111815]' },
              { label: 'ذخیره‌شده', value: formatPersianNumber(post.bookmarks), color: 'text-[#006B47]' },
            ].map((stat) => (
              <div key={stat.label} className="p-3 rounded-xl bg-[#F4F7F5] border border-[#E2EAE4]">
                <div className={`text-[16px] font-extrabold tabular-nums ${stat.color}`}>
                  {stat.value}
                </div>
                <div className="text-[11px] text-[#64736C] mt-0.5">{stat.label}</div>
              </div>
            ))}
          </div>
        </section>

        <section className="calm-card p-4">
          <h2 className="text-[13.5px] font-bold text-[#111815] mb-3">هشتگ‌های مرتبط</h2>
          <div className="flex flex-wrap gap-1.5">
            {post.hashtags.map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => {
                  setGlobalSearch(t);
                  navigate('timeline');
                }}
                className="calm-control px-2.5 py-1 text-[11.5px] font-semibold bg-[#F7FAF8] text-[#005437] cursor-pointer"
              >
                #{t}
              </button>
            ))}
          </div>
        </section>
      </aside>
    </div>
  );
};
