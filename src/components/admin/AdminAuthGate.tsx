import React, { useState } from 'react';
import { ArrowRight, Lock, ShieldAlert, ShieldCheck } from 'lucide-react';
import type { HamnavaStore } from '../../store/useHamnavaStore';
import { CalmButton } from '../ui/CalmKit';

export const AdminAuthGate: React.FC<{ store: HamnavaStore }> = ({ store }) => {
  const { state, loginAdmin, navigate } = store;
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  if (state.isAuthenticated && !state.isAdmin) {
    return (
      <div className="min-h-screen bg-[#F4F7F5] flex items-center justify-center p-4">
        <div className="calm-card w-full max-w-md p-6 sm:p-7 space-y-5 text-center">
          <ShieldAlert className="w-10 h-10 text-[#8C2D3D] mx-auto" />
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

  if (state.adminSetupRequired) {
    return (
      <div className="min-h-screen bg-[#F4F7F5] flex items-center justify-center p-4">
        <div className="calm-card w-full max-w-md p-6 sm:p-7 space-y-5 text-center">
          <ShieldAlert className="w-10 h-10 text-[#8C2D3D] mx-auto" />
          <h1 className="text-[18px] font-extrabold text-[#111815]">ورود مدیریت پیکربندی نشده است</h1>
          <p className="text-[13px] text-[#64736C] leading-relaxed">
            برای فعال‌سازی پنل مدیریت، متغیر ADMIN_PASSCODE را با رمزی حداقل ۱۲ نویسه در محیط سرور تنظیم کنید.
          </p>
          <CalmButton variant="primary" size="md" className="w-full" onClick={() => navigate('timeline')}>
            بازگشت به صفحه اصلی
          </CalmButton>
        </div>
      </div>
    );
  }

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError('');
    if (!password) {
      setError('رمز عبور را وارد کنید.');
      return;
    }
    setSubmitting(true);
    const result = await loginAdmin(password);
    setSubmitting(false);
    if (!result.ok) {
      setError(result.error || 'ورود به پنل مدیریت ناموفق بود.');
      return;
    }
    navigate('admin-dashboard');
  };

  return (
    <div className="min-h-screen bg-[#F4F7F5] flex items-center justify-center p-4">
      <div className="calm-card w-full max-w-md p-6 sm:p-7 space-y-5">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-xl bg-[#006B47] flex items-center justify-center shrink-0">
            <Lock className="w-5 h-5 text-white" />
          </div>
          <div>
            <h1 className="text-[17px] font-extrabold text-[#111815]">ورود به بخش مدیریت</h1>
            <p className="text-[12px] text-[#64736C] mt-0.5">ورود فقط با رمز عبور تعریف‌شده در سرور انجام می‌شود.</p>
          </div>
        </div>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-[12px] font-semibold text-[#43504A] mb-1.5" htmlFor="admin-password">
              رمز عبور مدیر
            </label>
            <input
              id="admin-password"
              type="password"
              dir="ltr"
              autoFocus
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              placeholder="••••••••••••"
              className="calm-input w-full h-11 px-3.5 text-[14px] text-left"
            />
          </div>
          {error && (
            <div className="p-2 rounded-lg bg-[#F9ECEE] border border-[#EBCED3] text-[12px] font-semibold text-[#8C2D3D]">
              {error}
            </div>
          )}
          <div className="p-3 rounded-lg bg-[#EFF7F2] border border-[#C6E2D2] flex items-start gap-2 text-[11.5px] text-[#005437] leading-relaxed">
            <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5" />
            <span>رمز عبور فقط روی سرور بررسی می‌شود و در دیتابیس ذخیره نمی‌شود.</span>
          </div>
          <CalmButton type="submit" variant="primary" size="lg" className="w-full" disabled={submitting}>
            {submitting ? 'در حال بررسی...' : 'ورود به پنل مدیریت'}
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
