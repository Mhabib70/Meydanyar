import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  Ban,
  CheckCircle2,
  Gavel,
  Trash2,
  VolumeX,
} from 'lucide-react';
import type { HamnavaStore } from '../../store/useHamnavaStore';
import type { ModerationCase } from '../../types/hamnava';
import {
  formatPersianNumber,
  getVerdictLabel,
  toPersianDigits,
} from '../../utils/hamnavaLogic';
import { AdminLayout } from '../layout/AdminLayout';
import { CalmBadge, CalmButton, MediaImage } from '../ui/CalmKit';

export const AdminCaseReviewView: React.FC<{ store: HamnavaStore }> = ({ store }) => {
  const {
    state,
    selectedCaseId,
    navigate,
    submitCaseVerdict,
    reopenCase,
  } = store;

  const currentCase = state.cases.find((c) => c.id === selectedCaseId) ?? state.cases[0];
  const [verdict, setVerdict] = useState<NonNullable<ModerationCase['verdict']>>(
    currentCase?.verdict ?? 'delete_warn'
  );
  const [auditNote, setAuditNote] = useState(currentCase?.auditNote ?? '');

  useEffect(() => {
    setVerdict(currentCase?.verdict ?? 'delete_warn');
    setAuditNote(currentCase?.auditNote ?? '');
  }, [currentCase?.id, currentCase?.verdict, currentCase?.auditNote]);

  if (!currentCase) return null;

  const caseIndex = state.cases.findIndex((item) => item.id === currentCase.id);

  const verdictOptions: {
    id: NonNullable<ModerationCase['verdict']>;
    title: string;
    desc: string;
    icon: React.ReactNode;
    danger?: boolean;
  }[] = [
    {
      id: 'delete_warn',
      title: 'حذف محتوا و اخطار',
      desc: 'پاک کردن دیدگاه و ثبت اخطار رسمی',
      icon: <Trash2 className="w-4 h-4" />,
    },
    {
      id: 'mute_24h',
      title: 'سکوت ۲۴ ساعته',
      desc: 'محدودیت موقت ارسال دیدگاه',
      icon: <VolumeX className="w-4 h-4" />,
    },
    {
      id: 'ban_permanent',
      title: 'مسدودسازی دائم',
      desc: 'بستن کامل حساب ربات هرزنامه',
      icon: <Ban className="w-4 h-4" />,
      danger: true,
    },
    {
      id: 'dismiss',
      title: 'رد گزارش',
      desc: 'محتوا مجاز است و پرونده بسته شود',
      icon: <CheckCircle2 className="w-4 h-4" />,
    },
  ];

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    submitCaseVerdict(currentCase.id, verdict, auditNote);
  };

  return (
    <AdminLayout
      store={store}
      title={
        <span>
          بررسی پرونده تخلف{' '}
          <span dir="ltr" className="inline-block font-mono">
            {currentCase.caseCode}
          </span>
        </span>
      }
      subtitle={`ثبت‌شده در ${currentCase.reportedAt} · ${formatPersianNumber(currentCase.reportCount)} گزارش کاربری`}
      headerRight={
        <CalmBadge tone={currentCase.status === 'pending' ? 'danger' : 'emerald'}>
          {currentCase.status === 'pending' ? 'در انتظار تصمیم ناظر' : 'حکم ثبت و مختومه شد'}
        </CalmBadge>
      }
    >
      {/* Back Row */}
      <div className="flex items-center justify-between gap-2">
        <CalmButton variant="secondary" size="sm" onClick={() => navigate('admin-posts')}>
          <ArrowRight className="w-4 h-4" />
          <span>بازگشت به صف نظارت</span>
        </CalmButton>
        <CalmBadge tone="neutral">پرونده {toPersianDigits(caseIndex + 1)} از {toPersianDigits(state.cases.length)}</CalmBadge>
      </div>

      {/* Top KPI Cards */}
      <section className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
        <div className="calm-card p-4 border-[#EBCED3]">
          <div className="text-[12px] text-[#8C2D3D] font-semibold">تعداد گزارش‌های کاربران</div>
          <div className="text-2xl font-extrabold text-[#8C2D3D] tabular-nums mt-1">
            {formatPersianNumber(currentCase.reportCount)} گزارش
          </div>
        </div>
        <div className="calm-card p-4">
          <div className="text-[12px] text-[#64736C] font-semibold">شاخص تشخیص هرزنامه</div>
          <div className="text-2xl font-extrabold text-[#111815] tabular-nums mt-1">
            {toPersianDigits(currentCase.spamProbability)}٪
          </div>
        </div>
        <div className="calm-card p-4">
          <div className="text-[12px] text-[#005437] font-semibold">اولویت بررسی</div>
          <div className="text-2xl font-extrabold text-[#006B47] mt-1">
            {currentCase.priority === 'urgent' ? 'فوری' : 'عادی'}
          </div>
        </div>
      </section>

      {/* Reported Content & Accused Profile */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-stretch">
        <section className="xl:col-span-8 calm-card p-5 space-y-4">
          <div className="flex items-start justify-between gap-2 flex-wrap">
            <div>
              <h2 className="text-[16px] font-extrabold text-[#111815]">
                محتوای گزارش‌شده و زمینه انتشار
              </h2>
              <p className="text-[12px] text-[#64736C]">
                دیدگاه ثبت‌شده زیر پست سنجاق‌شده «{currentCase.postTitle}»
              </p>
            </div>
            <CalmBadge tone={currentCase.priority === 'urgent' ? 'danger' : 'neutral'}>
              {currentCase.priority === 'urgent' ? 'اولویت فوری' : 'اولویت عادی'}
            </CalmBadge>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-stretch">
            <div className="md:col-span-7 p-4 rounded-xl bg-[#FBF4F5] border border-[#EBCED3] flex flex-col justify-between gap-3">
              <div>
                <div className="flex items-center justify-between text-[12px] mb-2">
                  <strong dir="ltr" className="text-[#8C2D3D] inline-block">
                    {currentCase.accusedHandle}
                  </strong>
                  <span className="text-[#64736C]">{currentCase.reportedAt}</span>
                </div>
                <p className="text-[13.5px] leading-relaxed text-[#111815]">
                  {currentCase.reportedComment}
                </p>
              </div>
              <div className="flex items-center gap-2 flex-wrap">
                <CalmBadge tone="neutral">{formatPersianNumber(currentCase.reportCount)} گزارش کاربری</CalmBadge>
                <CalmBadge tone="neutral">{currentCase.caseCode}</CalmBadge>
              </div>
            </div>

            <div className="md:col-span-5 p-3 rounded-xl bg-[#EFF7F2] border border-[#C6E2D2] flex flex-col justify-between">
              <div className="text-[11.5px] font-bold text-[#005437] mb-2">
                پست مرجع • {currentCase.postTitle}
              </div>
              <MediaImage
                src={currentCase.postImageUrl}
                alt={currentCase.postTitle}
                className="w-full h-32 object-cover rounded-lg border border-[#DEE5E0]"
              />
              <div className="mt-2">
                <div className="text-[13px] font-bold text-[#111815]">{currentCase.postTitle}</div>
                <div className="text-[11px] text-[#64736C]">{currentCase.postAuthor}</div>
              </div>
            </div>
          </div>

          <div>
            <div className="text-[13px] font-bold text-[#111815] mb-2">
              تفکیک {formatPersianNumber(currentCase.reportCount)} گزارش دریافتی از کاربران
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              {currentCase.reportBreakdown.map((item) => (
                <div
                  key={item.label}
                  className="px-3.5 py-2.5 rounded-lg bg-[#F4F7F5] border border-[#DEE5E0] flex items-center justify-between text-[12.5px]"
                >
                  <span className="font-semibold text-[#43504A]">{item.label}</span>
                  <span className="font-extrabold text-[#111815] tabular-nums">
                    {formatPersianNumber(item.count)}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Accused Account History */}
        <aside className="xl:col-span-4 calm-card p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-[15px] font-extrabold text-[#111815]">سوابق کاربر متهم</h2>
            <CalmBadge tone="danger">امتیاز اعتماد: {toPersianDigits(currentCase.accusedTrustScore)}</CalmBadge>
          </div>
          <div className="space-y-2.5 text-[13px]">
            <div className="p-3 rounded-xl bg-[#F4F7F5] border border-[#DEE5E0]">
              <div className="text-[11px] text-[#64736C]">شناسه حساب</div>
              <div dir="ltr" className="font-bold text-[#111815] mt-0.5 text-right">
                {currentCase.accusedHandle}
              </div>
            </div>
            <div className="p-3 rounded-xl bg-[#FBF4F5] border border-[#EBCED3]">
              <div className="text-[11px] text-[#8C2D3D]">اخطارهای اخیر</div>
              <div className="font-bold text-[#8C2D3D] mt-0.5">{currentCase.accusedWarnings}</div>
            </div>
            <div className="p-3 rounded-xl bg-[#F4F7F5] border border-[#DEE5E0]">
              <div className="text-[11px] text-[#64736C]">سن حساب</div>
              <div className="font-bold text-[#111815] mt-0.5">{currentCase.accusedAccountAge}</div>
            </div>
          </div>
        </aside>
      </div>

      {/* Verdict Decision Panel */}
      <form onSubmit={handleSubmit} className="calm-card p-5 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="text-[16px] font-extrabold text-[#111815]">
              پنل تصمیم‌گیری و صدور حکم ناظر
            </h2>
            <p className="text-[12px] text-[#64736C]">
              اقدام مناسب را انتخاب کرده و یادداشت داخلی برای ثبت در لاگ ممیزی بنویسید
            </p>
          </div>
          <Gavel className="w-5 h-5 text-[#006B47]" />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {verdictOptions.map((opt) => {
            const active = verdict === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => setVerdict(opt.id)}
                className={`p-3.5 rounded-xl border text-right transition-colors cursor-pointer ${
                  active
                    ? opt.danger
                      ? 'bg-[#F9ECEE] border-[#8C2D3D] text-[#8C2D3D]'
                      : 'bg-[#E1F2E9] border-[#006B47] text-[#005437]'
                    : 'bg-white border-[#D5DDD8] hover:bg-[#F7FAF8] text-[#111815]'
                }`}
              >
                <div className="flex items-center gap-2 font-bold text-[13px]">
                  {opt.icon}
                  <span>{opt.title}</span>
                </div>
                <p className="text-[11.5px] text-[#64736C] mt-1 leading-snug">{opt.desc}</p>
              </button>
            );
          })}
        </div>

        <div>
          <label className="block text-[12px] font-semibold text-[#43504A] mb-1.5">
            یادداشت داخلی ناظر (ثبت در تاریخچه ممیزی)
          </label>
          <textarea
            rows={3}
            value={auditNote}
            onChange={(e) => setAuditNote(e.target.value)}
            className="calm-input w-full p-3 text-[13px]"
          />
        </div>

        <div className="flex items-center justify-between gap-3 flex-wrap pt-2 border-t border-[#EDF2EE]">
          <div className="text-[12.5px]">
            <span className="text-[#64736C]">حکم انتخاب‌شده: </span>
            <strong className="text-[#006B47]">{getVerdictLabel(verdict)}</strong>
          </div>

          <div className="flex items-center gap-2">
            {currentCase.status === 'resolved' ? (
              <CalmButton type="button" variant="secondary" onClick={() => reopenCase(currentCase.id)}>
                بازگشایی مجدد پرونده
              </CalmButton>
            ) : (
              <CalmButton type="button" variant="secondary" onClick={() => navigate('admin-posts')}>
                انصراف
              </CalmButton>
            )}
            <CalmButton type="submit" variant="primary" size="md">
              ثبت حکم و بستن پرونده
            </CalmButton>
          </div>
        </div>
      </form>
    </AdminLayout>
  );
};
