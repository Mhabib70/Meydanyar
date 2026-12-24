import React from 'react';
import {
  Clock,
  FileImage,
  MessageSquare,
  Trophy,
  Users,
} from 'lucide-react';
import type { HamnavaStore } from '../../store/useHamnavaStore';
import { formatPersianNumber, toPersianDigits } from '../../utils/hamnavaLogic';
import { AdminLayout } from '../layout/AdminLayout';
import { CalmBadge, CalmButton } from '../ui/CalmKit';

export const AdminDashboardView: React.FC<{ store: HamnavaStore }> = ({ store }) => {
  const { state, navigate, reviewGroupStatus } = store;

  const activeContest = state.contests.find((c) => c.status === 'active') ?? state.contests[0];
  const pendingGroups = state.groups.filter((g) => g.status === 'pending');
  const openCases = state.cases.filter((c) => c.status === 'pending');
  const openGroupReports = state.groupReports.filter((report) => report.status === 'open');
  const totalMessages = state.groups.reduce((sum, group) => sum + group.messagesToday, 0);
  const totalContestEntries = state.contests.reduce((sum, contest) => sum + contest.entries.length, 0);
  const engagementBars = [
    { label: 'پست‌ها', value: state.posts.length },
    { label: 'پیام‌های گروهی', value: totalMessages },
    { label: 'پاسخ مسابقات', value: totalContestEntries },
  ];
  const maxEngagement = Math.max(1, ...engagementBars.map((bar) => bar.value));
  const regionalStats = Object.entries(
    state.users.reduce<Record<string, { count: number; online: number }>>((accumulator, user) => {
      const city = user.city.split('،')[0] || 'نامشخص';
      const current = accumulator[city] ?? { count: 0, online: 0 };
      accumulator[city] = { count: current.count + 1, online: current.online + (user.isOnline ? 1 : 0) };
      return accumulator;
    }, {})
  )
    .map(([label, stats]) => ({
      label,
      ...stats,
      percent: state.users.length ? Math.round((stats.count / state.users.length) * 100) : 0,
    }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 5);
  const openQueueCount = openCases.length + pendingGroups.length + openGroupReports.length;

  const kpis = [
    {
      label: 'کاربران فعال کل',
      value: formatPersianNumber(state.users.length),
      sub: 'کاربر در سامانه',
      icon: <Users className="w-4 h-4 text-[#006B47]" />,
      accent: 'text-[#006B47]',
    },
    {
      label: 'پست‌ها و تصاویر',
      value: formatPersianNumber(state.posts.length),
      sub: 'پست در سامانه',
      icon: <FileImage className="w-4 h-4 text-[#006B47]" />,
      accent: 'text-[#43504A]',
    },
    {
      label: 'گروه‌ها و پیام‌ها',
      value: formatPersianNumber(totalMessages),
      sub: `${formatPersianNumber(state.groups.length)} گروه فعال تجمعات`,
      icon: <MessageSquare className="w-4 h-4 text-[#006B47]" />,
      accent: 'text-[#43504A]',
    },
    {
      label: 'مسابقات و قرعه‌کشی',
      value: formatPersianNumber(activeContest?.participantsCount ?? 0),
      sub: `دوره ${toPersianDigits(activeContest?.cycleNumber ?? 0)} • ${formatPersianNumber(activeContest?.correctCount ?? 0)} درست`,
      icon: <Trophy className="w-4 h-4 text-[#006B47]" />,
      accent: 'text-[#006B47]',
    },
  ];

  return (
    <AdminLayout
      store={store}
      title="میدان یار • مرکز فرماندهی و مدیریت کلان"
      subtitle="داشبورد یکپارچه نظارت، کاربران، تجمعات و سامانه مسابقات"
    >
      {/* KPI Strip */}
      <section className="grid grid-cols-2 xl:grid-cols-4 gap-3.5">
        {kpis.map((k) => (
          <div key={k.label} className="calm-card p-4">
            <div className="flex items-center justify-between text-[12px] font-semibold text-[#64736C]">
              <span>{k.label}</span>
              {k.icon}
            </div>
            <div className="text-2xl sm:text-[28px] font-extrabold text-[#111815] mt-2 tabular-nums">
              {k.value}
            </div>
            <div className={`text-[11.5px] font-semibold mt-1 tabular-nums ${k.accent}`}>
              {k.sub}
            </div>
          </div>
        ))}
      </section>

      {/* Main Analytics + Urgent Queue */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-stretch">
        {/* 7-Day Growth Chart (7 cols) */}
        <section className="xl:col-span-7 calm-card p-5 flex flex-col">
          <div className="flex items-start justify-between gap-2 mb-5">
            <div>
              <h2 className="text-[16px] font-extrabold text-[#111815]">
                ترکیب فعالیت‌های فعلی سامانه
              </h2>
              <p className="text-[12px] text-[#64736C] mt-0.5">
                تعداد واقعی پست‌ها، پیام‌های گروهی و پاسخ‌های ثبت‌شده در مسابقات
              </p>
            </div>
            <CalmBadge tone="emerald">{formatPersianNumber(state.posts.length + totalMessages + totalContestEntries)} تعامل</CalmBadge>
          </div>

          <div className="flex-1 flex items-end justify-between gap-3 h-52 pt-4 pb-2 border-b border-[#EDF2EE]">
            {engagementBars.map((bar) => (
              <div key={bar.label} className="flex-1 flex flex-col items-center justify-end h-full gap-2">
                <div className="text-[11px] font-bold tabular-nums text-[#005437]">{formatPersianNumber(bar.value)}</div>
                <div className="w-full max-w-[38px] bg-[#EEF3F0] rounded-t-md flex items-end h-full overflow-hidden">
                  <div
                    style={{ height: `${Math.max(4, (bar.value / maxEngagement) * 100)}%` }}
                    className="w-full rounded-t-md bg-[#006B47] transition-all"
                  />
                </div>
                <span className="text-[11px] whitespace-nowrap text-[#64736C]">{bar.label}</span>
              </div>
            ))}
          </div>
        </section>

        {/* Urgent Actions Queue (5 cols) */}
        <section className="xl:col-span-5 calm-card p-5 flex flex-col gap-3">
          <div className="flex items-center justify-between">
            <h2 className="text-[16px] font-extrabold text-[#111815]">صف اقدامات فوری مدیر</h2>
            <CalmBadge tone="danger">{toPersianDigits(openQueueCount)} مورد باز</CalmBadge>
          </div>

          <div className="space-y-2.5">
            {pendingGroups[0] && (
              <div className="p-3.5 rounded-xl bg-[#F4F7F5] border border-[#E2EAE4] flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-[13px] font-bold text-[#111815] truncate">
                    تایید گروه «{pendingGroups[0].name}»
                  </div>
                  <div className="text-[11px] text-[#64736C]">درخواست از {pendingGroups[0].adminName}</div>
                </div>
                <CalmButton
                  size="sm"
                  variant="primary"
                  onClick={() => reviewGroupStatus(pendingGroups[0].id, 'approved')}
                >
                  تایید
                </CalmButton>
              </div>
            )}

            <div className="p-3.5 rounded-xl bg-[#F4F7F5] border border-[#E2EAE4] flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="text-[13px] font-bold text-[#111815] truncate">
                  بررسی {toPersianDigits(openCases.length)} پرونده گزارش محتوا
                </div>
                <div className="text-[11px] text-[#64736C]">بخش کاوش و دیدگاه‌ها</div>
              </div>
              <CalmButton
                size="sm"
                variant="secondary"
                onClick={() => {
                  const firstCase = openCases[0];
                  if (firstCase) navigate('admin-case-review', { caseId: firstCase.id });
                }}
              >
                بررسی
              </CalmButton>
            </div>

            <div className="p-3.5 rounded-xl bg-[#F4F7F5] border border-[#E2EAE4] flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="text-[13px] font-bold text-[#111815] truncate">
                  مدیریت مسابقه آنلاین دوره {toPersianDigits(activeContest?.cycleNumber ?? 0)}
                </div>
                <div className="text-[11px] text-[#64736C] tabular-nums">
                  {formatPersianNumber(activeContest?.participantsCount ?? 0)} شرکت‌کننده • کلید مخفی
                </div>
              </div>
              <CalmButton
                size="sm"
                variant="soft"
                onClick={() => navigate('admin-contests')}
              >
                ورود
              </CalmButton>
            </div>

            <div className="p-3.5 rounded-xl bg-[#F4F7F5] border border-[#E2EAE4] flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="text-[13px] font-bold text-[#111815] truncate">
                  بازبینی گزارش‌های گروه «{openGroupReports[0]?.groupName ?? 'بدون گزارش باز'}»
                </div>
                <div className="text-[11px] text-[#64736C]">{formatPersianNumber(openGroupReports[0]?.reportsCount ?? 0)} گزارش باز</div>
              </div>
              <CalmButton
                size="sm"
                variant="secondary"
                onClick={() => navigate('admin-groups')}
              >
                مشاهده
              </CalmButton>
            </div>
          </div>
        </section>
      </div>

      {/* Bottom Row: Regional Distribution + Live Event Feed */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-stretch">
        <section className="xl:col-span-6 calm-card p-5">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-[15px] font-extrabold text-[#111815]">
                پراکندگی تجمعات و کاربران آنلاین
              </h2>
              <p className="text-[12px] text-[#64736C]">استان‌ها و کانون‌های فعال امشب</p>
            </div>
            <CalmBadge tone="emerald">به‌روزرسانی زنده</CalmBadge>
          </div>
          <div className="space-y-4">
            {regionalStats.length === 0 ? (
              <p className="text-[12px] text-[#64736C]">کاربری برای نمایش پراکندگی ثبت نشده است.</p>
            ) : regionalStats.map((region) => (
              <div key={region.label}>
                <div className="flex items-center justify-between text-[12.5px] mb-1.5">
                  <span className="font-bold text-[#111815]">{region.label}</span>
                  <span className="text-[#006B47] font-semibold tabular-nums">
                    {formatPersianNumber(region.count)} کاربر • {formatPersianNumber(region.online)} آنلاین ({toPersianDigits(region.percent)}٪)
                  </span>
                </div>
                <div className="h-2.5 rounded-full bg-[#E5ECE7] overflow-hidden">
                  <div
                    style={{ width: `${region.percent}%` }}
                    className="h-full rounded-full bg-[#006B47]"
                  />
                </div>
              </div>
            ))}
          </div>
        </section>

        <section className="xl:col-span-6 calm-card p-5">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-[15px] font-extrabold text-[#111815]">
                آخرین رویدادهای زنده سامانه
              </h2>
              <p className="text-[12px] text-[#64736C]">گزارش لحظه‌ای عملیات کاربران و ناظران</p>
            </div>
            <Clock className="w-4 h-4 text-[#006B47]" />
          </div>
          <div className="divide-y divide-[#EDF2EE]">
            {state.auditLogs.slice(0, 5).map((log) => (
              <div key={log.id} className="py-3 flex items-center justify-between gap-3 text-[12.5px]">
                <span className="text-[#1D2722] font-medium truncate">{log.action}</span>
                <span className="text-[11px] text-[#64736C] whitespace-nowrap">{log.createdAt}</span>
              </div>
            ))}
          </div>
        </section>
      </div>
    </AdminLayout>
  );
};
