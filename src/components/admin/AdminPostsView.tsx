import React, { useMemo, useState } from 'react';
import type { HamnavaStore } from '../../store/useHamnavaStore';
import { formatPersianNumber } from '../../utils/hamnavaLogic';
import { AdminLayout } from '../layout/AdminLayout';
import { CalmBadge, CalmButton, MediaImage } from '../ui/CalmKit';

export const AdminPostsView: React.FC<{ store: HamnavaStore }> = ({ store }) => {
  const { state, adminSearch, navigate, togglePostPinExplore, deletePost, submitCaseVerdict } = store;
  const [tab, setTab] = useState<'all' | 'pinned' | 'reported'>('all');

  const q = adminSearch.trim().toLowerCase();
  const openCases = state.cases.filter((c) => c.status === 'pending');
  const pinnedCount = state.posts.filter((p) => p.pinnedInExplore).length;

  const displayedPosts = useMemo(() => {
    const base =
      tab === 'pinned'
        ? state.posts.filter((p) => p.pinnedInExplore)
        : tab === 'reported'
        ? state.posts.filter(
            (post) =>
              (post.reportCount ?? 0) > 0 || state.cases.some((moderationCase) => moderationCase.postId === post.id)
          )
        : state.posts;
    if (!q) return base;
    return base.filter(
      (p) =>
        p.content.toLowerCase().includes(q) ||
        p.authorName.toLowerCase().includes(q) ||
        p.city.toLowerCase().includes(q) ||
        p.hashtags.some((t) => t.toLowerCase().includes(q))
    );
  }, [state.posts, state.cases, tab, q]);

  const displayedCases = useMemo(() => {
    if (!q) return state.cases;
    return state.cases.filter(
      (cs) =>
        cs.title.toLowerCase().includes(q) ||
        cs.caseCode.toLowerCase().includes(q) ||
        cs.accusedHandle.toLowerCase().includes(q)
    );
  }, [state.cases, q]);

  return (
    <AdminLayout
      store={store}
      title="میدان یار • مرکز فرماندهی"
      subtitle="پست‌ها، کاوش و نظارت محتوا"
    >
      {/* KPIs */}
      <section className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
        <div className="calm-card p-4">
          <div className="text-[12px] text-[#64736C] font-semibold">کل پست‌ها</div>
          <div className="text-2xl font-extrabold tabular-nums mt-1">
            {formatPersianNumber(state.posts.length)}
          </div>
        </div>
        <div className="calm-card p-4">
          <div className="text-[12px] text-[#005437] font-semibold">سنجاق‌شده در کاوش</div>
          <div className="text-2xl font-extrabold text-[#006B47] tabular-nums mt-1">
            {formatPersianNumber(pinnedCount)}
          </div>
        </div>
        <div className="calm-card p-4 border-[#EBCED3]">
          <div className="text-[12px] text-[#8C2D3D] font-semibold">گزارش‌های باز</div>
          <div className="text-2xl font-extrabold text-[#8C2D3D] tabular-nums mt-1">
            {formatPersianNumber(openCases.length)}
          </div>
        </div>
      </section>

      {/* Featured Posts Grid */}
      <section className="calm-card p-5 space-y-4">
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <h2 className="text-[16px] font-extrabold text-[#111815]">
            مدیریت پست‌های منتخب و صف نظارت
          </h2>
          <div className="flex items-center gap-1.5">
            {[
              { id: 'all', label: 'همه پست‌ها' },
              { id: 'pinned', label: 'سنجاق‌شده در کاوش' },
              { id: 'reported', label: `گزارش‌شده (${formatPersianNumber(openCases.length)})` },
            ].map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id as typeof tab)}
                className={`calm-control px-3 py-1.5 text-[12px] font-semibold cursor-pointer ${
                  tab === t.id
                    ? 'bg-[#E1F2E9] text-[#005437] border-[#A8D5BE]'
                    : 'bg-white text-[#43504A]'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>

        {displayedPosts.length > 0 && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {displayedPosts.map((post) => (
              <article
                key={post.id}
                className="rounded-xl bg-[#F7FAF8] border border-[#DEE5E0] p-4 flex flex-col gap-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-[14px] font-bold text-[#111815] truncate">{post.city}</h3>
                  <CalmBadge tone={post.pinnedInExplore ? 'emerald' : 'neutral'}>
                    {post.pinnedInExplore ? 'سنجاق‌شده' : 'منتشرشده'}
                  </CalmBadge>
                </div>

                {post.imageUrl && (
                  <MediaImage
                    src={post.imageUrl}
                    alt={post.city}
                    className="w-full h-44 object-cover rounded-lg border border-[#DEE5E0]"
                  />
                )}

                <div className="text-[12px] text-[#64736C] tabular-nums">
                  انتشار توسط {post.authorName} • {formatPersianNumber(post.likes)} پسند • {formatPersianNumber(post.commentsCount)} دیدگاه
                </div>

                <div className="flex items-center gap-2">
                  <CalmButton
                    variant={post.pinnedInExplore ? 'secondary' : 'primary'}
                    size="sm"
                    className="flex-1"
                    onClick={() => togglePostPinExplore(post.id)}
                  >
                    {post.pinnedInExplore ? 'لغو سنجاق' : 'سنجاق در کاوش'}
                  </CalmButton>
                  <CalmButton
                    variant="danger"
                    size="sm"
                    onClick={() => deletePost(post.id)}
                  >
                    حذف
                  </CalmButton>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      {/* Reports Queue */}
      <section className="calm-card p-5 border-[#EBCED3] space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="text-[15.5px] font-extrabold text-[#111815]">
              صف گزارش‌های محتوا و دیدگاه‌های مشکوک
            </h2>
            <p className="text-[12px] text-[#64736C]">
              موارد گزارش‌شده توسط کاربران برای بررسی ناظر
            </p>
          </div>
          <CalmBadge tone="danger">{formatPersianNumber(openCases.length)} گزارش باز</CalmBadge>
        </div>

        <div className="space-y-3">
          {displayedCases.map((cs) => (
            <div
              key={cs.id}
              className="p-4 rounded-xl bg-[#FBF7F8] border border-[#EBCED3] flex flex-col sm:flex-row sm:items-center justify-between gap-3"
            >
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-[13.5px] font-bold text-[#111815]">{cs.title}</span>
                  <CalmBadge tone={cs.status === 'pending' ? 'danger' : 'emerald'}>
                    {cs.status === 'pending' ? 'در انتظار تصمیم' : 'مختومه'}
                  </CalmBadge>
                </div>
                <div className="text-[12px] text-[#64736C] mt-1">
                  گزارش‌شده توسط {formatPersianNumber(cs.reportCount)} کاربر • کاربر فرستنده:{' '}
                  <span dir="ltr" className="inline-block font-semibold">
                    {cs.accusedHandle}
                  </span>{' '}
                  •{' '}
                  <span dir="ltr" className="inline-block">
                    {cs.caseCode}
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0 flex-wrap">
                <CalmButton
                  variant="primary"
                  size="sm"
                  onClick={() => navigate('admin-case-review', { caseId: cs.id })}
                >
                  بررسی پرونده
                </CalmButton>
                {cs.status === 'pending' && (
                  <>
                    <CalmButton
                      variant="danger"
                      size="sm"
                      onClick={() => submitCaseVerdict(cs.id, 'delete_warn', 'حذف سریع از صف نظارت')}
                    >
                      حذف و اخطار
                    </CalmButton>
                    <CalmButton
                      variant="secondary"
                      size="sm"
                      onClick={() => submitCaseVerdict(cs.id, 'dismiss', 'نادیده‌گرفتن از صف نظارت')}
                    >
                      نادیده‌گرفتن
                    </CalmButton>
                  </>
                )}
              </div>
            </div>
          ))}
        </div>
      </section>
    </AdminLayout>
  );
};
