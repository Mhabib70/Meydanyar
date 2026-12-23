import React, { useState } from 'react';
import {
  Bell,
  Bookmark,
  Home,
  LogOut,
  MessageSquare,
  Moon,
  PlusSquare,
  Search,
  ShieldCheck,
  Sun,
  Trophy,
  User,
  Users,
  X,
} from 'lucide-react';
import type { HamnavaStore } from '../../store/useHamnavaStore';
import type { AppRoute } from '../../types/hamnava';
import { toPersianDigits } from '../../utils/hamnavaLogic';
import { BrandLogo, CalmButton, FramedAvatar } from '../ui/CalmKit';
import { PWAInstallButton } from '../ui/PWAWidgets';

interface SocialLayoutProps {
  store: HamnavaStore;
  children: React.ReactNode;
}

export const SocialLayout: React.FC<SocialLayoutProps> = ({ store, children }) => {
  const {
    route,
    navigate,
    state,
    globalSearch,
    setGlobalSearch,
    theme,
    toggleTheme,
    logout,
  } = store;
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);

  const unreadNotifs = state.notifications.filter((n) => !n.read).length;
  const unreadMsgs = state.conversations.reduce((acc, c) => acc + c.unreadCount, 0);

  const desktopNavItems: { id: AppRoute; label: string; icon: React.ReactNode; badge?: number }[] = [
    { id: 'timeline', label: 'خانه', icon: <Home className="w-4 h-4" /> },
    { id: 'friends', label: 'گروه‌ها', icon: <Users className="w-4 h-4" /> },
    { id: 'create-post', label: 'پست جدید', icon: <PlusSquare className="w-4 h-4" /> },
    { id: 'contests', label: 'مسابقات', icon: <Trophy className="w-4 h-4" /> },
    { id: 'messages', label: 'پیام‌ها', icon: <MessageSquare className="w-4 h-4" />, badge: unreadMsgs },
  ];

  const mobileNavItems: { id: AppRoute; label: string; icon: React.ReactNode }[] = [
    { id: 'timeline', label: 'خانه', icon: <Home className="w-5 h-5" /> },
    { id: 'friends', label: 'گروه‌ها', icon: <Users className="w-5 h-5" /> },
    { id: 'create-post', label: 'پست جدید', icon: <PlusSquare className="w-5 h-5" /> },
    { id: 'contests', label: 'مسابقات', icon: <Trophy className="w-5 h-5" /> },
    { id: 'messages', label: 'پیام‌ها', icon: <MessageSquare className="w-5 h-5" /> },
  ];

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (globalSearch.trim()) {
      navigate('timeline');
      setMobileSearchOpen(false);
    }
  };

  const isFullChat = route === 'group-detail';

  return (
    <div
      className={`relative bg-[#F7F9F8] dark:bg-[#000000] text-[#111815] flex flex-col ${
        isFullChat ? 'h-[100dvh] overflow-hidden' : 'min-h-screen'
      }`}
    >
      {/* Ambient Iranian Flag Neon Halo on Page Margins */}
      <div className="iran-flag-aura" aria-hidden="true" />
      <div className="iran-flag-edge-right" aria-hidden="true" />
      <div className="iran-flag-edge-left" aria-hidden="true" />

      {/* Desktop Sticky Top Bar (hidden on mobile during full-screen group chat) */}
      <header
        className={`${
          isFullChat ? 'hidden lg:block' : 'sticky top-0'
        } z-40 shrink-0 bg-white/90 backdrop-blur-md border-b border-[#DEE5E0]`}
      >
        <div className="max-w-[1280px] mx-auto px-4 lg:px-6 h-16 flex items-center justify-between gap-4">
          {/* Zone 1: Brand + Search */}
          <div className="flex items-center gap-4 min-w-0 flex-1 lg:flex-initial">
            <button
              type="button"
              onClick={() => navigate('timeline')}
              aria-label="صفحه اصلی میدان یار"
              className="cursor-pointer shrink-0"
            >
              <BrandLogo />
            </button>

            <form
              onSubmit={handleSearchSubmit}
              className="hidden md:flex items-center relative w-64 lg:w-72"
            >
              <Search className="w-4 h-4 text-[#64736C] absolute right-3 pointer-events-none" />
              <input
                type="search"
                value={globalSearch}
                onChange={(e) => setGlobalSearch(e.target.value)}
                placeholder="جستجو در میدان یار..."
                aria-label="جستجو در میدان یار"
                className="calm-input w-full h-9 pr-9 pl-3 text-[13px] placeholder:text-[#7E8C85]"
              />
            </form>
          </div>

          {/* Zone 2: Primary Desktop Navigation */}
          <nav aria-label="ناوبری اصلی" className="hidden lg:flex items-center gap-1.5">
            {desktopNavItems.map((item) => {
              const active =
                route === item.id ||
                (item.id === 'timeline' && route === 'post-detail') ||
                (item.id === 'friends' && route === 'group-detail');
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => navigate(item.id)}
                  className={`relative calm-control inline-flex items-center gap-2 px-3.5 h-9 text-[13px] font-semibold whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? 'bg-[#E1F2E9] text-[#005437] border-[#A8D5BE]'
                      : 'bg-white text-[#43504A] border-[#E0E7E2] hover:bg-[#F4F7F5] hover:text-[#111815]'
                  }`}
                >
                  {item.icon}
                  <span>{item.label}</span>
                  {item.badge && item.badge > 0 ? (
                    <span className="inline-flex items-center justify-center min-w-[18px] h-[18px] px-1 rounded-[5px] bg-[#006B47] text-white text-[10px] tabular-nums">
                      {toPersianDigits(item.badge)}
                    </span>
                  ) : null}
                </button>
              );
            })}

            <button
              type="button"
              onClick={() => navigate('bookmarks')}
              aria-label="نشان‌شده‌ها"
              title="نشان‌شده‌ها"
              className={`relative calm-control inline-flex items-center justify-center w-9 h-9 cursor-pointer ${
                route === 'bookmarks'
                  ? 'bg-[#E1F2E9] text-[#005437] border-[#A8D5BE]'
                  : 'bg-white text-[#43504A] border-[#E0E7E2] hover:bg-[#F4F7F5]'
              }`}
            >
              <Bookmark className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={() => navigate('notifications')}
              aria-label="اعلان‌ها"
              className={`relative calm-control inline-flex items-center justify-center w-9 h-9 cursor-pointer ${
                route === 'notifications'
                  ? 'bg-[#E1F2E9] text-[#005437] border-[#A8D5BE]'
                  : 'bg-white text-[#43504A] border-[#E0E7E2] hover:bg-[#F4F7F5]'
              }`}
            >
              <Bell className="w-4 h-4" />
              {unreadNotifs > 0 && (
                <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-[#8C2D3D]" />
              )}
            </button>
          </nav>

          {/* Zone 3: Actions & Profile */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setMobileSearchOpen((v) => !v)}
              aria-label="جستجو"
              className="md:hidden calm-control w-9 h-9 flex items-center justify-center bg-white text-[#111815] cursor-pointer"
            >
              <Search className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={() => navigate('notifications')}
              aria-label="اعلان‌ها"
              className={`lg:hidden relative calm-control w-9 h-9 flex items-center justify-center cursor-pointer ${
                route === 'notifications'
                  ? 'bg-[#E1F2E9] text-[#005437] border-[#A8D5BE]'
                  : 'bg-white text-[#111815]'
              }`}
            >
              <Bell className="w-4 h-4" />
              {unreadNotifs > 0 && (
                <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-[#8C2D3D]" />
              )}
            </button>

            <PWAInstallButton compact />

            <button
              type="button"
              onClick={toggleTheme}
              aria-label={theme === 'dark' ? 'حالت روشن' : 'حالت تاریک'}
              title={theme === 'dark' ? 'حالت روشن' : 'حالت تاریک'}
              className="calm-control w-9 h-9 flex items-center justify-center bg-white text-[#43504A] hover:text-[#111815] cursor-pointer"
            >
              {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>

            {state.isAuthenticated && (state.isAdmin || state.currentUser.phone === '09105912852' || state.currentUser.role === 'super_admin' || state.currentUser.role === 'moderator') && (
              <CalmButton
                variant="soft"
                size="sm"
                onClick={() => navigate('admin-dashboard')}
                className="inline-flex"
                aria-label="پنل مدیریت وب‌اپ"
              >
                <ShieldCheck className="w-4 h-4" />
                <span className="hidden sm:inline">مدیریت</span>
              </CalmButton>
            )}

            <button
              type="button"
              onClick={() => navigate('profile')}
              className="hidden sm:inline-flex items-center gap-2 pr-1 cursor-pointer group"
              aria-label="مشاهده پروفایل من"
            >
              <span className="text-[13px] font-semibold text-[#111815] group-hover:text-[#006B47] hidden xl:inline whitespace-nowrap">
                {state.isAuthenticated ? state.currentUser.name : 'مهمان'}
              </span>
              <FramedAvatar
                src={state.currentUser.avatarUrl}
                initials={state.currentUser.avatarInitials}
                tint={state.currentUser.avatarTint}
                alt={state.currentUser.name}
                isOnline={state.isAuthenticated}
                size="sm"
              />
            </button>

            {state.isAuthenticated ? (
              <button
                type="button"
                onClick={logout}
                title="خروج از حساب"
                aria-label="خروج از حساب"
                className="hidden md:inline-flex calm-control px-2.5 h-8 items-center gap-1 text-[11px] font-semibold text-[#8C2D3D] bg-white hover:bg-[#F9ECEE] cursor-pointer whitespace-nowrap"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>خروج</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => navigate('auth')}
                className="hidden md:inline-flex calm-control px-3 h-8 items-center text-[11.5px] font-bold text-white bg-[#006B47] border-[#005638] hover:bg-[#005638] cursor-pointer whitespace-nowrap"
              >
                ورود / ثبت‌نام
              </button>
            )}

            <button
              type="button"
              onClick={() => navigate('profile')}
              className="sm:hidden cursor-pointer"
              aria-label="پروفایل"
            >
              <FramedAvatar
                src={state.currentUser.avatarUrl}
                initials={state.currentUser.avatarInitials}
                tint={state.currentUser.avatarTint}
                alt={state.currentUser.name}
                isOnline={state.currentUser.isOnline}
                size="sm"
              />
            </button>
          </div>
        </div>

        {/* Mobile expandable search */}
        {mobileSearchOpen && (
          <div className="md:hidden px-4 pb-3 border-t border-[#EDF2EE] pt-2.5 bg-white">
            <form onSubmit={handleSearchSubmit} className="flex items-center gap-2">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-[#64736C] absolute right-3 top-2.5 pointer-events-none" />
                <input
                  type="search"
                  autoFocus
                  value={globalSearch}
                  onChange={(e) => setGlobalSearch(e.target.value)}
                  placeholder="جستجوی موضوعات و هشتگ‌ها..."
                  className="calm-input w-full h-9 pr-9 pl-3 text-[13px]"
                />
              </div>
              <button
                type="button"
                onClick={() => setMobileSearchOpen(false)}
                aria-label="بستن جستجو"
                className="calm-control w-9 h-9 flex items-center justify-center bg-white"
              >
                <X className="w-4 h-4" />
              </button>
            </form>
          </div>
        )}
      </header>

      {/* Main Content */}
      <main
        className={
          isFullChat
            ? 'relative z-10 flex-1 min-h-0 w-full max-w-[1120px] mx-auto lg:px-4 lg:py-3 flex flex-col overflow-hidden'
            : 'relative z-10 flex-1 w-full max-w-[1280px] mx-auto px-3 sm:px-4 lg:px-6 pt-4 pb-24 lg:pb-10'
        }
      >
        {children}
      </main>

      {/* Mobile Fixed Bottom Navigation (hidden in full-screen group chat like Telegram) */}
      {!isFullChat && (
        <nav
          aria-label="ناوبری پایین موبایل"
          className="lg:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md border-t border-[#DEE5E0] h-16 px-2"
        >
        <div className="grid grid-cols-5 h-full items-center gap-1 max-w-md mx-auto">
          {mobileNavItems.map((item) => {
            const active = route === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => navigate(item.id)}
                className={`flex flex-col items-center justify-center h-12 rounded-lg transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#E1F2E9] text-[#005437] border border-[#A8D5BE]'
                    : 'text-[#43504A] hover:bg-[#F4F7F5]'
                }`}
              >
                {item.icon}
                <span className="text-[10px] font-semibold mt-0.5 whitespace-nowrap">
                  {item.label}
                </span>
              </button>
            );
          })}
        </div>
      </nav>
      )}
    </div>
  );
};
