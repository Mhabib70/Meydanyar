import React, { useState } from 'react';
import { ShieldCheck } from 'lucide-react';
import { ASSETS } from '../../data/seedData';
import type { HamnavaStore } from '../../store/useHamnavaStore';
import { formatPersianNumber } from '../../utils/hamnavaLogic';
import { BrandLogo, CalmButton, FramedAvatar, MediaImage } from '../ui/CalmKit';

export const AuthView: React.FC<{ store: HamnavaStore }> = ({ store }) => {
  const { state, navigate, login, loginWithTotp, loginWithSms, register } = store;

  const [mode, setMode] = useState<'login' | 'register'>('register');
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [handle, setHandle] = useState('');
  const [city, setCity] = useState('تهران، ایران');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [totpChallenge, setTotpChallenge] = useState<string | null>(null);
  const [totpCode, setTotpCode] = useState('');
  const [smsChallenge, setSmsChallenge] = useState<string | null>(null);
  const [smsCode, setSmsCode] = useState('');
  const challengeToken = totpChallenge ?? smsChallenge;
  const challengeCode = totpChallenge ? totpCode : smsCode;
  const setChallengeCode = (value: string) => {
    if (totpChallenge) setTotpCode(value);
    else setSmsCode(value);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);

    if (mode === 'register' && !challengeToken) {
      const res = await register({
        name: fullName.trim(),
        phone: phone.trim(),
        handle: handle.trim(),
        city: city.trim(),
        password,
      });
      setSubmitting(false);
      if (res.ok) navigate('timeline');
      else setError(res.error || 'خطا در ایجاد حساب');
      return;
    }

    if (smsChallenge) {
      const res = await loginWithSms({ challengeToken: smsChallenge, code: smsCode.trim() });
      setSubmitting(false);
      if (res.ok) navigate(res.isAdmin ? 'admin-dashboard' : 'timeline');
      else setError(res.error || 'کد پیامکی معتبر نیست.');
      return;
    }

    if (totpChallenge) {
      const res = await loginWithTotp({ challengeToken: totpChallenge, code: totpCode.trim() });
      setSubmitting(false);
      if (res.ok) navigate(res.isAdmin ? 'admin-dashboard' : 'timeline');
      else setError(res.error || 'کد احراز هویت دوم معتبر نیست.');
      return;
    }

    const res = await login({
      identifier: handle.trim(),
      password,
    });
    setSubmitting(false);
    if (res.ok && res.requiresTotp && res.challengeToken) {
      setTotpChallenge(res.challengeToken);
      setError('');
    } else if (res.ok && res.requiresSms && res.challengeToken) {
      setSmsChallenge(res.challengeToken);
      setError('');
    } else if (res.ok) {
      navigate(res.isAdmin ? 'admin-dashboard' : 'timeline');
    } else {
      setError(res.error || 'ورود ناموفق بود.');
    }
  };

  return (
    <div className="min-h-screen bg-[#F4F7F5] flex items-center justify-center p-4 lg:p-8">
      <div className="w-full max-w-5xl grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* Form Card (Right in RTL) */}
        <section className="lg:col-span-6 calm-card overflow-hidden flex flex-col">
          {/* Mobile Hero Header */}
          <div className="lg:hidden relative h-44 bg-[#006B47]">
            <MediaImage
              src={ASSETS.azadiTower}
              alt="برج آزادی تهران"
              className="w-full h-full object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#004A31]/95 via-[#006B47]/65 to-transparent flex flex-col justify-end p-5 text-white">
              <div className="text-2xl font-extrabold">میدان یار</div>
              <p className="text-[12.5px] text-emerald-50 mt-1">
                صدای همبستگی شبانه و پرچم سه‌رنگ ایران‌زمین
              </p>
            </div>
          </div>

          <div className="p-6 sm:p-8 flex-1 flex flex-col justify-center">
            <div className="hidden lg:flex items-center justify-between mb-6">
              <BrandLogo subtitle="شبکه اجتماعی و گفتگوی مستقل" />
              <button
                type="button"
                onClick={() => navigate('timeline')}
                className="text-[12px] font-semibold text-[#006B47] hover:underline cursor-pointer"
              >
                مرور به‌عنوان مهمان ←
              </button>
            </div>

            {/* Segmented Mode Switch */}
            <div className="grid grid-cols-2 p-1 rounded-xl bg-[#F1F5F2] border border-[#DEE5E0] mb-6">
              <button
                type="button"
                onClick={() => {
                  setMode('register');
                  setError('');
                  setTotpChallenge(null);
                  setTotpCode('');
                  setSmsChallenge(null);
                  setSmsCode('');
                }}
                className={`h-10 rounded-lg text-[13px] font-bold transition-colors cursor-pointer ${
                  mode === 'register' ? 'bg-[#006B47] text-white' : 'text-[#43504A]'
                }`}
              >
                ساخت حساب جدید
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('login');
                  setError('');
                  setTotpChallenge(null);
                  setTotpCode('');
                  setSmsChallenge(null);
                  setSmsCode('');
                }}
                className={`h-10 rounded-lg text-[13px] font-bold transition-colors cursor-pointer ${
                  mode === 'login' ? 'bg-[#006B47] text-white' : 'text-[#43504A]'
                }`}
              >
                ورود به حساب
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              {mode === 'register' && (
                <>
                  <div>
                    <label className="block text-[12px] font-semibold text-[#43504A] mb-1.5">
                      نام و نام خانوادگی
                    </label>
                    <input
                      type="text"
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="مثلاً علیرضا رضایی"
                      className="calm-input w-full h-11 px-3.5 text-[13.5px]"
                    />
                  </div>
                  <div>
                    <label className="block text-[12px] font-semibold text-[#43504A] mb-1.5">
                      شماره تلفن همراه
                    </label>
                    <input
                      type="tel"
                      dir="ltr"
                      inputMode="tel"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="09123456789"
                      className="calm-input w-full h-11 px-3.5 text-[13.5px] text-left tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-[12px] font-semibold text-[#43504A] mb-1.5">
                      شهر محل سکونت
                    </label>
                    <input
                      type="text"
                      value={city}
                      onChange={(e) => setCity(e.target.value)}
                      placeholder="مثلاً رشت، گیلان"
                      className="calm-input w-full h-11 px-3.5 text-[13.5px]"
                    />
                  </div>
                </>
              )}

              <div>
                <label className="block text-[12px] font-semibold text-[#43504A] mb-1.5">
                  {mode === 'register' ? 'نام کاربری (انگلیسی)' : 'شماره تلفن همراه یا نام کاربری'}
                </label>
                <input
                  type="text"
                  dir="ltr"
                  value={handle}
                  onChange={(e) => setHandle(e.target.value)}
                  placeholder={mode === 'register' ? 'ali_rezaei' : '09123456789 یا ali_rezaei'}
                  className="calm-input w-full h-11 px-3.5 text-[13.5px] text-left"
                />
              </div>

              <div>
                <label className="block text-[12px] font-semibold text-[#43504A] mb-1.5">
                  رمز عبور (حداقل ۸ نویسه)
                </label>
                <input
                  type="password"
                  dir="ltr"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="calm-input w-full h-11 px-3.5 text-[13.5px] text-left"
                />
              </div>

              {challengeToken && (
                <div className="p-3 rounded-xl border border-[#A8D5BE] bg-[#F2FAF5] space-y-2">
                  <label className="block text-[12px] font-semibold text-[#43504A]">
                    {totpChallenge ? 'کد شش‌رقمی اعتبارسنج' : 'کد شش‌رقمی پیامکی'}
                  </label>
                  <input
                    type="text"
                    dir="ltr"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    value={challengeCode}
                    onChange={(e) => setChallengeCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                    placeholder="123456"
                    className="calm-input w-full h-11 px-3.5 text-[13.5px] text-left tabular-nums"
                  />
                  <p className="text-[11.5px] text-[#64736C]">
                    {totpChallenge
                      ? 'رمز عبور درست است؛ کد برنامه اعتبارسنج خود را وارد کنید.'
                      : 'رمز عبور درست است؛ کد ارسال‌شده به شماره تلفن خود را وارد کنید.'}
                  </p>
                </div>
              )}

              {error && (
                <div className="p-2.5 rounded-lg bg-[#F9ECEE] border border-[#EBCED3] text-[12px] font-semibold text-[#8C2D3D]">
                  {error}
                </div>
              )}

              <CalmButton
                type="submit"
                variant="primary"
                size="lg"
                className="w-full"
                disabled={submitting}
              >
                {submitting
                  ? 'در حال ارتباط با سرور...'
                  : challengeToken
                  ? 'تأیید کد و ورود'
                  : mode === 'register'
                  ? 'ایجاد حساب در میدان یار'
                  : 'ورود به میدان یار'}
              </CalmButton>

              <button
                type="button"
                onClick={() => navigate('timeline')}
                className="lg:hidden w-full text-center text-[12.5px] font-semibold text-[#006B47] pt-1 cursor-pointer"
              >
                مرور به‌عنوان مهمان ←
              </button>
            </form>

            <div className="mt-6 pt-4 border-t border-[#EDF2EE] flex items-start gap-2 text-[11.5px] text-[#64736C] leading-relaxed">
              <ShieldCheck className="w-4 h-4 text-[#006B47] shrink-0 mt-0.5" />
              <span>
                احراز هویت به‌صورت کامل روی سرور داخلی با رمزنگاری scrypt و بدون وابستگی به سرویس‌های خارجی تحریمی انجام می‌شود.
              </span>
            </div>
          </div>
        </section>

        {/* Visual Showcase Panel (Left in RTL) */}
        <aside className="hidden lg:flex lg:col-span-6 relative rounded-2xl overflow-hidden border border-[#DEE5E0]">
          <MediaImage
            src={ASSETS.azadiTower}
            alt="برج آزادی تهران در شب همبستگی"
            className="w-full h-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#0B291E]/95 via-[#0B291E]/45 to-transparent p-8 flex flex-col justify-end text-white">
            <h2 className="text-3xl font-extrabold leading-tight">
              به جامعه زنده میدان یار بپیوندید
            </h2>
            <p className="text-[14px] text-emerald-50/90 mt-3 leading-relaxed max-w-md">
              گزارش‌های تصویری تجمعات شبانه، گفتگوهای شهری و مسابقات هفتگی با کلید پاسخ محرمانه و قرعه‌کشی رمزنگاری‌شده روی سرور.
            </p>
            <div className="mt-6 flex items-center gap-3">
              <FramedAvatar
                src={ASSETS.avatarAmirhossein}
                initials="ار"
                tint="#006B47"
                alt="امیرحسین رضایی"
                isOnline={true}
                size="sm"
              />
              <div className="text-[12px]">
                <div className="font-bold">{formatPersianNumber(state.users.length)} شهروند ثبت‌شده در میدان‌یار</div>
                <div className="text-emerald-100/80">{formatPersianNumber(state.groups.length)} گروه و انجمن فعال</div>
              </div>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
};
