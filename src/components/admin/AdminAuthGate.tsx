import React, { useState } from 'react';
import { ArrowRight, KeyRound, Lock, ShieldAlert, ShieldCheck } from 'lucide-react';
import type { HamnavaStore } from '../../store/useHamnavaStore';
import { CalmButton } from '../ui/CalmKit';

export const AdminAuthGate: React.FC<{ store: HamnavaStore }> = ({ store }) => {
  const { state, claimAdminPassword, loginAdmin, navigate } = store;
  const setupRequired = state.adminSetupRequired;

  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  // Regular authenticated users cannot see or access the admin panel
  if (state.isAuthenticated && !state.isAdmin) {
    return (
      <div className="min-h-screen bg-[#F4F7F5] flex items-center justify-center p-4">
        <div className="calm-card w-full max-w-md p-6 sm:p-7 space-y-4 text-center">
          <div className="w-12 h-12 rounded-xl bg-[#F9ECEE] text-[#8C2D3D] flex items-center justify-center mx-auto">
            <ShieldAlert className="w-6 h-6" />
          </div>
          <h1 className="text-[18px] font-extrabold text-[#111815]">صفحه در دسترس نیست</h1>
          <p className="text-[13px] text-[#64736C] leading-relaxed">
            شما با حساب کاربری عادی وارد شده‌اید و اجازه دسترسی به این بخش را ندارید.
          </p>
          <CalmButton variant="primary" size="md" className="w-full" onClick={() => navigate('timeline')}>
            بازگشت به صفحه اصلی
          </CalmButton>
        </div>
      </div>
    );
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!phone.trim()) {
      setError('شماره تلفن همراه مدیر را وارد کنید.');
      return;
    }
    if (setupRequired) {
      if (password.length < 8) {
        setError('رمز مدیر کل باید حداقل ۸ نویسه باشد.');
        return;
      }
      if (password !== confirm) {
        setError('رمز عبور و تکرار آن یکسان نیستند.');
        return;
      }
      setSubmitting(true);
      const res = await claimAdminPassword(phone.trim(), password);
      setSubmitting(false);
      if (!res.ok) setError(res.error || 'خطا در ثبت رمز مدیر');
      return;
    }

    if (!password) {
      setError('رمز عبور پنل مدیریت را وارد کنید.');
      return;
    }
    setSubmitting(true);
    const res = await loginAdmin(phone.trim(), password);
    setSubmitting(false);
    if (!res.ok) setError(res.error || 'شماره تلفن یا رمز عبور نادرست است.');
  };

  return (
    <div className="min-h-screen bg-[#F4F7F5] flex items-center justify-center p-4">
      <div className="calm-card w-full max-w-md p-6 sm:p-7 space-y-5">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-xl bg-[#006B47] text-white flex items-center justify-center shrink-0">
            {setupRequired ? <KeyRound className="w-5 h-5" /> : <Lock className="w-5 h-5" />}
          </div>
          <div>
            <h1 className="text-[17px] font-extrabold text-[#111815]">
              {setupRequired ? 'فعال‌سازی مدیریت میدان یار' : 'ورود به بخش مدیریت'}
            </h1>
            <p className="text-[12px] text-[#64736C] mt-0.5">
              {setupRequired
                ? 'شماره تلفن مجاز مدیر و رمز اختصاصی را ثبت کنید.'
                : 'دسترسی فقط با شماره تلفن همراه مجاز مدیر امکان‌پذیر است.'}
            </p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-[12px] font-semibold text-[#43504A] mb-1.5">
              شماره تلفن همراه مدیر
            </label>
            <input
              type="tel"
              dir="ltr"
              inputMode="tel"
              autoFocus
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="09•••••••••"
              className="calm-input w-full h-11 px-3.5 text-[14px] text-left tabular-nums"
            />
          </div>

          <div>
            <label className="block text-[12px] font-semibold text-[#43504A] mb-1.5">
              {setupRequired ? 'رمز مدیر کل (حداقل ۸ نویسه)' : 'رمز عبور'}
            </label>
            <input
              type="password"
              dir="ltr"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className="calm-input w-full h-11 px-3.5 text-[14px] text-left"
            />
          </div>

          {setupRequired && (
            <div>
              <label className="block text-[12px] font-semibold text-[#43504A] mb-1.5">
                تکرار رمز مدیر کل
              </label>
              <input
                type="password"
                dir="ltr"
                value={confirm}
                onChange={(e) => setConfirm(e.target.value)}
                placeholder="••••••••"
                className="calm-input w-full h-11 px-3.5 text-[14px] text-left"
              />
            </div>
          )}

          {error && (
            <div className="p-2.5 rounded-lg bg-[#F9ECEE] border border-[#EBCED3] text-[12px] font-semibold text-[#8C2D3D]">
              {error}
            </div>
          )}

          <div className="p-3 rounded-lg bg-[#EFF7F2] border border-[#C6E2D2] flex items-start gap-2 text-[11.5px] text-[#005437] leading-relaxed">
            <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5" />
            <span>
              تایید شماره و رمز فقط در سمت سرور انجام می‌شود و برای کاربران عادی قابل مشاهده نیست.
            </span>
          </div>

          <CalmButton
            type="submit"
            variant="primary"
            size="lg"
            className="w-full"
            disabled={submitting}
          >
            {submitting
              ? 'در حال بررسی...'
              : setupRequired
              ? 'ثبت و ورود به پنل مدیریت'
              : 'ورود به پنل مدیریت'}
          </CalmButton>
        </form>

        <button
          type="button"
          onClick={() => navigate('timeline')}
          className="w-full inline-flex items-center justify-center gap-1.5 text-[12.5px] font-semibold text-[#64736C] hover:text-[#111815] cursor-pointer"
        >
          <ArrowRight className="w-4 h-4" />
          <span>بازگشت به صفحه اصلی</span>
        </button>
      </div>
    </div>
  );
};
