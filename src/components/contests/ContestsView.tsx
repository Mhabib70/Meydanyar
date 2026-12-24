import React, { useState } from 'react';
import {
  CheckCircle2,
  Clock,
  EyeOff,
  Lock,
  ShieldCheck,
  Trophy,
  Users,
  XCircle,
} from 'lucide-react';
import { ASSETS } from '../../data/seedData';
import type { HamnavaStore } from '../../store/useHamnavaStore';
import {
  evaluateContestStats,
  formatCountdown,
  formatPersianNumber,
  toPersianDigits,
} from '../../utils/hamnavaLogic';
import {
  CalmBadge,
  CalmButton,
  FramedAvatar,
  MediaImage,
} from '../ui/CalmKit';

const getNameInitials = (name: string): string => {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[parts.length - 1][0]}`;
  }
  return name.trim().slice(0, 2);
};

export const ContestsView: React.FC<{ store: HamnavaStore }> = ({ store }) => {
  const { state, submitContestAnswer, pushToast } = store;

  const activeContests = state.contests.filter((contest) => contest.status === 'active');
  const scheduledContests = state.contests.filter((contest) => contest.status === 'scheduled');
  const selectableContests = [...activeContests, ...scheduledContests];
  const [selectedContestId, setSelectedContestId] = useState('');
  const activeContest = selectableContests.find((contest) => contest.id === selectedContestId) ?? selectableContests[0] ?? state.contests[0];
  const completedContests = state.contests.filter((contest) => contest.status === 'completed');
  const correctAnswers = state.contests.reduce(
    (total, contest) => total + contest.entries.filter((entry) => entry.userId === state.currentUser.id && entry.isCorrect === true).length,
    0
  );

  const [tab, setTab] = useState<'active' | 'results'>('active');
  const [selectedOption, setSelectedOption] = useState<string>('');
  const [descriptiveText, setDescriptiveText] = useState<string>('');
  const [localError, setLocalError] = useState<string>('');
  const [drawVerification, setDrawVerification] = useState<Record<string, boolean | null>>({});

  const verifyDraw = async (contestId: string) => {
    try {
      const response = await fetch(`/api/contests/${contestId}/draw-verification`);
      const result = await response.json() as { available?: boolean; verified?: boolean };
      if (!response.ok || !result.available) {
        pushToast('اثبات قرعه‌کشی هنوز عمومی نشده است.', 'info');
        return;
      }
      setDrawVerification((previous) => ({ ...previous, [contestId]: Boolean(result.verified) }));
      pushToast(result.verified ? 'اثبات قرعه‌کشی معتبر است.' : 'اثبات قرعه‌کشی معتبر نیست.', result.verified ? 'success' : 'error');
    } catch {
      pushToast('بررسی اثبات قرعه‌کشی انجام نشد.', 'error');
    }
  };

  if (!activeContest) return null;

  const { correctPercent, wrongPercent } = evaluateContestStats(activeContest);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError('');
    if (activeContest.status !== 'active') {
      setLocalError('این مسابقه در حال اجرا نیست.');
      return;
    }
    if (activeContest.questionType === 'mcq') {
      if (!selectedOption) {
        setLocalError('لطفاً یکی از گزینه‌ها را انتخاب کنید.');
        return;
      }
      const res = await submitContestAnswer(activeContest.id, { selectedOptionId: selectedOption });
      if (!res.ok && res.error) setLocalError(res.error);
    } else {
      if (descriptiveText.trim().length < 10) {
        setLocalError('پاسخ تشریحی باید حداقل ۱۰ نویسه باشد.');
        return;
      }
      const res = await submitContestAnswer(activeContest.id, {
        descriptiveAnswer: descriptiveText.trim(),
      });
      if (res.ok) {
        setDescriptiveText('');
      } else if (res.error) {
        setLocalError(res.error);
      }
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
      {/* Right Column: Overview & Transparency Rules */}
      <aside className="hidden lg:flex lg:col-span-3 flex-col gap-4 sticky top-20">
        <section className="calm-card overflow-hidden">
          <div className="relative h-32 bg-[#E8F1EC]">
            <MediaImage
              src={ASSETS.contestBanner}
              alt="برنامه هفتگی قرعه‌کشی و مسابقات میدان یار"
              className="w-full h-full object-cover"
            />
            <div className="absolute bottom-2.5 right-2.5">
              <CalmBadge tone="emerald">۱ تا ۲ بار در هفته</CalmBadge>
            </div>
          </div>
          <div className="p-4">
            <h2 className="text-[15px] font-extrabold text-[#111815]">قرعه‌کشی و مسابقات</h2>
            <p className="mt-1.5 text-[12px] text-[#64736C] leading-relaxed">
              هر هفته در موضوعات فرهنگ، تاریخ، ایران و تجمعات همبستگی مسابقه برگزار می‌شود و به برگزیدگان از میان پاسخ‌های درست جایزه اهدا می‌گردد.
            </p>
            <div className="mt-4 pt-3 border-t border-[#EDF2EE] grid grid-cols-2 gap-2">
              <div>
                <div className="text-[11px] text-[#64736C]">مشارکت‌های شما</div>
                <div className="text-[15px] font-extrabold tabular-nums">
                  {formatPersianNumber(state.currentUser.contestsEntered)} دوره
                </div>
              </div>
              <div>
                <div className="text-[11px] text-[#64736C]">پاسخ‌های درست</div>
                <div className="text-[15px] font-extrabold text-[#006B47] tabular-nums">{formatPersianNumber(correctAnswers)} مورد</div>
              </div>
            </div>
            <div className="mt-3 p-3 rounded-xl bg-[#F4F8F6] border border-[#DEE7E1]">
              <div className="text-[11.5px] font-bold text-[#005437]">مسابقه بعدی این هفته</div>
              <div className="text-[11px] text-[#43504A] mt-0.5">{activeContest.scheduleLabel}</div>
            </div>
          </div>
        </section>

        <section className="calm-card p-4 space-y-3">
          <div className="flex items-center gap-2 text-[13.5px] font-bold text-[#111815]">
            <ShieldCheck className="w-4 h-4 text-[#006B47]" />
            <span>قوانین شفافیت مسابقه</span>
          </div>
          <div className="space-y-2.5 text-[12px] text-[#43504A] leading-relaxed">
            <div className="flex items-start gap-2">
              <Lock className="w-3.5 h-3.5 text-[#006B47] mt-1 shrink-0" />
              <span>جواب صحیح تا لحظه پایان مهلت مسابقه برای حفظ عدالت کاملاً مخفی می‌ماند.</span>
            </div>
            <div className="flex items-start gap-2">
              <Users className="w-3.5 h-3.5 text-[#006B47] mt-1 shrink-0" />
              <span>آمار تعداد شرکت‌کنندگان، پاسخ‌های درست و نادرست به‌صورت آنلاین و لحظه‌ای به‌روزرسانی می‌شود.</span>
            </div>
            <div className="flex items-start gap-2">
              <Trophy className="w-3.5 h-3.5 text-[#006B47] mt-1 shrink-0" />
              <span>قرعه‌کشی بلافاصله پس از اتمام زمان بین پاسخ‌دهندگان صحیح انجام و اسامی برندگان منتشر می‌شود.</span>
            </div>
          </div>
        </section>
      </aside>

      {/* Center Content (6 cols) */}
      <div className="lg:col-span-6 flex flex-col gap-4">
        {/* Mobile Hero Banner */}
        <section className="lg:hidden calm-card overflow-hidden">
          <div className="relative h-36 bg-[#E8F1EC]">
            <MediaImage
              src={ASSETS.contestBanner}
              alt="برنامه هفتگی قرعه‌کشی و مسابقات"
              className="w-full h-full object-cover"
            />
            <div className="absolute bottom-2.5 right-2.5">
              <CalmBadge tone="emerald">
                مسابقه آنلاین • دوره {toPersianDigits(activeContest.cycleNumber)}
              </CalmBadge>
            </div>
            <div className="absolute bottom-2.5 left-2.5">
              <CalmBadge tone="danger" className="tabular-nums">
                {formatCountdown(activeContest.remainingSeconds)}
              </CalmBadge>
            </div>
          </div>
          <div className="p-4 flex items-center justify-between gap-2">
            <div>
              <h1 className="text-[16px] font-extrabold text-[#111815]">برنامه هفتگی قرعه‌کشی و مسابقات</h1>
              <p className="text-[12px] text-[#64736C] mt-0.5">
                ۱ تا ۲ بار در هفته • {toPersianDigits(activeContest.prizeCount)} برنده {activeContest.prizeAmountLabel}
              </p>
            </div>
            <Trophy className="w-6 h-6 text-[#006B47] shrink-0" />
          </div>
        </section>

        {/* Main Segmented Tab Switch */}
        <div
          role="tablist"
          aria-label="بخش‌های مسابقات"
          className="grid grid-cols-2 gap-2"
        >
          <button
            role="tab"
            aria-selected={tab === 'active'}
            type="button"
            onClick={() => setTab('active')}
            className={`calm-control h-11 text-[13px] font-bold cursor-pointer ${
              tab === 'active'
                ? 'bg-[#E1F2E9] text-[#005437] border-[#A8D5BE]'
                : 'bg-white text-[#43504A]'
            }`}
          >
            مسابقات جاری و زمان‌بندی‌شده
          </button>
          <button
            role="tab"
            aria-selected={tab === 'results'}
            type="button"
            onClick={() => setTab('results')}
            className={`calm-control h-11 text-[13px] font-bold cursor-pointer ${
              tab === 'results'
                ? 'bg-[#E1F2E9] text-[#005437] border-[#A8D5BE]'
                : 'bg-white text-[#43504A]'
            }`}
          >
            نتایج و برندگان دوره‌های قبل
          </button>
        </div>

        {tab === 'active' ? (
          selectableContests.length === 0 ? (
            <section className="calm-card p-6 text-center space-y-3">
              <h2 className="text-[16px] font-extrabold text-[#111815]">هیچ مسابقه فعالی در حال اجرا نیست</h2>
              <p className="text-[12.5px] text-[#64736C]">می‌توانید نتایج دوره‌های گذشته و برندگان را ببینید.</p>
              <CalmButton variant="primary" size="sm" onClick={() => setTab('results')}>
                مشاهده نتایج دوره‌ها
              </CalmButton>
            </section>
          ) : (
          <>
            {/* Live Stats Card */}
            <section className="calm-card p-4 sm:p-5 space-y-4">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="flex items-center gap-2 flex-wrap">
                  <CalmBadge tone={activeContest.status === 'active' ? 'emerald' : 'neutral'}>
                    {activeContest.status === 'active'
                      ? 'در حال برگزاری • آنلاین'
                      : activeContest.status === 'scheduled'
                      ? 'زمان‌بندی‌شده'
                      : 'پایان‌یافته'}
                  </CalmBadge>
                  <CalmBadge tone="neutral">
                    دوره {toPersianDigits(activeContest.cycleNumber)} ویژه شب همبستگی
                  </CalmBadge>
                </div>
                <CalmBadge tone="danger" className="tabular-nums">
                  <Clock className="w-3.5 h-3.5" />
                  <span>زمان باقی‌مانده: {formatCountdown(activeContest.remainingSeconds)}</span>
                </CalmBadge>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                <div className="p-3 rounded-xl bg-[#F4F7F5] border border-[#DEE5E0]">
                  <div className="text-[11px] text-[#64736C] flex items-center gap-1">
                    <Users className="w-3.5 h-3.5" />
                    <span>کل شرکت‌کنندگان</span>
                  </div>
                  <div className="text-lg font-extrabold text-[#111815] mt-1 tabular-nums">
                    {formatPersianNumber(activeContest.participantsCount)} نفر
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-[#EFF8F3] border-[#BBDCCB] border">
                  <div className="text-[11px] text-[#005437] flex items-center gap-1">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>پاسخ‌های درست</span>
                  </div>
                  <div className="text-lg font-extrabold text-[#006B47] mt-1 tabular-nums">
                    {formatPersianNumber(activeContest.correctCount)} نفر
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-[#F9ECEE] border border-[#EBCED3]">
                  <div className="text-[11px] text-[#8C2D3D] flex items-center gap-1">
                    <XCircle className="w-3.5 h-3.5" />
                    <span>پاسخ‌های نادرست</span>
                  </div>
                  <div className="text-lg font-extrabold text-[#8C2D3D] mt-1 tabular-nums">
                    {formatPersianNumber(activeContest.wrongCount)} نفر
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-[#F4F7F5] border border-[#DEE5E0]">
                  <div className="text-[11px] text-[#64736C] flex items-center gap-1">
                    <Trophy className="w-3.5 h-3.5" />
                    <span>سهمیه برندگان</span>
                  </div>
                  <div className="text-lg font-extrabold text-[#111815] mt-1 tabular-nums">
                    {toPersianDigits(activeContest.prizeCount)} برنده
                  </div>
                </div>
              </div>

              {/* Correct / Wrong Ratio Bar */}
              <div>
                <div className="flex items-center justify-between text-[11.5px] font-semibold mb-1.5 tabular-nums">
                  <span className="text-[#43504A]">
                    نسبت پاسخ‌های درست و نادرست ثبت‌شده تا این لحظه (بدون نمایش کلید پاسخ)
                  </span>
                  <span className="whitespace-nowrap">
                    <span className="text-[#006B47]">{toPersianDigits(correctPercent)}٪ درست</span>
                    {' · '}
                    <span className="text-[#8C2D3D]">{toPersianDigits(wrongPercent)}٪ نادرست</span>
                  </span>
                </div>
                <div className="h-2.5 rounded-full bg-[#E5ECE7] overflow-hidden flex">
                  <div
                    style={{ width: `${correctPercent}%` }}
                    className="bg-[#006B47] h-full transition-all"
                  />
                  <div
                    style={{ width: `${wrongPercent}%` }}
                    className="bg-[#8C2D3D] h-full transition-all"
                  />
                </div>
              </div>

              <div className="p-3.5 rounded-xl bg-[#EFF7F2] border border-[#C6E2D2] flex items-center gap-3">
                <div className="w-10 h-10 rounded-lg bg-[#006B47] text-white flex items-center justify-center shrink-0">
                  <Trophy className="w-5 h-5" />
                </div>
                <div className="text-[12.5px]">
                  <div className="font-bold text-[#005437]">
                    جایزه این دوره: {toPersianDigits(activeContest.prizeCount)} جایزه {activeContest.prizeAmountLabel} + نشان ویژه میدان یار
                  </div>
                  <div className="text-[#43504A] text-[11.5px] mt-0.5">
                    قرعه‌کشی به‌صورت زنده پس از پایان شمارش معکوس بین تمام پاسخ‌دهندگان درست انجام می‌شود.
                  </div>
                </div>
              </div>
            </section>

            {/* Hidden Answer Notice */}
            {activeContest.hideAnswerWhileActive && activeContest.status === 'active' && (
              <div className="calm-card p-3.5 bg-[#F8FAF8] flex items-center gap-3">
                <EyeOff className="w-5 h-5 text-[#43504A] shrink-0" />
                <div className="text-[12.5px] leading-relaxed">
                  <strong className="text-[#111815]">پاسخ صحیح در حال حاضر مخفی است.</strong>{' '}
                  <span className="text-[#43504A]">
                    تا زمانی که مسابقه در حال اجراست، کلید پاسخ صحیح و گزینه برنده به هیچ کاربری نمایش داده نمی‌شود. پس از پایان مهلت، پاسخ صحیح و اسامی برندگان برای همه منتشر خواهد شد.
                  </span>
                </div>
              </div>
            )}

            {/* Question Card */}
            <form onSubmit={handleSubmit} className="calm-card p-4 sm:p-5 space-y-4">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <h2 className="text-[15.5px] font-extrabold text-[#111815]">سوال مسابقه این هفته</h2>
                {selectableContests.length > 0 && (
                  <select
                    value={activeContest.id}
                    onChange={(event) => {
                      setSelectedContestId(event.target.value);
                      setSelectedOption('');
                      setDescriptiveText('');
                      setLocalError('');
                    }}
                    aria-label="انتخاب مسابقه"
                    className="calm-input h-9 px-3 text-[12px] font-semibold"
                  >
                    {selectableContests.map((contest) => (
                      <option key={contest.id} value={contest.id}>
                        دوره {toPersianDigits(contest.cycleNumber)} • {contest.title}
                      </option>
                    ))}
                  </select>
                )}
              </div>

              <div className="overflow-hidden rounded-xl border border-[#DEE5E0]">
                <MediaImage
                  src={activeContest.imageUrl}
                  alt={activeContest.title}
                  className="w-full h-48 sm:h-56 object-cover"
                />
                <div className="p-4 bg-[#EEF4F0] text-[14px] sm:text-[15px] font-bold text-[#111815] leading-relaxed">
                  {activeContest.questionText}
                </div>
              </div>

              {activeContest.userSubmitted ? (
                <div className="p-4 rounded-xl bg-[#EBF6F0] border border-[#A8D5BE] space-y-2">
                  <div className="flex items-center gap-2 text-[14px] font-extrabold text-[#005437]">
                    <CheckCircle2 className="w-5 h-5" />
                    <span>پاسخ شما با موفقیت ثبت شد!</span>
                  </div>
                  <p className="text-[12.5px] text-[#2D3833]">
                    کد پیگیری قرعه‌کشی شما:{' '}
                    <strong className="font-mono text-[#005437] bg-white px-2 py-0.5 rounded border border-[#A8D5BE]">
                      {activeContest.userSubmitted.trackingCode}
                    </strong>
                  </p>
                  <p className="text-[11.5px] text-[#43504A]">
                    نتیجه نهایی و اسامی برندگان پس از اتمام شمارش معکوس در تب «نتایج و برندگان» اعلام می‌شود.
                  </p>
                </div>
              ) : activeContest.questionType === 'mcq' ? (
                <div className="space-y-2.5">
                  {activeContest.options.map((opt) => {
                    const selected = selectedOption === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => {
                          setSelectedOption(opt.id);
                          setLocalError('');
                        }}
                        className={`w-full text-right p-3.5 rounded-xl border flex items-center justify-between gap-3 transition-colors cursor-pointer ${
                          selected
                            ? 'bg-[#E1F2E9] border-[#006B47] text-[#005437]'
                            : 'bg-white border-[#D5DDD8] hover:bg-[#F7FAF8] text-[#111815]'
                        }`}
                      >
                        <span className="flex items-center gap-3 text-[13px] font-bold">
                          <span
                            className={`w-5 h-5 rounded-full border-2 flex items-center justify-center shrink-0 ${
                              selected ? 'border-[#006B47]' : 'border-[#94A39B]'
                            }`}
                          >
                            {selected && <span className="w-2.5 h-2.5 rounded-full bg-[#006B47]" />}
                          </span>
                          <span>
                            {opt.shortLabel}) {opt.text}
                          </span>
                        </span>
                        <span className="text-[11px] font-semibold px-2 py-0.5 rounded bg-[#F1F5F2] text-[#64736C] whitespace-nowrap">
                          گزینه {opt.shortLabel}
                        </span>
                      </button>
                    );
                  })}
                </div>
              ) : (
                <div>
                  <textarea
                    rows={4}
                    value={descriptiveText}
                    onChange={(e) => setDescriptiveText(e.target.value)}
                    placeholder="پاسخ تشریحی خود را حداقل در ۱۰ نویسه بنویسید..."
                    className="calm-input w-full p-3.5 text-[13.5px]"
                  />
                </div>
              )}

              {localError && (
                <div className="p-2.5 rounded-lg bg-[#F9ECEE] border border-[#EBCED3] text-[12px] font-semibold text-[#8C2D3D]">
                  {localError}
                </div>
              )}

              {!(activeContest.userSubmitted) && (
                <div className="flex items-center justify-between gap-3 flex-wrap pt-2">
                  <span className="text-[11.5px] text-[#64736C]">
                    پس از ثبت پاسخ، امکان تغییر گزینه تا پایان مسابقه وجود ندارد.
                  </span>
                  <CalmButton type="submit" variant="primary" size="lg" disabled={activeContest.status !== 'active'}>
                    ثبت نهایی پاسخ در قرعه‌کشی
                  </CalmButton>
                </div>
              )}
            </form>
          </>
          )
        ) : (
          /* Results & Past Winners Tab */
          <section className="space-y-4">
            {completedContests.length === 0 ? (
              <div className="calm-card p-6 text-center text-[13px] text-[#64736C]">
                هنوز نتیجه‌ای برای نمایش وجود ندارد.
              </div>
            ) : (
            completedContests.map((cc) => {
              const correctOpt = cc.options.find((o) => o.id === cc.correctOptionId);
              return (
                <article key={cc.id} className="calm-card p-5 space-y-4">
                  <div className="flex items-start justify-between gap-3 flex-wrap">
                    <div>
                      <div className="flex items-center gap-2">
                        <CalmBadge tone="emerald">پایان‌یافته • دوره {toPersianDigits(cc.cycleNumber)}</CalmBadge>
                        <span className="text-[12px] text-[#64736C] tabular-nums">
                          {formatPersianNumber(cc.participantsCount)} شرکت‌کننده
                        </span>
                      </div>
                      <h3 className="text-[16px] font-extrabold text-[#111815] mt-2">{cc.title}</h3>
                      <p className="text-[13px] text-[#43504A] mt-1">{cc.questionText}</p>
                    </div>
                  </div>

                  {correctOpt && (
                    <div className="p-3 rounded-xl bg-[#E1F2E9] border border-[#A8D5BE] text-[13px] font-bold text-[#005437] flex items-center gap-2">
                      <CheckCircle2 className="w-4 h-4 shrink-0" />
                      <span>پاسخ صحیح رسمی: {correctOpt.text}</span>
                    </div>
                  )}

                  <div>
                    <div className="flex items-center justify-between gap-2 mb-2.5">
                      <h4 className="text-[13px] font-bold text-[#111815]">
                        برندگان تاییدشده قرعه‌کشی
                      </h4>
                      <button
                        type="button"
                        onClick={() => void verifyDraw(cc.id)}
                        className="text-[11px] font-semibold text-[#006B47] hover:underline cursor-pointer"
                      >
                        {drawVerification[cc.id] === true
                          ? 'اثبات معتبر ✓'
                          : drawVerification[cc.id] === false
                          ? 'بازبینی اثبات'
                          : 'راستی‌آزمایی قرعه‌کشی'}
                      </button>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                      {cc.winners.map((w) => (
                        <div
                          key={w.id}
                          className="p-3 rounded-xl bg-[#F7FAF8] border border-[#DEE5E0] flex items-center gap-2.5"
                        >
                          <div className="w-9 h-9 rounded-lg bg-[#006B47] text-white flex items-center justify-center shrink-0">
                            <Trophy className="w-4 h-4" />
                          </div>
                          <div className="min-w-0">
                            <div className="text-[12.5px] font-bold text-[#111815] truncate">{w.name}</div>
                            <div className="text-[11px] text-[#64736C] truncate">
                              {w.city} • {w.trackingCode}
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                    {cc.drawSeed && (
                      <div className="mt-3 text-[11px] text-[#64736C]">
                        کد راستی‌آزمایی قرعه‌کشی (Seed):{' '}
                        <code dir="ltr" className="inline-block font-mono bg-[#F4F7F5] border border-[#DEE5E0] px-2 py-0.5 rounded text-[#005437]">
                          {cc.drawSeed}
                        </code>
                      </div>
                    )}
                  </div>
                </article>
              );
            })
            )}
          </section>
        )}
      </div>

      {/* Left Column: Live Participants & Past Winners */}
      <aside className="hidden lg:flex lg:col-span-3 flex-col gap-4 sticky top-20">
        <section className="calm-card p-4">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-[13.5px] font-bold text-[#111815]">مشارکت آنلاین کاربران</h2>
            <span className="text-[11px] font-semibold text-[#006B47]">لحظه‌ای</span>
          </div>
          <div className="space-y-3">
            {activeContest.entries.slice(0, 4).map((en) => (
              <div key={en.id} className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <FramedAvatar
                    initials={getNameInitials(en.userName)}
                    tint="#1E5F47"
                    alt={en.userName}
                    isOnline={true}
                    size="sm"
                  />
                  <div className="min-w-0">
                    <div className="text-[12.5px] font-bold text-[#111815] truncate">
                      {en.userName}
                    </div>
                    <div className="text-[11px] text-[#64736C] truncate">پاسخ خود را ثبت کرد</div>
                  </div>
                </div>
                <span className="text-[10.5px] text-[#64736C] whitespace-nowrap">
                  {en.submittedAt}
                </span>
              </div>
            ))}
          </div>
        </section>

        <section className="calm-card p-4">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-[13.5px] font-bold text-[#111815]">برندگان دوره گذشته</h2>
            <button
              type="button"
              onClick={() => setTab('results')}
              className="calm-control px-2.5 py-1 text-[11px] font-semibold bg-white text-[#006B47] cursor-pointer"
            >
              مشاهده همه
            </button>
          </div>
          <div className="space-y-3">
            {(completedContests[0]?.winners ?? []).map((w) => (
              <div key={w.id} className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <FramedAvatar
                    initials={getNameInitials(w.name)}
                    tint="#146A5D"
                    alt={w.name}
                    isOnline={true}
                    size="sm"
                  />
                  <div className="min-w-0">
                    <div className="text-[12.5px] font-bold text-[#111815] truncate">{w.name}</div>
                    <div className="text-[11px] text-[#64736C]">{w.city} • جایزه ویژه</div>
                  </div>
                </div>
                <Trophy className="w-4 h-4 text-[#006B47] shrink-0" />
              </div>
            ))}
          </div>
        </section>
      </aside>
    </div>
  );
};
