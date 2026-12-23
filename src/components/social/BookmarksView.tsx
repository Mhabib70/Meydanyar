import React from 'react';
import { Bookmark, Home } from 'lucide-react';
import type { HamnavaStore } from '../../store/useHamnavaStore';
import { formatPersianNumber } from '../../utils/hamnavaLogic';
import { CalmButton } from '../ui/CalmKit';
import { PostCard } from './PostCard';

export const BookmarksView: React.FC<{ store: HamnavaStore }> = ({ store }) => {
  const { state, navigate } = store;
  const savedPosts = state.posts.filter((p) => p.bookmarkedByMe);

  return (
    <div className="max-w-3xl mx-auto space-y-5">
      <section className="calm-card p-5 flex items-center justify-between gap-3 flex-wrap">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-xl bg-[#E1F2E9] border border-[#A8D5BE] text-[#006B47] flex items-center justify-center shrink-0">
            <Bookmark className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-lg font-extrabold text-[#111815]">نشان‌شده‌ها</h1>
            <p className="text-[12.5px] text-[#64736C]">
              گزارش‌ها و تصاویری که برای مطالعه بعدی ذخیره کرده‌اید
            </p>
          </div>
        </div>
        <span className="text-[12.5px] font-bold text-[#005437] tabular-nums">
          {formatPersianNumber(savedPosts.length)} پست ذخیره‌شده
        </span>
      </section>

      {savedPosts.length === 0 ? (
        <section className="calm-card p-10 text-center space-y-3">
          <div className="w-14 h-14 rounded-2xl bg-[#F1F5F2] text-[#64736C] flex items-center justify-center mx-auto">
            <Bookmark className="w-6 h-6" />
          </div>
          <h2 className="text-[15px] font-bold text-[#111815]">
            هنوز پستی را نشان نکرده‌اید
          </h2>
          <p className="text-[13px] text-[#64736C] max-w-sm mx-auto leading-relaxed">
            روی آیکون نشانک در پایین هر پست بزنید تا برای دسترسی سریع همیشه در این بخش ذخیره شود.
          </p>
          <CalmButton variant="primary" size="md" onClick={() => navigate('timeline')}>
            <Home className="w-4 h-4" />
            <span>بازگشت به صفحه خانه</span>
          </CalmButton>
        </section>
      ) : (
        <div className="space-y-4">
          {savedPosts.map((post) => (
            <PostCard key={post.id} post={post} store={store} />
          ))}
        </div>
      )}
    </div>
  );
};
