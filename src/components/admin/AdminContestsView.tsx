import React, { useState } from 'react';
import {
  CheckCircle2,
  Eye,
  Plus,
  Shuffle,
  Trophy,
  X,
  XCircle,
} from 'lucide-react';
import { ASSETS } from '../../data/seedData';
import type { HamnavaStore } from '../../store/useHamnavaStore';
import type { ContestItem } from '../../types/hamnava';
import {
  evaluateContestStats,
  formatPersianNumber,
  toPersianDigits,
} from '../../utils/hamnavaLogic';
import { AdminLayout } from '../layout/AdminLayout';
import { CalmBadge, CalmButton, CalmSwitch } from '../ui/CalmKit';

const toDateTimeInput = (timestamp?: number): string => {
  if (!timestamp) return '';
  const date = new Date(timestamp);
  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
};

const fromDateTimeInput = (value: string): string | undefined => {
  if (!value) return undefined;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? undefined : date.toISOString();
};

export const AdminContestsView: React.FC<{ store: HamnavaStore }> = ({ store }) => {
  const {
    state,
    toggleContestFlag,
    runLotteryDraw,
    createContest,
    updateContest,
    gradeDescriptiveEntry,
    pushToast,
  } = store;

  const activeContest = state.contests.find((c) => c.status === 'active') ?? state.contests[0];
  const scheduledDescriptive = state.contests.find(
    (contest) => contest.questionType === 'descriptive' && contest.entries.some((entry) => entry.isCorrect === null)
  );

  const [createOpen, setCreateOpen] = useState(false);
  const [editingContestId, setEditingContestId] = useState<string | null>(null);
  const [detailsContestId, setDetailsContestId] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [questionText, setQuestionText] = useState('');
  const [qType, setQType] = useState<'mcq' | 'descriptive'>('mcq');
  const [prizeCount, setPrizeCount] = useState(5);
  const [prizeAmount, setPrizeAmount] = useState('۲,۰۰۰,۰۰۰ تومان');
  const [opt1, setOpt1] = useState('گزینه اول');
  const [opt2, setOpt2] = useState('گزینه دوم');
  const [opt3, setOpt3] = useState('گزینه سوم');
  const [opt4, setOpt4] = useState('گزینه چهارم');
  const [correctIdx, setCorrectIdx] = useState(0);
  const [startsAt, setStartsAt] = useState('');
  const [endsAt, setEndsAt] = useState('');

  if (!activeContest) return null;

  const { correctPercent, wrongPercent } = evaluateContestStats(activeContest);
  const totalOptVotes = Math.max(
    1,
    activeContest.options.reduce((s, o) => s + o.count, 0)
  );
  const pendingResponses = activeContest.entries.filter((entry) => entry.isCorrect === null).length;
  const responseBars = [
    { label: 'پاسخ درست', value: activeContest.correctCount, color: 'bg-[#006B47]' },
    { label: 'پاسخ نادرست', value: activeContest.wrongCount, color: 'bg-[#A86A75]' },
    { label: 'در انتظار داوری', value: pendingResponses, color: 'bg-[#8A5A10]' },
  ];
  const maxResponse = Math.max(1, ...responseBars.map((bar) => bar.value));

  const detailsContest = detailsContestId
    ? state.contests.find((contest) => contest.id === detailsContestId)
    : undefined;
  const eligibleEntries = activeContest.entries.filter((entry) => entry.isCorrect === true).length;
  const hasPendingEntries = activeContest.entries.some((entry) => entry.isCorrect === null);
  const canDrawActive = activeContest.status === 'active' && eligibleEntries > 0 && !hasPendingEntries;
  const detailsEligibleEntries = detailsContest?.entries.filter((entry) => entry.isCorrect === true).length ?? 0;
  const detailsHasPendingEntries = detailsContest?.entries.some((entry) => entry.isCorrect === null) ?? false;
  const canDrawDetails = detailsContest?.status === 'active' && detailsEligibleEntries > 0 && !detailsHasPendingEntries;

  const openCreate = () => {
    setEditingContestId(null);
    setTitle('');
    setQuestionText('');
    setQType('mcq');
    setPrizeCount(5);
    setPrizeAmount('۲,۰۰۰,۰۰۰ تومان');
    setOpt1('گزینه اول');
    setOpt2('گزینه دوم');
    setOpt3('گزینه سوم');
    setOpt4('گزینه چهارم');
    setCorrectIdx(0);
    setStartsAt('');
    setEndsAt('');
    setCreateOpen(true);
  };

  const openEdit = (contest: ContestItem) => {
    setEditingContestId(contest.id);
    setTitle(contest.title);
    setQuestionText(contest.questionText);
    setQType(contest.questionType);
    setPrizeCount(contest.prizeCount);
    setPrizeAmount(contest.prizeAmountLabel);
    setOpt1(contest.options[0]?.text ?? 'گزینه اول');
    setOpt2(contest.options[1]?.text ?? 'گزینه دوم');
    setOpt3(contest.options[2]?.text ?? 'گزینه سوم');
    setOpt4(contest.options[3]?.text ?? 'گزینه چهارم');
    setCorrectIdx(Math.max(0, contest.options.findIndex((option) => option.id === contest.correctOptionId)));
    setStartsAt(toDateTimeInput(contest.startsAt));
    setEndsAt(toDateTimeInput(contest.endsAt));
    setCreateOpen(true);
  };

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !questionText.trim()) {
      pushToast('عنوان و متن سوال را وارد کنید.', 'error');
      return;
    }
    const payload = {
      title,
      questionText,
      questionType: qType,
      prizeCount,
      prizeAmountLabel: prizeAmount,
      options: qType === 'mcq' ? [opt1, opt2, opt3, opt4] : [],
      correctIndex: correctIdx,
      imageUrl: ASSETS.rashtSquare,
      startsAt: fromDateTimeInput(startsAt),
      endsAt: fromDateTimeInput(endsAt),
    };
    if (editingContestId) updateContest(editingContestId, payload);
    else createContest(payload);
    setTitle('');
    setQuestionText('');
    setEditingContestId(null);
    setCreateOpen(false);
  };

  return (
    <AdminLayout
      store={store}
      title="مدیریت قرعه‌کشی و مسابقات"
      subtitle="آمار محرمانه گزینه‌ها، قفل امنیتی کلید پاسخ و موتور انتخاب تصادفی برندگان"
      headerRight={
        <CalmButton variant="primary" size="sm" onClick={openCreate}>
          <Plus className="w-4 h-4" />
          <span>ایجاد مسابقه جدید</span>
        </CalmButton>
      }
    >
      {/* KPIs */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="calm-card p-4">
          <div className="text-[12px] text-[#64736C] font-semibold">کل شرکت‌کنندگان</div>
          <div className="text-2xl font-extrabold tabular-nums mt-1">
            {formatPersianNumber(activeContest.participantsCount)}
          </div>
          <div className="text-[11px] font-semibold text-[#006B47] mt-0.5">داده زنده سامانه</div>
        </div>
        <div className="calm-card p-4 border-[#BBDCCB]">
          <div className="text-[12px] text-[#005437] font-semibold flex items-center gap-1">
            <CheckCircle2 className="w-3.5 h-3.5" />
            <span>پاسخ‌های درست</span>
          </div>
          <div className="text-2xl font-extrabold text-[#006B47] tabular-nums mt-1">
            {formatPersianNumber(activeContest.correctCount)}
          </div>
          <div className="text-[11px] text-[#64736C] mt-0.5 tabular-nums">
            {toPersianDigits(correctPercent)}٪ از کل پاسخ‌ها
          </div>
        </div>
        <div className="calm-card p-4 border-[#EBCED3]">
          <div className="text-[12px] text-[#8C2D3D] font-semibold flex items-center gap-1">
            <XCircle className="w-3.5 h-3.5" />
            <span>پاسخ‌های نادرست</span>
          </div>
          <div className="text-2xl font-extrabold text-[#8C2D3D] tabular-nums mt-1">
            {formatPersianNumber(activeContest.wrongCount)}
          </div>
          <div className="text-[11px] text-[#64736C] mt-0.5 tabular-nums">
            {toPersianDigits(wrongPercent)}٪ از کل پاسخ‌ها
          </div>
        </div>
        <div className="calm-card p-4">
          <div className="text-[12px] text-[#64736C] font-semibold">جایزه و برندگان</div>
          <div className="text-2xl font-extrabold tabular-nums mt-1">
            {activeContest.totalBudgetLabel}
          </div>
          <div className="text-[11px] text-[#64736C] mt-0.5">
            {toPersianDigits(activeContest.prizeCount)} برنده × {activeContest.prizeAmountLabel}
          </div>
        </div>
      </section>

      {/* Hourly Chart + Confidential Option Breakdown */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-stretch">
        <section className="xl:col-span-7 calm-card p-5 flex flex-col">
          <div className="flex items-start justify-between gap-2 mb-5">
            <div>
              <h2 className="text-[15.5px] font-extrabold text-[#111815]">
                وضعیت پاسخ‌های این دوره
              </h2>
              <p className="text-[12px] text-[#64736C]">
                شمارش زنده پاسخ‌های درست، نادرست و در انتظار داوری
              </p>
            </div>
            <CalmBadge tone="emerald">داده زنده سرور</CalmBadge>
          </div>
          <div className="flex-1 flex items-end justify-between gap-3 h-48 pt-3 pb-2 border-b border-[#EDF2EE]">
            {responseBars.map((bar) => (
              <div key={bar.label} className="flex-1 flex flex-col items-center justify-end h-full gap-2">
                <div className="text-[11px] font-bold tabular-nums text-[#005437]">{formatPersianNumber(bar.value)}</div>
                <div className="w-full max-w-[36px] bg-[#EEF3F0] rounded-t-md flex items-end h-full overflow-hidden">
                  <div
                    style={{ height: `${Math.max(4, (bar.value / maxResponse) * 100)}%` }}
                    className={`w-full rounded-t-md ${bar.color}`}
                  />
                </div>
                <span className="text-[11px] font-semibold text-[#64736C] text-center">{bar.label}</span>
              </div>
            ))}
          </div>
          <div className="mt-3 flex items-center gap-5 text-[12px] font-semibold">
            <span className="inline-flex items-center gap-1.5 text-[#005437]">
              <span className="w-2.5 h-2.5 rounded-full bg-[#006B47]" />
              پاسخ درست ({formatPersianNumber(activeContest.correctCount)})
            </span>
            <span className="inline-flex items-center gap-1.5 text-[#8C2D3D]">
              <span className="w-2.5 h-2.5 rounded-full bg-[#A86A75]" />
              پاسخ نادرست ({formatPersianNumber(activeContest.wrongCount)})
            </span>
          </div>
        </section>

        <section className="xl:col-span-5 calm-card p-5 space-y-4">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h2 className="text-[15.5px] font-extrabold text-[#111815]">
                آمار انتخاب گزینه‌ها (محرمانه مدیر)
              </h2>
              <p className="text-[11.5px] text-[#64736C]">فقط در پنل مدیریت قابل مشاهده است</p>
            </div>
            <Eye className="w-4 h-4 text-[#006B47]" />
          </div>

          <div className="space-y-3.5">
            {activeContest.options.map((opt) => {
              const pct = Math.round((opt.count / totalOptVotes) * 100);
              const isCorrect = opt.id === activeContest.correctOptionId;
              return (
                <div key={opt.id}>
                  <div className="flex items-center justify-between text-[12px] mb-1">
                    <span className={isCorrect ? 'font-bold text-[#005437]' : 'font-semibold text-[#43504A]'}>
                      گزینه {opt.shortLabel} {isCorrect ? '— کلید صحیح' : ''}
                    </span>
                    <span className="tabular-nums font-bold text-[#111815]">
                      {formatPersianNumber(opt.count)} · {toPersianDigits(pct)}٪
                    </span>
                  </div>
                  <div className="h-2.5 rounded-full bg-[#E5ECE7] overflow-hidden">
                    <div
                      style={{ width: `${pct}%` }}
                      className={`h-full rounded-full ${isCorrect ? 'bg-[#006B47]' : 'bg-[#A6B3AC]'}`}
                    />
                  </div>
                </div>
              );
            })}
          </div>

          <div className="pt-3 border-t border-[#EDF2EE] space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-[12.5px] font-semibold">قفل مخفی‌سازی کلید پاسخ</span>
              <CalmSwitch
                checked={activeContest.hideAnswerWhileActive}
                onChange={() => toggleContestFlag(activeContest.id, 'hideAnswerWhileActive')}
                label="قفل مخفی‌سازی کلید پاسخ"
              />
            </div>
            <div className="flex items-center justify-between">
              <span className="text-[12.5px] font-semibold">انتشار خودکار اسامی برندگان</span>
              <CalmSwitch
                checked={activeContest.autoPublishWinners}
                onChange={() => toggleContestFlag(activeContest.id, 'autoPublishWinners')}
                label="انتشار خودکار اسامی برندگان"
              />
            </div>
            <div className="flex items-center justify-between">
              <span className="text-[12.5px] font-semibold">یک ورود برای هر کاربر</span>
              <CalmSwitch
                checked={activeContest.oneEntryPerUser}
                onChange={() => toggleContestFlag(activeContest.id, 'oneEntryPerUser')}
                label="یک ورود برای هر کاربر"
              />
            </div>
            <CalmButton
              variant="primary"
              size="md"
              className="w-full mt-2"
              disabled={!canDrawActive}
              onClick={() => runLotteryDraw(activeContest.id)}
            >
              <Shuffle className="w-4 h-4" />
              <span>
                {activeContest.status === 'completed'
                  ? 'قرعه‌کشی این دوره انجام شد'
                  : hasPendingEntries
                    ? 'ابتدا پاسخ‌های تشریحی را داوری کنید'
                    : eligibleEntries === 0
                      ? 'پاسخ صحیح کافی برای قرعه‌کشی نیست'
                      : 'اجرای قرعه‌کشی تصادفی و انتشار برندگان'}
              </span>
            </CalmButton>
          </div>
        </section>
      </div>

      {/* Winners Reveal if Drawn */}
      {activeContest.winners.length > 0 && (
        <section className="calm-card p-5 bg-[#EFF8F3] border-[#A8D5BE]">
          <div className="flex items-center justify-between gap-2 flex-wrap mb-3">
            <div className="flex items-center gap-2 text-[15px] font-extrabold text-[#005437]">
              <Trophy className="w-5 h-5" />
              <span>برندگان قرعه‌کشی دوره {toPersianDigits(activeContest.cycleNumber)}</span>
            </div>
            {activeContest.drawSeed && (
              <span className="text-[11px] text-[#43504A]">
                Seed:{' '}
                <code dir="ltr" className="inline-block font-mono bg-white border border-[#A8D5BE] px-2 py-0.5 rounded text-[#005437]">
                  {activeContest.drawSeed}
                </code>
              </span>
            )}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
            {activeContest.winners.map((w) => (
              <div key={w.id} className="p-3 rounded-xl bg-white border border-[#A8D5BE]">
                <div className="text-[13px] font-bold text-[#111815]">{w.name}</div>
                <div className="text-[11px] text-[#64736C]">{w.city}</div>
                <div className="text-[11px] font-mono text-[#006B47] mt-1">{w.trackingCode}</div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Weekly Archive Table */}
      <section className="calm-card p-5 space-y-4">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <h2 className="text-[15.5px] font-extrabold text-[#111815]">
            فهرست مسابقات هفتگی (۱ تا ۲ بار در هفته)
          </h2>
          <CalmButton variant="soft" size="sm" onClick={openCreate}>
            + افزودن دوره جدید
          </CalmButton>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-right border-collapse min-w-[680px]">
            <thead>
              <tr className="border-b border-[#DEE5E0] text-[12px] text-[#64736C]">
                <th className="py-2.5 px-2 font-semibold">دوره و عنوان</th>
                <th className="py-2.5 px-2 font-semibold">نوع سوال</th>
                <th className="py-2.5 px-2 font-semibold">شرکت‌کننده</th>
                <th className="py-2.5 px-2 font-semibold">درست / نادرست</th>
                <th className="py-2.5 px-2 font-semibold">وضعیت</th>
                <th className="py-2.5 px-2 font-semibold text-left">عملیات</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EDF2EE]">
              {state.contests.map((c) => (
                <tr key={c.id} className="hover:bg-[#F9FBFA]">
                  <td className="py-3 px-2 text-[13px] font-bold text-[#111815]">
                    دوره {toPersianDigits(c.cycleNumber)} • {c.title}
                  </td>
                  <td className="py-3 px-2 text-[12.5px] text-[#43504A]">
                    {c.questionType === 'mcq' ? 'چهارگزینه‌ای' : 'تشریحی'}
                  </td>
                  <td className="py-3 px-2 text-[12.5px] tabular-nums font-semibold">
                    {formatPersianNumber(c.participantsCount)} نفر
                  </td>
                  <td className="py-3 px-2 text-[12.5px] tabular-nums">
                    {c.participantsCount > 0 ? (
                      <>
                        <span className="text-[#006B47] font-bold">{formatPersianNumber(c.correctCount)}</span>
                        {' / '}
                        <span className="text-[#8C2D3D] font-bold">{formatPersianNumber(c.wrongCount)}</span>
                      </>
                    ) : (
                      '—'
                    )}
                  </td>
                  <td className="py-3 px-2">
                    <CalmBadge
                      tone={
                        c.status === 'active'
                          ? 'emerald'
                          : c.status === 'scheduled'
                          ? 'neutral'
                          : 'warning'
                      }
                    >
                      {c.status === 'active'
                        ? 'در حال اجرا'
                        : c.status === 'scheduled'
                        ? 'زمان‌بندی‌شده'
                        : `پایان‌یافته (${toPersianDigits(c.winners.length)} برنده)`}
                    </CalmBadge>
                  </td>
                  <td className="py-3 px-2 text-left">
                    <div className="flex items-center justify-end gap-2">
                      <CalmButton size="sm" variant="secondary" onClick={() => setDetailsContestId(c.id)}>
                        مشاهده دوره
                      </CalmButton>
                      {c.status === 'scheduled' && (
                        <CalmButton size="sm" variant="primary" onClick={() => openEdit(c)}>
                          ویرایش سوال
                        </CalmButton>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Descriptive Answer Grading Queue */}
      {scheduledDescriptive && scheduledDescriptive.entries.length > 0 && (
        <section className="calm-card p-5 space-y-3">
          <h2 className="text-[15px] font-extrabold text-[#111815]">
            داوری پاسخ‌های تشریحی (دوره {toPersianDigits(scheduledDescriptive.cycleNumber)})
          </h2>
          {scheduledDescriptive.entries.filter((entry) => entry.isCorrect === null).map((en) => (
            <div
              key={en.id}
              className="p-3.5 rounded-xl bg-[#F7FAF8] border border-[#DEE5E0] flex flex-col sm:flex-row sm:items-center justify-between gap-3"
            >
              <div>
                <div className="text-[13px] font-bold text-[#111815]">
                  {en.userName} • {en.userCity}
                </div>
                <p className="text-[12.5px] text-[#43504A] mt-1">{en.descriptiveAnswer}</p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <CalmButton
                  size="sm"
                  variant={en.isCorrect === true ? 'primary' : 'soft'}
                  onClick={() => gradeDescriptiveEntry(scheduledDescriptive.id, en.id, true)}
                >
                  تایید
                </CalmButton>
                <CalmButton
                  size="sm"
                  variant={en.isCorrect === false ? 'danger-solid' : 'danger'}
                  onClick={() => gradeDescriptiveEntry(scheduledDescriptive.id, en.id, false)}
                >
                  رد
                </CalmButton>
              </div>
            </div>
          ))}
        </section>
      )}

      {detailsContest && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
          onClick={() => setDetailsContestId(null)}
        >
          <div
            onClick={(event) => event.stopPropagation()}
            className="calm-card w-full max-w-2xl p-5 space-y-4 max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="text-[16px] font-extrabold">دوره {toPersianDigits(detailsContest.cycleNumber)} • {detailsContest.title}</h3>
                <p className="text-[12px] text-[#64736C] mt-1">{detailsContest.questionText}</p>
              </div>
              <button type="button" onClick={() => setDetailsContestId(null)} aria-label="بستن" className="p-1 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="flex items-center gap-2 flex-wrap text-[12px]">
              <CalmBadge tone={detailsContest.status === 'active' ? 'emerald' : 'neutral'}>
                {detailsContest.status === 'active' ? 'در حال اجرا' : detailsContest.status === 'scheduled' ? 'زمان‌بندی‌شده' : 'پایان‌یافته'}
              </CalmBadge>
              <span className="text-[#64736C]">{formatPersianNumber(detailsContest.participantsCount)} شرکت‌کننده</span>
              <span className="text-[#64736C]">{formatPersianNumber(detailsContest.entries.length)} پاسخ ثبت‌شده</span>
            </div>
            {detailsContest.winners.length > 0 && (
              <section className="space-y-2">
                <h4 className="text-[14px] font-extrabold text-[#005437]">برندگان</h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {detailsContest.winners.map((winner) => (
                    <div key={winner.id} className="p-3 rounded-xl bg-[#EFF8F3] border border-[#A8D5BE]">
                      <div className="text-[13px] font-bold">{winner.name}</div>
                      <div className="text-[11px] text-[#64736C]">{winner.city} • {winner.trackingCode}</div>
                    </div>
                  ))}
                </div>
                {detailsContest.drawSeed && <code dir="ltr" className="text-[11px]">Seed: {detailsContest.drawSeed}</code>}
              </section>
            )}
            {detailsContest.entries.length > 0 && (
              <section className="space-y-2">
                <h4 className="text-[14px] font-extrabold">پاسخ‌های ثبت‌شده</h4>
                <div className="space-y-2 max-h-56 overflow-y-auto">
                  {detailsContest.entries.slice(0, 10).map((entry) => (
                    <div key={entry.id} className="p-3 rounded-xl bg-[#F7FAF8] border border-[#DEE5E0] text-[12px]">
                      <div className="font-bold">{entry.userName} • {entry.userCity}</div>
                      <div className="text-[#64736C] mt-1">{entry.descriptiveAnswer || entry.selectedOptionId || '—'}</div>
                      <div className="text-[11px] text-[#006B47] mt-1">{entry.trackingCode}</div>
                    </div>
                  ))}
                </div>
              </section>
            )}
            <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#EDF2EE]">
              <CalmButton type="button" variant="secondary" onClick={() => setDetailsContestId(null)}>
                بستن
              </CalmButton>
              {detailsContest.status === 'active' && (
                <CalmButton
                  type="button"
                  variant="primary"
                  disabled={!canDrawDetails}
                  onClick={() => {
                    runLotteryDraw(detailsContest.id);
                    setDetailsContestId(null);
                  }}
                >
                  <Shuffle className="w-4 h-4" />
                  <span>{canDrawDetails ? 'اجرای قرعه‌کشی' : 'قرعه‌کشی در دسترس نیست'}</span>
                </CalmButton>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Create Contest Modal */}
      {createOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
          onClick={() => setCreateOpen(false)}
        >
          <form
            onClick={(e) => e.stopPropagation()}
            onSubmit={handleCreate}
            className="calm-card w-full max-w-lg p-5 space-y-3.5 max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-[16px] font-extrabold">{editingContestId ? 'ویرایش مسابقه' : 'ایجاد و فعال‌سازی مسابقه جدید'}</h3>
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                aria-label="بستن"
                className="p-1 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="عنوان مسابقه"
              className="calm-input w-full h-10 px-3 text-[13px]"
            />
            <textarea
              rows={3}
              value={questionText}
              onChange={(e) => setQuestionText(e.target.value)}
              placeholder="متن کامل سوال مسابقه..."
              className="calm-input w-full p-3 text-[13px]"
            />
            <div className="grid grid-cols-3 gap-2">
              <select
                value={qType}
                onChange={(e) => setQType(e.target.value as typeof qType)}
                className="calm-input h-10 px-2 text-[12.5px]"
              >
                <option value="mcq">چهارگزینه‌ای</option>
                <option value="descriptive">تشریحی</option>
              </select>
              <input
                type="number"
                min={1}
                max={20}
                value={prizeCount}
                onChange={(e) => setPrizeCount(Number(e.target.value))}
                className="calm-input h-10 px-3 text-[12.5px]"
                aria-label="تعداد برندگان"
              />
              <input
                type="text"
                value={prizeAmount}
                onChange={(e) => setPrizeAmount(e.target.value)}
                className="calm-input h-10 px-3 text-[12.5px]"
                aria-label="مبلغ جایزه"
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <label className="text-[11.5px] font-semibold text-[#43504A]">
                شروع (خالی = بلافاصله)
                <input
                  type="datetime-local"
                  value={startsAt}
                  onChange={(event) => setStartsAt(event.target.value)}
                  className="calm-input w-full h-10 px-3 mt-1 text-[12px]"
                />
              </label>
              <label className="text-[11.5px] font-semibold text-[#43504A]">
                پایان
                <input
                  type="datetime-local"
                  value={endsAt}
                  onChange={(event) => setEndsAt(event.target.value)}
                  className="calm-input w-full h-10 px-3 mt-1 text-[12px]"
                />
              </label>
            </div>
            {qType === 'mcq' && (
              <div className="space-y-2">
                {[
                  { val: opt1, set: setOpt1, idx: 0 },
                  { val: opt2, set: setOpt2, idx: 1 },
                  { val: opt3, set: setOpt3, idx: 2 },
                  { val: opt4, set: setOpt4, idx: 3 },
                ].map((o) => (
                  <div key={o.idx} className="flex items-center gap-2">
                    <input
                      type="radio"
                      name="correctOpt"
                      checked={correctIdx === o.idx}
                      onChange={() => setCorrectIdx(o.idx)}
                      aria-label={`انتخاب گزینه ${o.idx + 1} به‌عنوان کلید صحیح`}
                    />
                    <input
                      type="text"
                      value={o.val}
                      onChange={(e) => o.set(e.target.value)}
                      className="calm-input flex-1 h-9 px-3 text-[12.5px]"
                    />
                  </div>
                ))}
                <p className="text-[11px] text-[#64736C]">
                  دایره کنار گزینه صحیح را علامت بزنید (تا پایان مسابقه مخفی می‌ماند).
                </p>
              </div>
            )}
            <div className="flex items-center justify-end gap-2 pt-2">
              <CalmButton type="button" variant="secondary" onClick={() => setCreateOpen(false)}>
                انصراف
              </CalmButton>
              <CalmButton type="submit" variant="primary">
                {editingContestId ? 'ذخیره تغییرات' : 'ایجاد و فعال‌سازی مسابقه'}
              </CalmButton>
            </div>
          </form>
        </div>
      )}
    </AdminLayout>
  );
};
