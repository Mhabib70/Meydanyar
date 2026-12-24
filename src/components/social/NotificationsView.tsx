import React, { useEffect, useMemo, useState } from 'react';
import {
  AtSign,
  Bell,
  CheckCheck,
  Heart,
  MailOpen,
  UserPlus,
} from 'lucide-react';
import type { HamnavaStore } from '../../store/useHamnavaStore';
import { apiRequest } from '../../utils/apiClient';
import { formatPersianNumber } from '../../utils/hamnavaLogic';
import {
  CalmBadge,
  CalmButton,
  CalmSwitch,
  FramedAvatar,
  MediaImage,
} from '../ui/CalmKit';

const pushKeyToUint8Array = (value: string): ArrayBuffer => {
  const base64 = value.replace(/-/g, '+').replace(/_/g, '/');
  const padded = base64.padEnd(base64.length + ((4 - (base64.length % 4)) % 4), '=');
  const raw = window.atob(padded);
  const bytes = new Uint8Array(raw.length);
  for (let index = 0; index < raw.length; index += 1) bytes[index] = raw.charCodeAt(index);
  return bytes.buffer as ArrayBuffer;
};

export const NotificationsView: React.FC<{ store: HamnavaStore }> = ({ store }) => {
  const {
    state,
    navigate,
    markAllNotificationsRead,
    markNotificationRead,
    actOnNotification,
    togglePrivacySetting,
    toggleFollowUser,
    pushToast,
  } = store;

  const [filter, setFilter] = useState<'all' | 'unread' | 'mentions' | 'follows' | 'likes'>('all');
  const [notificationPermission, setNotificationPermission] = useState<NotificationPermission | 'unsupported'>(() =>
    typeof Notification === 'undefined' ? 'unsupported' : Notification.permission
  );
  const [pushConfigured, setPushConfigured] = useState(false);
  const [pushSubscribed, setPushSubscribed] = useState(false);
  const [pushBusy, setPushBusy] = useState(false);

  useEffect(() => {
    let active = true;
    apiRequest<{ configured: boolean }>('/api/push/config')
      .then((config) => {
        if (active) setPushConfigured(config.configured);
      })
      .catch(() => undefined);
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.ready
        .then((registration) => registration.pushManager.getSubscription())
        .then((subscription) => {
          if (active) setPushSubscribed(Boolean(subscription));
        })
        .catch(() => undefined);
    }
    return () => {
      active = false;
    };
  }, []);

  const handlePushToggle = async () => {
    if (!pushConfigured) {
      pushToast('Web Push با VAPID در سرور تنظیم نشده است.', 'info');
      return;
    }
    setPushBusy(true);
    try {
      const registration = await navigator.serviceWorker.ready;
      if (pushSubscribed) {
        const subscription = await registration.pushManager.getSubscription();
        if (subscription) {
          await apiRequest('/api/push/subscriptions', {
            method: 'DELETE',
            body: JSON.stringify({ endpoint: subscription.endpoint }),
          });
          await subscription.unsubscribe();
        }
        setPushSubscribed(false);
        pushToast('اشتراک Push مرورگر لغو شد.', 'info');
        return;
      }
      const permission = Notification.permission === 'granted'
        ? 'granted'
        : await Notification.requestPermission();
      setNotificationPermission(permission);
      if (permission !== 'granted') throw new Error('دسترسی اعلان مرورگر داده نشد.');
      const config = await apiRequest<{ configured: boolean; publicKey: string | null }>('/api/push/config');
      if (!config.configured || !config.publicKey) throw new Error('کلید VAPID در دسترس نیست.');
      const subscription = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: pushKeyToUint8Array(config.publicKey),
      });
      await apiRequest('/api/push/subscriptions', {
        method: 'POST',
        body: JSON.stringify({ subscription: subscription.toJSON() }),
      });
      setPushSubscribed(true);
      pushToast('اشتراک Web Push با موفقیت ثبت شد.');
    } catch (error) {
      pushToast((error as Error).message || 'ثبت اشتراک Push انجام نشد.', 'error');
    } finally {
      setPushBusy(false);
    }
  };

  const handleBrowserNotifications = async () => {
    if (typeof Notification === 'undefined') {
      pushToast('این مرورگر از اعلان‌های سیستمی پشتیبانی نمی‌کند.', 'info');
      return;
    }
    if (Notification.permission === 'granted') {
      await togglePrivacySetting('browserNotifications', !state.privacySettings.browserNotifications);
      return;
    }
    const permission = await Notification.requestPermission();
    setNotificationPermission(permission);
    if (permission === 'granted') {
      await togglePrivacySetting('browserNotifications', true);
      pushToast('اعلان‌های مرورگر هنگام باز بودن میدان‌یار فعال شد.');
    } else {
      pushToast('دسترسی اعلان مرورگر داده نشد.', 'info');
    }
  };

  const unreadCount = state.notifications.filter((n) => !n.read).length;

  const filtered = useMemo(() => {
    return state.notifications.filter((n) => {
      if (filter === 'unread') return !n.read;
      if (filter === 'mentions') return n.type === 'comment' || n.type === 'mention';
      if (filter === 'follows') return n.type === 'follow' || n.type === 'invite';
      if (filter === 'likes') return n.type === 'like' || n.type === 'event';
      return true;
    });
  }, [state.notifications, filter]);

  const todayItems = filtered.filter((n) => n.group === 'today');
  const earlierItems = filtered.filter((n) => n.group === 'earlier');

  const navItems = [
    { id: 'all', label: 'همه اعلان‌ها', count: state.notifications.length, icon: <Bell className="w-4 h-4" /> },
    { id: 'unread', label: 'خوانده‌نشده', count: unreadCount, icon: <MailOpen className="w-4 h-4" /> },
    { id: 'mentions', label: 'دیدگاه‌ها و اشاره', count: state.notifications.filter((n) => n.type === 'comment' || n.type === 'mention').length, icon: <AtSign className="w-4 h-4" /> },
    { id: 'follows', label: 'دنبال‌کنندگان و دعوت', count: state.notifications.filter((n) => n.type === 'follow' || n.type === 'invite').length, icon: <UserPlus className="w-4 h-4" /> },
    { id: 'likes', label: 'پسندیدن‌ها و رویداد', count: state.notifications.filter((n) => n.type === 'like' || n.type === 'event').length, icon: <Heart className="w-4 h-4" /> },
  ] as const;

  const notificationStats = [
    { label: 'خوانده‌نشده', value: unreadCount },
    { label: 'دیدگاه و اشاره', value: state.notifications.filter((n) => n.type === 'comment' || n.type === 'mention').length },
    { label: 'دنبال‌کننده و دعوت', value: state.notifications.filter((n) => n.type === 'follow' || n.type === 'invite').length },
    { label: 'پسندیدن و رویداد', value: state.notifications.filter((n) => n.type === 'like' || n.type === 'event').length },
  ];

  const renderItem = (n: typeof state.notifications[number]) => (
    <div
      key={n.id}
      onClick={() => markNotificationRead(n.id)}
      className={`p-3.5 sm:p-4 rounded-xl border transition-colors cursor-pointer ${
        !n.read
          ? 'bg-[#F2FAF5] border-[#BBDCCB]'
          : 'bg-white border-[#E5ECE7] hover:bg-[#F9FBFA]'
      }`}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-3 min-w-0 flex-1">
          <FramedAvatar
            src={n.actorAvatarUrl}
            initials={n.actorInitials}
            tint={n.actorTint}
            alt={n.actorName}
            isOnline={n.actorOnline}
            size="md"
          />
          <div className="min-w-0 flex-1">
            <p className="text-[13.5px] leading-relaxed text-[#2D3833]">
              <strong className="text-[#111815] font-bold">{n.actorName}</strong> {n.text}
            </p>
            {n.excerpt && (
              <div className="mt-2 px-3 py-2 rounded-lg bg-white border border-[#E0E7E2] text-[12.5px] text-[#43504A]">
                {n.excerpt}
              </div>
            )}
            <div className="mt-1.5 flex items-center gap-3">
              <span className="text-[11.5px] text-[#64736C]">{n.createdAt}</span>
              {n.targetPostId && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    navigate('post-detail', { postId: n.targetPostId });
                  }}
                  className="text-[11.5px] font-semibold text-[#006B47] hover:underline cursor-pointer"
                >
                  مشاهده پست
                </button>
              )}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {n.previewImageUrl && (
            <MediaImage
              src={n.previewImageUrl}
              alt=""
              className="w-12 h-12 rounded-lg object-cover border border-[#DEE5E0] hidden sm:block"
            />
          )}
          {n.type === 'follow' && !n.actionTaken && (
            <CalmButton
              variant="primary"
              size="sm"
              onClick={(e) => {
                e.stopPropagation();
                actOnNotification(n.id, 'followed');
              }}
            >
              دنبال کردن
            </CalmButton>
          )}
          {n.type === 'follow' && n.actionTaken === 'followed' && (
            <CalmBadge tone="emerald">دنبال‌شده</CalmBadge>
          )}
          {n.type === 'invite' && !n.actionTaken && (
            <div className="flex items-center gap-1.5">
              <CalmButton
                variant="primary"
                size="sm"
                onClick={(e) => {
                  e.stopPropagation();
                  actOnNotification(n.id, 'accepted');
                }}
              >
                پذیرفتن
              </CalmButton>
              <CalmButton
                variant="secondary"
                size="sm"
                onClick={(e) => {
                  e.stopPropagation();
                  actOnNotification(n.id, 'rejected');
                }}
              >
                رد کردن
              </CalmButton>
            </div>
          )}
          {n.type === 'invite' && n.actionTaken && (
            <CalmBadge tone={n.actionTaken === 'accepted' ? 'emerald' : 'neutral'}>
              {n.actionTaken === 'accepted' ? 'پذیرفته‌شد' : 'رد شد'}
            </CalmBadge>
          )}
        </div>
      </div>
    </div>
  );

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
      {/* Right Sidebar: Filter Categories + Quick Settings */}
      <aside className="hidden lg:flex lg:col-span-3 flex-col gap-4 sticky top-20">
        <section className="calm-card p-4">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-[13.5px] font-bold text-[#111815]">دسته‌بندی اعلان‌ها</h2>
            {unreadCount > 0 && (
              <CalmBadge tone="danger">{formatPersianNumber(unreadCount)} جدید</CalmBadge>
            )}
          </div>
          <div className="space-y-1">
            {navItems.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setFilter(item.id)}
                className={`w-full flex items-center justify-between gap-2 px-3 py-2 rounded-lg text-[12.5px] font-semibold cursor-pointer ${
                  filter === item.id
                    ? 'bg-[#E1F2E9] text-[#005437] border border-[#A8D5BE]'
                    : 'text-[#43504A] hover:bg-[#F4F7F5] border border-transparent'
                }`}
              >
                <span className="flex items-center gap-2">
                  {item.icon}
                  <span>{item.label}</span>
                </span>
                <span className="tabular-nums text-[11.5px]">{formatPersianNumber(item.count)}</span>
              </button>
            ))}
          </div>
        </section>

        <section className="calm-card p-4 space-y-3.5">
          <h2 className="text-[13.5px] font-bold text-[#111815]">تنظیمات اعلان</h2>
          <div className="flex items-center justify-between gap-2">
            <div>
              <span className="text-[12.5px] font-medium text-[#43504A]">اعلان‌های مرورگر</span>
              <div className="text-[10.5px] text-[#64736C] mt-0.5">فقط هنگام باز بودن میدان‌یار</div>
            </div>
            <CalmSwitch
              checked={state.privacySettings.browserNotifications && notificationPermission === 'granted'}
              onChange={() => void handleBrowserNotifications()}
              label="اعلان‌های مرورگر"
            />
          </div>
          {notificationPermission === 'denied' && (
            <p className="text-[11px] text-[#8C2D3D]">دسترسی اعلان در مرورگر مسدود شده است؛ از تنظیمات مرورگر آن را مجاز کنید.</p>
          )}
          {notificationPermission === 'unsupported' && (
            <p className="text-[11px] text-[#64736C]">این مرورگر از اعلان‌های سیستمی پشتیبانی نمی‌کند.</p>
          )}
          <div className="flex items-center justify-between gap-2">
            <div>
              <span className="text-[12.5px] font-medium text-[#43504A]">Web Push مرورگر</span>
              <div className="text-[10.5px] text-[#64736C] mt-0.5">
                {pushConfigured ? 'ارسال حتی هنگام بسته بودن برنامه' : 'نیازمند تنظیم VAPID در سرور'}
              </div>
            </div>
            <CalmButton
              type="button"
              variant={pushSubscribed ? 'danger' : 'secondary'}
              size="sm"
              disabled={pushBusy || !state.isAuthenticated}
              onClick={() => void handlePushToggle()}
            >
              {pushBusy ? 'در حال پردازش...' : pushSubscribed ? 'لغو اشتراک' : 'فعال‌سازی Push'}
            </CalmButton>
          </div>
          <div className="flex items-center justify-between gap-2">
            <span className="text-[12.5px] font-medium text-[#43504A]">اشاره و پاسخ مستقیم</span>
            <CalmSwitch
              checked={state.privacySettings.directMentionAlerts}
              onChange={() => togglePrivacySetting('directMentionAlerts')}
              label="اشاره و پاسخ مستقیم"
            />
          </div>
        </section>
      </aside>

      {/* Center: Grouped Notifications */}
      <div className="lg:col-span-6 flex flex-col gap-4">
        <section className="calm-card p-4 sm:p-5">
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <div>
              <h1 className="text-xl font-extrabold text-[#111815]">اعلان‌ها</h1>
              <p className="text-[12.5px] text-[#64736C] mt-0.5">
                آخرین تعامل‌ها، پاسخ‌ها و رویدادهای شبکه اجتماعی میدان یار
              </p>
            </div>
            <CalmButton variant="secondary" size="sm" onClick={markAllNotificationsRead}>
              <CheckCheck className="w-4 h-4 text-[#006B47]" />
              <span>خواندن همه</span>
            </CalmButton>
          </div>

          {/* Mobile filter chips */}
          <div className="mt-3 flex lg:hidden items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
            {navItems.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setFilter(item.id)}
                className={`calm-control px-3 py-1.5 text-[12px] font-semibold whitespace-nowrap shrink-0 cursor-pointer ${
                  filter === item.id
                    ? 'bg-[#E1F2E9] text-[#005437] border-[#A8D5BE]'
                    : 'bg-white text-[#43504A]'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>
        </section>

        {todayItems.length > 0 && (
          <section className="space-y-2.5">
            <div className="flex items-center justify-between px-1">
              <h2 className="text-[13.5px] font-bold text-[#111815]">امروز</h2>
              <span className="text-[11.5px] text-[#64736C] tabular-nums">
                {formatPersianNumber(todayItems.length)} مورد
              </span>
            </div>
            {todayItems.map(renderItem)}
          </section>
        )}

        {earlierItems.length > 0 && (
          <section className="space-y-2.5">
            <div className="flex items-center justify-between px-1">
              <h2 className="text-[13.5px] font-bold text-[#111815]">دیروز و این هفته</h2>
              <span className="text-[11.5px] text-[#64736C]">خوانده‌شده</span>
            </div>
            {earlierItems.map(renderItem)}
          </section>
        )}

        {filtered.length === 0 && (
          <div className="calm-card p-8 text-center text-sm font-semibold text-[#64736C]">
            اعلانی در این فیلتر وجود ندارد.
          </div>
        )}
      </div>

      {/* Left Sidebar: Weekly Summary */}
      <aside className="hidden lg:flex lg:col-span-3 flex-col gap-4 sticky top-20">
        <section className="calm-card p-4">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-[13.5px] font-bold text-[#111815]">خلاصه اعلان‌های شما</h2>
            <span className="text-[11px] font-semibold text-[#006B47]">داده زنده سرور</span>
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            {notificationStats.map((stat, index) => (
              <div
                key={stat.label}
                className="p-3 rounded-xl bg-[#F4F7F5] border border-[#E2EAE4]"
              >
                <div className={`text-lg font-extrabold tabular-nums ${index === 1 ? 'text-[#8C2D3D]' : index === 2 ? 'text-[#006B47]' : 'text-[#111815]'}`}>
                  {formatPersianNumber(stat.value)}
                </div>
                <div className="text-[11px] text-[#64736C] mt-0.5">{stat.label}</div>
              </div>
            ))}
          </div>
        </section>

        <section className="calm-card p-4">
          <h2 className="text-[13.5px] font-bold text-[#111815] mb-3">پیشنهاد برای شما</h2>
          <div className="space-y-3">
            {state.users.slice(5, 8).map((u) => (
              <div key={u.id} className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <FramedAvatar
                    src={u.avatarUrl}
                    initials={u.avatarInitials}
                    tint={u.avatarTint}
                    alt={u.name}
                    isOnline={u.isOnline}
                    size="sm"
                  />
                  <div className="min-w-0">
                    <div className="text-[12.5px] font-bold truncate">{u.name}</div>
                    <div className="text-[11px] text-[#64736C] truncate">{u.title}</div>
                  </div>
                </div>
                <CalmButton
                  variant={u.isFollowing ? 'secondary' : 'primary'}
                  size="sm"
                  onClick={() => toggleFollowUser(u.id)}
                  className={`px-2.5 min-h-[30px] text-[11px] whitespace-nowrap ${
                    u.isFollowing
                      ? 'hover:bg-[#F9ECEE] hover:text-[#8C2D3D] hover:border-[#EBCED3]'
                      : ''
                  }`}
                >
                  {u.isFollowing ? 'دنبال نکردن' : 'دنبال کردن'}
                </CalmButton>
              </div>
            ))}
          </div>
        </section>
      </aside>
    </div>
  );
};
