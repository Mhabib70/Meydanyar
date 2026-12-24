import React, { useState } from 'react';
import { CalendarPlus, X } from 'lucide-react';
import type { HamnavaStore } from '../../store/useHamnavaStore';
import { formatPersianNumber } from '../../utils/hamnavaLogic';
import { AdminLayout } from '../layout/AdminLayout';
import { CalmBadge, CalmButton, MediaImage } from '../ui/CalmKit';

export const AdminGroupsView: React.FC<{ store: HamnavaStore }> = ({ store }) => {
  const {
    state,
    adminSearch,
    reviewGroupStatus,
    updateGroup,
    resolveGroupReport,
    addGatheringEvent,
    pushToast,
  } = store;

  const [eventModal, setEventModal] = useState(false);
  const [title, setTitle] = useState('');
  const [city, setCity] = useState('رشت');
  const [location, setLocation] = useState('میدان شهرداری');
  const [timeLabel, setTimeLabel] = useState('امشب • ساعت ۲۱:۰۰');
  const [note, setNote] = useState('');
  const [settingsGroupId, setSettingsGroupId] = useState<string | null>(null);
  const [groupName, setGroupName] = useState('');
  const [groupDescription, setGroupDescription] = useState('');
  const [groupCity, setGroupCity] = useState('');

  const q = adminSearch.trim().toLowerCase();
  const filteredGroups = q
    ? state.groups.filter(
        (g) =>
          g.name.toLowerCase().includes(q) ||
          g.city.toLowerCase().includes(q) ||
          g.adminName.toLowerCase().includes(q)
      )
    : state.groups;
  const filteredEvents = q
    ? state.events.filter(
        (ev) =>
          ev.title.toLowerCase().includes(q) ||
          ev.city.toLowerCase().includes(q) ||
          ev.location.toLowerCase().includes(q)
      )
    : state.events;

  const pendingGroupsCount = state.groups.filter((g) => g.status === 'pending').length;
  const openGroupReports = state.groupReports.filter((r) => r.status === 'open');

  const handleAddEvent = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      pushToast('عنوان تجمع را وارد کنید.', 'error');
      return;
    }
    addGatheringEvent({
      title,
      city,
      location,
      timeLabel,
      coordinator: state.currentUser.name,
      note: note || 'همراه با پرچم سه‌رنگ ایران',
    });
    setTitle('');
    setNote('');
    setEventModal(false);
  };

  const handleUpdateGroup = (event: React.FormEvent) => {
    event.preventDefault();
    if (!settingsGroupId || !groupName.trim()) {
      pushToast('نام گروه را وارد کنید.', 'error');
      return;
    }
    updateGroup(settingsGroupId, { name: groupName, description: groupDescription, city: groupCity });
    setSettingsGroupId(null);
  };

  return (
    <AdminLayout
      store={store}
      title="مدیریت گروه‌ها، تجمعات و پیام‌ها"
      subtitle="پایش ترافیک پیام‌رسان، زمان‌بندی تجمعات شبانه و رسیدگی به گزارش‌ها"
      headerRight={
        <CalmBadge tone="emerald">
          {formatPersianNumber(state.groups.length)} گروه • {formatPersianNumber(state.groups.reduce((sum, group) => sum + group.messagesToday, 0))} پیام امروز
        </CalmBadge>
      }
    >
      {/* KPIs */}
      <section className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
        <div className="calm-card p-4">
          <div className="text-[12px] text-[#64736C] font-semibold">گروه‌های فعال</div>
          <div className="text-2xl font-extrabold tabular-nums mt-1">
            {formatPersianNumber(state.groups.filter((group) => group.status === 'approved').length)}
          </div>
        </div>
        <div className="calm-card p-4">
          <div className="text-[12px] text-[#005437] font-semibold">پیام‌های امروز</div>
          <div className="text-2xl font-extrabold text-[#006B47] tabular-nums mt-1">{formatPersianNumber(state.groups.reduce((sum, group) => sum + group.messagesToday, 0))}</div>
        </div>
        <div className="calm-card p-4">
          <div className="text-[12px] text-[#64736C] font-semibold">درخواست گروه جدید</div>
          <div className="text-2xl font-extrabold tabular-nums mt-1">
            {formatPersianNumber(pendingGroupsCount)}
          </div>
        </div>
      </section>

      {/* Active & Pending Groups */}
      <section className="calm-card p-5 space-y-3">
        <h2 className="text-[16px] font-extrabold text-[#111815]">
          فهرست گروه‌های تجمعات و کانال‌های همبستگی
        </h2>
        <div className="space-y-3">
          {filteredGroups.map((grp) => (
            <div
              key={grp.id}
              className={`p-4 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                grp.status === 'pending'
                  ? 'bg-[#EFF8F3] border-[#A8D5BE]'
                  : 'bg-[#F7FAF8] border-[#DEE5E0]'
              }`}
            >
              <div className="flex items-center gap-3 min-w-0">
                <MediaImage
                  src={grp.coverUrl}
                  alt={grp.name}
                  className="w-12 h-12 rounded-lg object-cover shrink-0 border border-[#DEE5E0]"
                />
                <div className="min-w-0">
                  <div className="text-[14px] font-bold text-[#111815] truncate">
                    {grp.name}
                    {grp.status === 'pending' ? ' (درخواست جدید)' : ''}
                  </div>
                  <div className="text-[12px] text-[#64736C] mt-0.5 tabular-nums">
                    {formatPersianNumber(grp.membersCount)} عضو · {formatPersianNumber(grp.messagesToday)} پیام امروز · مدیر: {grp.adminName}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {grp.status === 'approved' ? (
                  <>
                    <CalmBadge tone="emerald">تاییدشده</CalmBadge>
                    <CalmButton
                      variant="secondary"
                      size="sm"
                      onClick={() => {
                        setSettingsGroupId(grp.id);
                        setGroupName(grp.name);
                        setGroupDescription(grp.description);
                        setGroupCity(grp.city);
                      }}
                    >
                      تنظیمات گروه
                    </CalmButton>
                  </>
                ) : grp.status === 'pending' ? (
                  <>
                    <CalmButton
                      variant="primary"
                      size="sm"
                      onClick={() => reviewGroupStatus(grp.id, 'approved')}
                    >
                      تایید و انتشار
                    </CalmButton>
                    <CalmButton
                      variant="danger"
                      size="sm"
                      onClick={() => reviewGroupStatus(grp.id, 'rejected')}
                    >
                      رد درخواست
                    </CalmButton>
                  </>
                ) : (
                  <CalmBadge tone="danger">ردشده</CalmBadge>
                )}
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Bottom Row: Night Gatherings Schedule + Reported Group Messages */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        <section className="xl:col-span-7 calm-card p-5 space-y-3">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div>
              <h2 className="text-[15.5px] font-extrabold text-[#111815]">
                زمان‌بندی تجمعات شبانه هماهنگ‌شده
              </h2>
              <p className="text-[12px] text-[#64736C]">اعلام‌شده در گروه‌های رسمی امشب</p>
            </div>
            <CalmButton variant="soft" size="sm" onClick={() => setEventModal(true)}>
              <CalendarPlus className="w-4 h-4" />
              <span>افزودن تجمع</span>
            </CalmButton>
          </div>
          <div className="space-y-2.5">
            {filteredEvents.map((ev) => (
              <div
                key={ev.id}
                className="p-3.5 rounded-xl bg-[#F4F7F5] border border-[#E2EAE4] flex items-center justify-between gap-3"
              >
                <div>
                  <div className="text-[13.5px] font-bold text-[#111815]">
                    {ev.title} • {ev.timeLabel}
                  </div>
                  <div className="text-[11.5px] text-[#64736C] mt-0.5">{ev.note}</div>
                </div>
                <CalmBadge tone={ev.status === 'approved' ? 'emerald' : 'warning'}>
                  {ev.status === 'approved' ? 'تاییدشده' : 'در انتظار'}
                </CalmBadge>
              </div>
            ))}
          </div>
        </section>

        <section className="xl:col-span-5 calm-card p-5 border-[#EBCED3] space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-[15.5px] font-extrabold text-[#111815]">گزارش پیام‌های گروهی</h2>
            <CalmBadge tone="danger">{formatPersianNumber(openGroupReports.length)} مورد</CalmBadge>
          </div>
          <div className="space-y-3">
            {state.groupReports.map((rep) => (
              <div
                key={rep.id}
                className="p-3.5 rounded-xl bg-[#FBF7F8] border border-[#EBCED3] space-y-2.5"
              >
                <div className="flex items-center justify-between">
                  <strong className="text-[13px] text-[#111815]">{rep.groupName}</strong>
                  {rep.status !== 'open' && (
                    <CalmBadge tone={rep.status === 'muted' ? 'warning' : 'neutral'}>
                      {rep.status === 'muted' ? 'سکوت ۲۴ ساعته' : 'ردشده'}
                    </CalmBadge>
                  )}
                </div>
                <p className="text-[12px] text-[#43504A]">{rep.summary}</p>
                {rep.status === 'open' && (
                  <div className="flex items-center gap-2">
                    <CalmButton
                      variant="danger"
                      size="sm"
                      className="flex-1"
                      onClick={() => resolveGroupReport(rep.id, 'muted')}
                    >
                      حذف و سکوت ۲۴ ساعته
                    </CalmButton>
                    <CalmButton
                      variant="secondary"
                      size="sm"
                      onClick={() => resolveGroupReport(rep.id, 'dismissed')}
                    >
                      رد
                    </CalmButton>
                  </div>
                )}
              </div>
            ))}
          </div>
        </section>
      </div>

      {settingsGroupId && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
          onClick={() => setSettingsGroupId(null)}
        >
          <form
            onClick={(event) => event.stopPropagation()}
            onSubmit={handleUpdateGroup}
            className="calm-card w-full max-w-md p-5 space-y-3.5"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-[15.5px] font-extrabold">تنظیمات گروه</h3>
              <button type="button" onClick={() => setSettingsGroupId(null)} aria-label="بستن" className="p-1 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <input
              type="text"
              value={groupName}
              onChange={(event) => setGroupName(event.target.value)}
              placeholder="نام گروه"
              className="calm-input w-full h-10 px-3 text-[13px]"
            />
            <input
              type="text"
              value={groupCity}
              onChange={(event) => setGroupCity(event.target.value)}
              placeholder="شهر"
              className="calm-input w-full h-10 px-3 text-[13px]"
            />
            <textarea
              rows={3}
              value={groupDescription}
              onChange={(event) => setGroupDescription(event.target.value)}
              placeholder="توضیحات گروه"
              className="calm-input w-full p-3 text-[13px]"
            />
            <div className="flex items-center justify-end gap-2 pt-2">
              <CalmButton type="button" variant="secondary" onClick={() => setSettingsGroupId(null)}>
                انصراف
              </CalmButton>
              <CalmButton type="submit" variant="primary">
                ذخیره تنظیمات
              </CalmButton>
            </div>
          </form>
        </div>
      )}

      {/* Add Event Modal */}
      {eventModal && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
          onClick={() => setEventModal(false)}
        >
          <form
            onClick={(e) => e.stopPropagation()}
            onSubmit={handleAddEvent}
            className="calm-card w-full max-w-md p-5 space-y-3.5"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-[15.5px] font-extrabold">ثبت تجمع شبانه جدید</h3>
              <button
                type="button"
                onClick={() => setEventModal(false)}
                aria-label="بستن"
                className="p-1 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="عنوان گردهمایی (مثلاً: تجمع شبانه نقش جهان)"
              className="calm-input w-full h-10 px-3 text-[13px]"
            />
            <div className="grid grid-cols-2 gap-2.5">
              <input
                type="text"
                value={city}
                onChange={(e) => setCity(e.target.value)}
                placeholder="شهر"
                className="calm-input h-10 px-3 text-[13px]"
              />
              <input
                type="text"
                value={timeLabel}
                onChange={(e) => setTimeLabel(e.target.value)}
                placeholder="زمان"
                className="calm-input h-10 px-3 text-[13px]"
              />
            </div>
            <input
              type="text"
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              placeholder="مکان دقیق"
              className="calm-input w-full h-10 px-3 text-[13px]"
            />
            <input
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="توضیحات هماهنگی"
              className="calm-input w-full h-10 px-3 text-[13px]"
            />
            <div className="flex items-center justify-end gap-2 pt-2">
              <CalmButton type="button" variant="secondary" onClick={() => setEventModal(false)}>
                انصراف
              </CalmButton>
              <CalmButton type="submit" variant="primary">
                ثبت و انتشار
              </CalmButton>
            </div>
          </form>
        </div>
      )}
    </AdminLayout>
  );
};
