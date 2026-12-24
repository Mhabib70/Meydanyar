import React from 'react';
import {
  ArrowRight,
  Bell,
  FileWarning,
  LayoutDashboard,
  MessageSquareText,
  Moon,
  Search,
  Settings,
  Shield,
  Sun,
  Trophy,
  Users,
} from 'lucide-react';
import type { HamnavaStore } from '../../store/useHamnavaStore';
import type { AppRoute } from '../../types/hamnava';
import { formatPersianNumber, toPersianDigits } from '../../utils/hamnavaLogic';
import { CalmBadge, CalmButton, FramedAvatar } from '../ui/CalmKit';

interface AdminLayoutProps {
  store: HamnavaStore;
  title: React.ReactNode;
  subtitle: string;
  headerRight?: React.ReactNode;
  children: React.ReactNode;
}

export const AdminLayout: React.FC<AdminLayoutProps> = ({
  store,
  title,
  subtitle,
  headerRight,
  children,
}) => {
  const { route, navigate, state, adminSearch, setAdminSearch, theme, toggleTheme } = store;
  const pendingCases = state.cases.filter((c) => c.status === 'pending');
  const openCases = pendingCases.length;
  const trendingTags = Object.entries(
    state.posts.reduce<Record<string, number>>((accumulator, post) => {
      post.hashtags.forEach((tag) => {
        accumulator[tag] = (accumulator[tag] ?? 0) + 1;
      });
      return accumulator;
    }, {})
  )
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3);

  const sidebarLinks: { id: AppRoute; label: string; shortLabel: string; icon: React.ReactNode; badge?: number }[] = [
    { id: 'admin-dashboard', label: 'داشبورد کلان وب‌اپ', shortLabel: 'داشبورد', icon: <LayoutDashboard className="w-4 h-4" /> },
    { id: 'admin-users', label: 'مدیریت کاربران و نقش‌ها', shortLabel: 'کاربران', icon: <Users className="w-4 h-4" /> },
    {
      id: 'admin-posts',
      label: 'پست‌ها، کاوش و نظارت',
      shortLabel: 'محتوا',
      icon: <FileWarning className="w-4 h-4" />,
      badge: openCases > 0 ? openCases : undefined,
    },
    { id: 'admin-groups', label: 'گروه‌ها، تجمعات و پیام‌ها', shortLabel: 'گروه‌ها', icon: <MessageSquareText className="w-4 h-4" /> },
    { id: 'admin-contests', label: 'قرعه‌کشی و مسابقات', shortLabel: 'مسابقات', icon: <Trophy className="w-4 h-4" /> },
    { id: 'admin-settings', label: 'تنظیمات کلان و امنیت', shortLabel: 'سیستم', icon: <Settings className="w-4 h-4" /> },
  ];

  const mobileLinks = sidebarLinks;

  return (
    <div className="min-h-screen bg-[#F4F7F5] text-[#111815] flex flex-col">
      {/* Top Command Bar */}
      <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-md border-b border-[#DEE5E0]">
        <div className="max-w-[1360px] mx-auto px-4 lg:px-6 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-lg bg-[#006B47] text-white flex items-center justify-center shrink-0">
              <Shield className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="text-[15px] font-extrabold text-[#111815] truncate">
                {title}
              </div>
              <div className="text-[11px] font-medium text-[#64736C] truncate">
                {subtitle}
              </div>
            </div>
          </div>

          <div className="hidden lg:flex items-center gap-3 flex-1 max-w-md mx-4">
            <div className="relative w-full">
              <Search className="w-4 h-4 text-[#64736C] absolute right-3 top-2.5 pointer-events-none" />
              <input
                type="search"
                value={adminSearch}
                onChange={(e) => setAdminSearch(e.target.value)}
                placeholder="جستجو در کاربران، پست‌ها، گروه‌ها یا پرونده‌ها..."
                aria-label="جستجو در پنل مدیریت"
                className="calm-input w-full h-9 pr-9 pl-3 text-[13px]"
              />
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {headerRight}
            {openCases > 0 && (
              <button
                type="button"
                onClick={() => {
                  const firstCase = pendingCases[0];
                  if (firstCase) navigate('admin-case-review', { caseId: firstCase.id });
                }}
                className="hidden sm:inline-flex"
              >
                <CalmBadge tone="danger">
                  {toPersianDigits(openCases)} گزارش در انتظار بررسی
                </CalmBadge>
              </button>
            )}
            <CalmButton
              variant="secondary"
              size="sm"
              onClick={() => navigate('timeline')}
              aria-label="بازگشت به شبکه اجتماعی"
            >
              <ArrowRight className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">نمای کاربری</span>
            </CalmButton>
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={theme === 'dark' ? 'حالت روشن' : 'حالت تاریک'}
              className="calm-control w-9 h-9 flex items-center justify-center bg-white text-[#43504A] cursor-pointer"
            >
              {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
            <button
              type="button"
              onClick={() => navigate('admin-settings')}
              aria-label="هشدارهای سیستم"
              className="hidden md:flex relative calm-control w-9 h-9 items-center justify-center bg-white text-[#43504A] cursor-pointer"
            >
              <Bell className="w-4 h-4" />
              {openCases > 0 && (
                <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-[#8C2D3D]" />
              )}
            </button>
            <div className="hidden md:flex items-center gap-2 pr-1">
              <div className="text-left leading-tight hidden xl:block">
                <div className="text-[12px] font-bold text-[#111815]">
                  {state.currentUser.name}
                </div>
                <div className="text-[10px] font-medium text-[#64736C]">
                  سوپرادمین کل سیستم
                </div>
              </div>
              <FramedAvatar
                src={state.currentUser.avatarUrl}
                initials={state.currentUser.avatarInitials}
                tint={state.currentUser.avatarTint}
                alt={state.currentUser.name}
                isOnline={true}
                size="sm"
              />
            </div>
          </div>
        </div>
      </header>

      {/* Main 12-Col Command Center Grid */}
      <div className="flex-1 w-full max-w-[1360px] mx-auto px-3 sm:px-4 lg:px-6 pt-4 pb-24 lg:pb-10 grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Desktop Sidebar (3 cols) */}
        <aside className="hidden lg:flex lg:col-span-3 flex-col gap-4 sticky top-20">
          <nav aria-label="منوی ماژول‌های مدیریت" className="calm-card p-3 flex flex-col gap-1">
            {sidebarLinks.map((link) => {
              const active =
                route === link.id ||
                (link.id === 'admin-posts' && route === 'admin-case-review');
              return (
                <button
                  key={link.id}
                  type="button"
                  onClick={() => navigate(link.id)}
                  className={`w-full flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-lg text-[13px] font-semibold transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#E1F2E9] text-[#005437] border border-[#A8D5BE]'
                      : 'text-[#43504A] hover:bg-[#F4F7F5] border border-transparent'
                  }`}
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    {link.icon}
                    <span className="truncate">{link.label}</span>
                  </span>
                  {link.badge ? (
                    <span className="inline-flex items-center justify-center min-w-[20px] h-5 px-1.5 rounded-[5px] bg-[#F9ECEE] border border-[#EBCED3] text-[#8C2D3D] text-[11px] font-bold tabular-nums">
                      {toPersianDigits(link.badge)}
                    </span>
                  ) : null}
                </button>
              );
            })}
          </nav>

          <div className="calm-card p-4">
            <div className="flex items-center justify-between mb-3">
              <span className="text-[13px] font-bold text-[#111815]">
                هشدارها و هشتگ‌های داغ
              </span>
            </div>
            <div className="space-y-2.5 text-[12px]">
              {trendingTags.map(([tag, count]) => (
                <div key={tag} className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-[#006B47] truncate">#{tag}</span>
                  <span className="text-[#64736C] tabular-nums">{formatPersianNumber(count)}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="calm-card p-4 bg-[#F8FAF8]">
            <div className="text-[12px] font-bold text-[#111815] mb-1">
              بازدید نسخه کاربری
            </div>
            <p className="text-[11px] text-[#64736C] leading-relaxed mb-3">
              تغییرات سنجاق پست، نتایج قرعه‌کشی و احکام ناظر بلافاصله در بخش کاربری اعمال می‌شوند.
            </p>
            <CalmButton
              variant="soft"
              size="sm"
              className="w-full"
              onClick={() => navigate('contests')}
            >
              مشاهده صفحه مسابقات کاربران
            </CalmButton>
          </div>
        </aside>

        {/* Main Panel (9 cols) */}
        <main className="lg:col-span-9 min-w-0 flex flex-col gap-5">
          {children}
        </main>
      </div>

      {/* Mobile Fixed Admin Bottom Nav (All 6 modules accessible!) */}
      <nav
        aria-label="ناوبری پایین پنل مدیریت"
        className="lg:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md border-t border-[#DEE5E0] h-16 px-1.5"
      >
        <div className="grid grid-cols-6 h-full items-center gap-0.5 max-w-lg mx-auto">
          {mobileLinks.map((link) => {
            const active =
              route === link.id ||
              (link.id === 'admin-posts' && route === 'admin-case-review');
            return (
              <button
                key={link.id}
                type="button"
                onClick={() => navigate(link.id)}
                className={`flex flex-col items-center justify-center h-12 rounded-lg transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#E1F2E9] text-[#005437] border border-[#A8D5BE]'
                    : 'text-[#43504A]'
                }`}
              >
                {link.icon}
                <span className="text-[9.5px] font-semibold mt-0.5 whitespace-nowrap">
                  {link.shortLabel}
                </span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
};
