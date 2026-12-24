import React, { useEffect, useRef, useState } from 'react';
import {
  Ban,
  Bell,
  Download,
  KeyRound,
  Lock,
  LogOut,
  Monitor,
  Moon,
  ShieldCheck,
  Smartphone,
  Sun,
  User,
  VolumeX,
} from 'lucide-react';
import type { HamnavaStore } from '../../store/useHamnavaStore';
import { apiRequest } from '../../utils/apiClient';
import { formatPersianNumber } from '../../utils/hamnavaLogic';
import { CalmBadge, CalmButton, CalmSwitch, FramedAvatar } from '../ui/CalmKit';
import { PWAInstallButton } from '../ui/PWAWidgets';

export const SettingsView: React.FC<{ store: HamnavaStore }> = ({ store }) => {
  const {
    state,
    theme,
    toggleTheme,
    updateProfile,
    togglePrivacySetting,
    logoutOtherSessions,
    toggleBlockUser,
    toggleMuteUser,
    uploadImageFile,
    logout,
    navigate,
    pushToast,
    refreshFromServer,
  } = store;

  const [section, setSection] = useState<'profile' | 'privacy' | 'notifications' | 'security'>('profile');
  const [name, setName] = useState(state.currentUser.name);
  const [handle, setHandle] = useState(state.currentUser.handle);
  const [city, setCity] = useState(state.currentUser.city);
  const [website, setWebsite] = useState(state.currentUser.website || '');
  const [bio, setBio] = useState(state.currentUser.bio);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const avatarInputRef = useRef<HTMLInputElement | null>(null);
  const [totpEnabled, setTotpEnabled] = useState(false);
  const [totpSecret, setTotpSecret] = useState('');
  const [totpOtpauthUrl, setTotpOtpauthUrl] = useState('');
  const [totpCode, setTotpCode] = useState('');
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [securityBusy, setSecurityBusy] = useState(false);

  useEffect(() => {
    if (!state.isAuthenticated) return;
    apiRequest<{ enabled: boolean }>('/api/auth/totp/status')
      .then((result) => setTotpEnabled(result.enabled))
      .catch(() => setTotpEnabled(false));
  }, [state.isAuthenticated]);

  const blockedUsers = state.users.filter((u) => state.blockedUserIds.includes(u.id));
  const mutedUsers = state.users.filter((u) => state.mutedUserIds.includes(u.id));

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    await updateProfile({ name, handle, city, website, bio });
  };

  const handleAvatarChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingAvatar(true);
    const url = await uploadImageFile(file);
    setUploadingAvatar(false);
    e.target.value = '';
    if (url) {
      await updateProfile({ avatarUrl: url });
    }
  };

  const handleExportAccount = () => {
    const payload = {
      user: state.currentUser,
      privacySettings: state.privacySettings,
      blockedUserIds: state.blockedUserIds,
      mutedUserIds: state.mutedUserIds,
      drafts: state.drafts,
      posts: state.posts.filter((post) => post.authorId === state.currentUser.id),
      comments: state.comments.filter((comment) => comment.authorId === state.currentUser.id),
      conversations: state.conversations,
      contestEntries: state.contests.flatMap((contest) =>
        contest.entries
          .filter((entry) => entry.userId === state.currentUser.id)
          .map((entry) => ({ contestId: contest.id, ...entry }))
      ),
      exportedAt: new Date().toISOString(),
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `meydanyar-profile-${Date.now()}.json`;
    a.click();
    URL.revokeObjectURL(url);
    pushToast('فایل آرشیو اطلاعات حساب دریافت شد.', 'success');
  };

  const handleSecurityError = (error: unknown) => {
    pushToast((error as Error).message || 'عملیات امنیتی انجام نشد.', 'error');
  };

  const handleTotpSetup = async () => {
    setSecurityBusy(true);
    try {
      const result = await apiRequest<{ secret: string; otpauthUrl: string }>('/api/auth/totp/setup', {
        method: 'POST',
        body: JSON.stringify({}),
      });
      setTotpSecret(result.secret);
      setTotpOtpauthUrl(result.otpauthUrl);
      setTotpCode('');
      pushToast('کلید اعتبارسنج ساخته شد؛ آن را در برنامه احراز هویت وارد کنید.', 'info');
    } catch (error) {
      handleSecurityError(error);
    } finally {
      setSecurityBusy(false);
    }
  };

  const handleTotpEnable = async () => {
    setSecurityBusy(true);
    try {
      await apiRequest('/api/auth/totp/enable', {
        method: 'POST',
        body: JSON.stringify({ code: totpCode }),
      });
      setTotpEnabled(true);
      setTotpSecret('');
      setTotpOtpauthUrl('');
      setTotpCode('');
      pushToast('احراز هویت دوم مرحله‌ای فعال شد.');
    } catch (error) {
      handleSecurityError(error);
    } finally {
      setSecurityBusy(false);
    }
  };

  const handleTotpDisable = async () => {
    setSecurityBusy(true);
    try {
      await apiRequest('/api/auth/totp/disable', {
        method: 'POST',
        body: JSON.stringify({ code: totpCode }),
      });
      setTotpEnabled(false);
      setTotpCode('');
      pushToast('احراز هویت دوم مرحله‌ای غیرفعال شد.', 'info');
    } catch (error) {
      handleSecurityError(error);
    } finally {
      setSecurityBusy(false);
    }
  };

  const handlePasswordChange = async (event: React.FormEvent) => {
    event.preventDefault();
    setSecurityBusy(true);
    try {
      await apiRequest('/api/auth/password', {
        method: 'PATCH',
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      setCurrentPassword('');
      setNewPassword('');
      await refreshFromServer();
      pushToast('رمز عبور تغییر کرد و نشست‌های دیگر بسته شدند.');
    } catch (error) {
      handleSecurityError(error);
    } finally {
      setSecurityBusy(false);
    }
  };

  const copyTotpSecret = async () => {
    if (!totpSecret) return;
    try {
      await navigator.clipboard.writeText(totpSecret);
      pushToast('کلید اعتبارسنج کپی شد.', 'info');
    } catch {
      pushToast('کپی خودکار ممکن نبود؛ کلید را دستی انتخاب کنید.', 'info');
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
      {/* Right Menu */}
      <aside className="hidden lg:flex lg:col-span-3 flex-col gap-4 sticky top-20">
        <nav className="calm-card p-3 space-y-1">
          <div className="px-3 py-2 text-[13px] font-bold text-[#111815]">بخش‌های تنظیمات</div>
          {[
            { id: 'profile', label: 'اطلاعات حساب و پروفایل', icon: <User className="w-4 h-4" /> },
            { id: 'privacy', label: 'حریم خصوصی و ظاهر', icon: <Lock className="w-4 h-4" /> },
            { id: 'notifications', label: 'اعلان‌ها و مسدودشده‌ها', icon: <Bell className="w-4 h-4" /> },
            { id: 'security', label: 'امنیت و خروج', icon: <ShieldCheck className="w-4 h-4" /> },
          ].map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setSection(item.id as typeof section)}
              className={`w-full flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-[13px] font-semibold cursor-pointer ${
                section === item.id
                  ? 'bg-[#E1F2E9] text-[#005437] border border-[#A8D5BE]'
                  : 'text-[#43504A] hover:bg-[#F4F7F5] border border-transparent'
              }`}
            >
              {item.icon}
              <span>{item.label}</span>
            </button>
          ))}
        </nav>

        <section className="calm-card p-4 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-[13px] font-bold">نصب اپلیکیشن (PWA)</span>
            <CalmBadge tone="emerald">بومی</CalmBadge>
          </div>
          <p className="text-[12px] text-[#64736C] leading-relaxed">
            میدان یار را مستقیم روی صفحه اصلی گوشی یا دسکتاپ خود نصب کنید تا با سرعت بالا و پشتیبانی آفلاین اجرا شود.
          </p>
          <PWAInstallButton />
        </section>
      </aside>

      {/* Center Forms */}
      <div className="lg:col-span-6 flex flex-col gap-5">
        <div className="calm-card p-5 flex items-center justify-between gap-3 flex-wrap">
          <div>
            <h1 className="text-xl font-extrabold text-[#111815]">تنظیمات حساب و حریم خصوصی</h1>
            <p className="text-[12.5px] text-[#64736C] mt-1">
              مدیریت مشخصات فردی، ظاهر تاریک/روشن، کاربران مسدودشده و نشست‌های فعال
            </p>
          </div>
          <CalmButton variant="secondary" size="sm" onClick={toggleTheme}>
            {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            <span>{theme === 'dark' ? 'حالت روشن' : 'حالت تاریک'}</span>
          </CalmButton>
        </div>

        <form onSubmit={handleSave} className="calm-card p-5 space-y-4">
          <h2 className="text-[15px] font-bold text-[#111815]">اطلاعات پروفایل</h2>

          <div className="flex items-center gap-4 pb-4 border-b border-[#EDF2EE]">
            <FramedAvatar
              src={state.currentUser.avatarUrl}
              initials={state.currentUser.avatarInitials}
              tint={state.currentUser.avatarTint}
              alt={state.currentUser.name}
              isOnline={true}
              size="lg"
            />
            <div>
              <div className="text-[13.5px] font-bold">تصویر پروفایل</div>
              <div className="text-[11.5px] text-[#64736C] mt-0.5">
                فرمت‌های مجاز: JPG، PNG یا WebP تا حداکثر ۵ مگابایت
              </div>
              <input
                ref={avatarInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp,image/gif"
                onChange={handleAvatarChange}
                className="hidden"
              />
              <div className="mt-2 flex items-center gap-2">
                <CalmButton
                  type="button"
                  variant="soft"
                  size="sm"
                  disabled={uploadingAvatar}
                  onClick={() => avatarInputRef.current?.click()}
                >
                  {uploadingAvatar ? 'در حال بارگذاری...' : 'آپلود تصویر جدید'}
                </CalmButton>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-[12px] font-semibold text-[#43504A] mb-1">
                نام و نام خانوادگی
              </label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="calm-input w-full h-10 px-3 text-[13px]"
              />
            </div>
            <div>
              <label className="block text-[12px] font-semibold text-[#43504A] mb-1">
                نام کاربری
              </label>
              <input
                type="text"
                dir="ltr"
                value={handle}
                onChange={(e) => setHandle(e.target.value)}
                className="calm-input w-full h-10 px-3 text-[13px] text-left"
              />
            </div>
            <div>
              <label className="block text-[12px] font-semibold text-[#43504A] mb-1">
                شهر محل سکونت
              </label>
              <input
                type="text"
                value={city}
                onChange={(e) => setCity(e.target.value)}
                className="calm-input w-full h-10 px-3 text-[13px]"
              />
            </div>
            <div>
              <label className="block text-[12px] font-semibold text-[#43504A] mb-1">
                نشانی وب‌سایت
              </label>
              <input
                type="text"
                dir="ltr"
                value={website}
                onChange={(e) => setWebsite(e.target.value)}
                className="calm-input w-full h-10 px-3 text-[13px] text-left"
              />
            </div>
          </div>

          <div>
            <label className="block text-[12px] font-semibold text-[#43504A] mb-1">
              درباره من (بیوگرافی)
            </label>
            <textarea
              rows={3}
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              className="calm-input w-full p-3 text-[13px]"
            />
          </div>

          <CalmButton type="submit" variant="primary" size="md">
            ذخیره تغییرات
          </CalmButton>
        </form>

        <section className="calm-card p-5 space-y-4">
          <h2 className="text-[15px] font-bold text-[#111815]">حریم خصوصی، ظاهر و امنیت</h2>
          <div className="flex items-center justify-between gap-4 py-2 border-b border-[#F1F5F2]">
            <div>
              <div className="text-[13.5px] font-bold text-[#111815]">حالت تاریک (Dark Mode)</div>
              <div className="text-[12px] text-[#64736C] mt-0.5">
                ظاهر آرام و کم‌نور برای مطالعه شبانه بدون خستگی چشم.
              </div>
            </div>
            <CalmSwitch checked={theme === 'dark'} onChange={toggleTheme} label="حالت تاریک" />
          </div>
          {[
            {
              key: 'privateAccount' as const,
              title: 'حساب کاربری خصوصی',
              desc: 'پست‌های شما فقط برای دنبال‌کنندگان نمایش داده می‌شود.',
            },
            {
              key: 'showOnlineStatus' as const,
              title: 'نمایش وضعیت آنلاین',
              desc: 'نمایش نشانگر سبز آنلاین روی تصویر پروفایل برای دوستان.',
            },
          ].map((item) => (
            <div
              key={item.key}
              className="flex items-center justify-between gap-4 py-2 border-b border-[#F1F5F2] last:border-b-0"
            >
              <div>
                <div className="text-[13.5px] font-bold text-[#111815]">{item.title}</div>
                <div className="text-[12px] text-[#64736C] mt-0.5">{item.desc}</div>
              </div>
              <CalmSwitch
                checked={state.privacySettings[item.key]}
                onChange={() => togglePrivacySetting(item.key)}
                label={item.title}
              />
            </div>
          ))}
        </section>

        {/* Blocked & Muted Users */}
        <section className="calm-card p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-[15px] font-bold text-[#111815] flex items-center gap-2">
              <Ban className="w-4 h-4 text-[#8C2D3D]" />
              <span>کاربران مسدودشده و بی‌صدا</span>
            </h2>
            <span className="text-[12px] text-[#64736C] tabular-nums">
              {formatPersianNumber(blockedUsers.length)} مسدود · {formatPersianNumber(mutedUsers.length)} بی‌صدا
            </span>
          </div>

          {blockedUsers.length === 0 && mutedUsers.length === 0 ? (
            <p className="text-[12.5px] text-[#64736C] py-2">
              هیچ کاربری در فهرست مسدود یا بی‌صدا قرار ندارد.
            </p>
          ) : (
            <div className="space-y-2.5">
              {blockedUsers.map((u) => (
                <div
                  key={`b-${u.id}`}
                  className="p-3 rounded-xl bg-[#FBF4F5] border border-[#EBCED3] flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <FramedAvatar
                      src={u.avatarUrl}
                      initials={u.avatarInitials}
                      tint={u.avatarTint}
                      alt={u.name}
                      size="sm"
                    />
                    <div className="min-w-0">
                      <div className="text-[13px] font-bold truncate">{u.name}</div>
                      <div dir="ltr" className="text-[11px] text-[#64736C] inline-block">
                        {u.handle}
                      </div>
                    </div>
                  </div>
                  <CalmButton variant="secondary" size="sm" onClick={() => toggleBlockUser(u.id)}>
                    رفع مسدودیت
                  </CalmButton>
                </div>
              ))}
              {mutedUsers.map((u) => (
                <div
                  key={`m-${u.id}`}
                  className="p-3 rounded-xl bg-[#F4F7F5] border border-[#E2EAE4] flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <VolumeX className="w-4 h-4 text-[#64736C] shrink-0" />
                    <div className="min-w-0">
                      <div className="text-[13px] font-bold truncate">{u.name}</div>
                      <div className="text-[11px] text-[#64736C]">بی‌صدا شده در فید شما</div>
                    </div>
                  </div>
                  <CalmButton variant="secondary" size="sm" onClick={() => toggleMuteUser(u.id)}>
                    لغو بی‌صدا
                  </CalmButton>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="calm-card p-5 space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="text-[15px] font-bold text-[#111815] flex items-center gap-2">
                <KeyRound className="w-4 h-4 text-[#006B47]" />
                احراز هویت دوم مرحله‌ای (TOTP)
              </h2>
              <p className="text-[12px] text-[#64736C] mt-1 leading-relaxed">
                کد شش‌رقمی برنامه اعتبارسنج را پس از رمز عبور وارد کنید. کلید خصوصی هرگز در پروفایل یا پاسخ سرور عمومی نمایش داده نمی‌شود.
              </p>
            </div>
            <CalmBadge tone={totpEnabled ? 'emerald' : 'neutral'}>{totpEnabled ? 'فعال' : 'غیرفعال'}</CalmBadge>
          </div>

          {!totpEnabled && !totpSecret && (
            <CalmButton
              type="button"
              variant="secondary"
              size="sm"
              disabled={!state.isAuthenticated || securityBusy}
              onClick={handleTotpSetup}
            >
              ساخت کلید اعتبارسنج
            </CalmButton>
          )}

          {totpSecret && (
            <div className="p-3 rounded-xl border border-[#A8D5BE] bg-[#F2FAF5] space-y-2">
              <div className="text-[12px] font-semibold">کلید را در برنامه اعتبارسنج وارد کنید:</div>
              <code dir="ltr" className="block break-all text-[12px] text-left select-all">{totpSecret}</code>
              <div className="flex flex-wrap gap-2">
                <CalmButton type="button" variant="soft" size="sm" onClick={copyTotpSecret}>
                  کپی کلید
                </CalmButton>
                <CalmButton
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    if (totpOtpauthUrl) void navigator.clipboard?.writeText(totpOtpauthUrl);
                  }}
                >
                  کپی لینک فعال‌سازی
                </CalmButton>
              </div>
              <label className="block text-[12px] font-semibold text-[#43504A]">کد شش‌رقمی نمایش‌داده‌شده</label>
              <input
                type="text"
                dir="ltr"
                inputMode="numeric"
                value={totpCode}
                onChange={(event) => setTotpCode(event.target.value.replace(/\D/g, '').slice(0, 6))}
                className="calm-input w-full h-10 px-3 text-left tabular-nums"
                placeholder="123456"
              />
              <CalmButton type="button" variant="primary" size="sm" disabled={securityBusy || totpCode.length !== 6} onClick={handleTotpEnable}>
                فعال‌سازی
              </CalmButton>
            </div>
          )}

          {totpEnabled && (
            <div className="space-y-2">
              <label className="block text-[12px] font-semibold text-[#43504A]">کد اعتبارسنج برای غیرفعال‌سازی</label>
              <input
                type="text"
                dir="ltr"
                inputMode="numeric"
                value={totpCode}
                onChange={(event) => setTotpCode(event.target.value.replace(/\D/g, '').slice(0, 6))}
                className="calm-input w-full h-10 px-3 text-left tabular-nums"
                placeholder="123456"
              />
              <CalmButton type="button" variant="danger" size="sm" disabled={securityBusy || totpCode.length !== 6} onClick={handleTotpDisable}>
                غیرفعال‌سازی TOTP
              </CalmButton>
            </div>
          )}
        </section>

        <section className="calm-card p-5 space-y-3">
          <h2 className="text-[15px] font-bold text-[#111815]">تغییر رمز عبور</h2>
          <p className="text-[12px] text-[#64736C]">پس از تغییر رمز، نشست‌های دیگر این حساب بسته می‌شوند.</p>
          <form onSubmit={handlePasswordChange} className="space-y-3">
            <input
              type="password"
              dir="ltr"
              value={currentPassword}
              onChange={(event) => setCurrentPassword(event.target.value)}
              placeholder="رمز عبور فعلی"
              className="calm-input w-full h-10 px-3 text-left"
            />
            <input
              type="password"
              dir="ltr"
              value={newPassword}
              onChange={(event) => setNewPassword(event.target.value)}
              placeholder="رمز عبور جدید (حداقل ۸ نویسه)"
              className="calm-input w-full h-10 px-3 text-left"
            />
            <CalmButton type="submit" variant="secondary" size="sm" disabled={!state.isAuthenticated || securityBusy || newPassword.length < 8}>
              تغییر رمز و بستن نشست‌های دیگر
            </CalmButton>
          </form>
        </section>

        <section className="calm-card p-5 flex items-center justify-between gap-3 flex-wrap">
          <div>
            <h2 className="text-[14px] font-bold text-[#111815]">نشست کاربری و خروج</h2>
            <p className="text-[12px] text-[#64736C]">
              {state.isAuthenticated
                ? `واردشده با حساب ${state.currentUser.name}`
                : 'هم‌اکنون به‌صورت مهمان مرور می‌کنید.'}
            </p>
          </div>
          <div className="flex items-center gap-2">
            {state.isAuthenticated ? (
              <CalmButton variant="danger" size="sm" onClick={logout}>
                <LogOut className="w-3.5 h-3.5" />
                <span>خروج از حساب</span>
              </CalmButton>
            ) : (
              <CalmButton variant="primary" size="sm" onClick={() => navigate('auth')}>
                ورود / ثبت‌نام
              </CalmButton>
            )}
          </div>
        </section>
      </div>

      {/* Left Sidebar: Sessions + Data */}
      <aside className="lg:col-span-3 flex flex-col gap-4 sticky top-20">
        <section className="calm-card p-4">
          <h2 className="text-[13.5px] font-bold text-[#111815] mb-3">دستگاه‌های متصل</h2>
          <div className="space-y-3">
            {state.sessions.map((s) => (
              <div key={s.id} className="flex items-start gap-2.5">
                <div className="w-9 h-9 rounded-lg bg-[#E1F2E9] text-[#006B47] flex items-center justify-center shrink-0">
                  {s.device.includes('اندروید') ? (
                    <Smartphone className="w-4 h-4" />
                  ) : (
                    <Monitor className="w-4 h-4" />
                  )}
                </div>
                <div className="min-w-0">
                  <div className="text-[12.5px] font-bold text-[#111815]">{s.device}</div>
                  <div className="text-[11px] text-[#64736C]">{s.location}</div>
                </div>
              </div>
            ))}
          </div>
          <CalmButton
            variant="danger"
            size="sm"
            className="w-full mt-3"
            onClick={logoutOtherSessions}
          >
            خروج از سایر نشست‌ها
          </CalmButton>
        </section>

        <section className="calm-card p-4 space-y-2.5">
          <h2 className="text-[13.5px] font-bold text-[#111815]">داده‌ها و دسترسی‌ها</h2>
          <button
            type="button"
            onClick={handleExportAccount}
            className="calm-control w-full px-3 py-2 flex items-center justify-between text-[12px] font-semibold bg-white cursor-pointer"
          >
            <span>دریافت آرشیو اطلاعات (JSON)</span>
            <Download className="w-4 h-4 text-[#006B47]" />
          </button>
          <div className="lg:hidden pt-1">
            <PWAInstallButton />
          </div>
        </section>
      </aside>
    </div>
  );
};
