import React, { useMemo, useState } from 'react';
import { Bell, BellRing, Calendar, MessageSquare, Plus, Search, X } from 'lucide-react';
import { ASSETS } from '../../data/seedData';
import type { HamnavaStore } from '../../store/useHamnavaStore';
import { formatPersianNumber } from '../../utils/hamnavaLogic';
import {
  CalmBadge,
  CalmButton,
  FramedAvatar,
  MediaImage,
} from '../ui/CalmKit';

export const FriendsGroupsView: React.FC<{ store: HamnavaStore }> = ({ store }) => {
  const {
    state,
    navigate,
    remindedEventIds,
    toggleEventReminder,
    respondFriendRequest,
    toggleGroupMembership,
    createGroup,
    startConversation,
    pushToast,
  } = store;

  const [tab, setTab] = useState<'all' | 'groups' | 'friends' | 'requests'>('groups');
  const [search, setSearch] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [newName, setNewName] = useState('');
  const [newCity, setNewCity] = useState('رشت، گیلان');
  const [newDesc, setNewDesc] = useState('');

  const friends = useMemo(
    () =>
      state.users
        .filter((u) => u.id !== state.currentUser.id)
        .filter((u) => !search.trim() || u.name.includes(search) || u.city.includes(search)),
    [state.users, state.currentUser.id, search]
  );

  const groups = useMemo(
    () =>
      state.groups.filter(
        (g) => !search.trim() || g.name.includes(search) || g.city.includes(search)
      ),
    [state.groups, search]
  );

  const onlineUsers = state.users.filter((u) => u.isOnline && u.id !== state.currentUser.id);

  const handleCreateGroup = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) {
      pushToast('عنوان انجمن یا گروه را وارد کنید.', 'error');
      return;
    }
    createGroup({
      name: newName,
      city: newCity,
      description: newDesc,
    });
    setNewName('');
    setNewDesc('');
    setModalOpen(false);
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
      {/* Main Area (9 cols) */}
      <div className="lg:col-span-9 flex flex-col gap-5">
        <section className="calm-card p-4 sm:p-5">
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <div>
              <h1 className="text-xl font-extrabold text-[#111815]">دوستان و گروه‌ها</h1>
              <p className="text-[12.5px] text-[#64736C] mt-0.5">
                مدیریت درخواست‌ها، هم‌سنگران و انجمن‌های استانی همبستگی ملی
              </p>
            </div>
            <CalmButton variant="primary" size="md" onClick={() => setModalOpen(true)}>
              <Plus className="w-4 h-4" />
              <span>گروه جدید</span>
            </CalmButton>
          </div>

          <div className="relative mt-4">
            <Search className="w-4 h-4 text-[#64736C] absolute right-3 top-3 pointer-events-none" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="جستجو در دوستان، شهرها و گروه‌ها..."
              className="calm-input w-full h-10 pr-9 pl-3 text-[13px]"
            />
          </div>

          <div className="mt-3 flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
            {[
              { id: 'groups', label: `گروه‌ها (${formatPersianNumber(groups.length)})` },
              { id: 'all', label: 'همه' },
              { id: 'friends', label: `دوستان (${formatPersianNumber(friends.length)})` },
              { id: 'requests', label: `درخواست‌ها (${formatPersianNumber(state.friendRequests.length)})` },
            ].map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id as typeof tab)}
                className={`calm-control px-3 py-1.5 text-[12px] font-bold whitespace-nowrap shrink-0 cursor-pointer ${
                  tab === t.id
                    ? 'bg-[#E1F2E9] text-[#005437] border-[#A8D5BE]'
                    : 'bg-white text-[#43504A]'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        </section>

        {/* Friend Requests */}
        {(tab === 'all' || tab === 'requests') && state.friendRequests.length > 0 && (
          <section className="space-y-3">
            <div className="flex items-center justify-between px-1">
              <h2 className="text-[14px] font-bold text-[#111815]">درخواست‌های دوستی</h2>
              <span className="text-[12px] font-bold text-[#8C2D3D] tabular-nums">
                {formatPersianNumber(state.friendRequests.length)} جدید
              </span>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {state.friendRequests.map((req) => (
                <div key={req.id} className="calm-card p-4 flex flex-col gap-3">
                  <div className="flex items-center gap-3">
                    <FramedAvatar
                      initials={req.avatarInitials}
                      tint={req.avatarTint}
                      alt={req.name}
                      isOnline={req.isOnline}
                      size="md"
                    />
                    <div className="min-w-0">
                      <div className="text-[14px] font-bold text-[#111815] truncate">{req.name}</div>
                      <div className="text-[12px] text-[#64736C] truncate">
                        {formatPersianNumber(req.mutualCount)} دوست مشترک • {req.bio}
                      </div>
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <CalmButton variant="primary" size="sm" onClick={() => respondFriendRequest(req.id, true)}>
                      پذیرفتن
                    </CalmButton>
                    <CalmButton variant="secondary" size="sm" onClick={() => respondFriendRequest(req.id, false)}>
                      رد کردن
                    </CalmButton>
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Friends List */}
        {(tab === 'all' || tab === 'friends') && (
          <section className="space-y-3">
            <div className="flex items-center justify-between px-1">
              <h2 className="text-[14px] font-bold text-[#111815]">دوستان شما</h2>
              <span className="text-[12px] text-[#006B47] font-semibold tabular-nums">
                {formatPersianNumber(friends.length)} نفر
              </span>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {friends.map((u) => (
                <div key={u.id} className="calm-card p-3.5 flex items-center justify-between gap-3">
                  <button
                    type="button"
                    onClick={() => navigate('profile', { handle: u.handle })}
                    className="flex items-center gap-3 min-w-0 text-right hover:opacity-90 cursor-pointer"
                  >
                    <FramedAvatar
                      src={u.avatarUrl}
                      initials={u.avatarInitials}
                      tint={u.avatarTint}
                      alt={u.name}
                      isOnline={u.isOnline}
                      size="md"
                    />
                    <div className="min-w-0">
                      <div className="text-[13.5px] font-bold text-[#111815] truncate">{u.name}</div>
                      <div className="text-[11.5px] text-[#64736C] truncate">
                        {u.title || u.city}
                      </div>
                    </div>
                  </button>
                  <CalmButton
                    variant="secondary"
                    size="sm"
                    onClick={() =>
                      startConversation({
                        name: u.name,
                        handle: u.handle,
                      })
                    }
                    aria-label={`ارسال پیام به ${u.name}`}
                  >
                    <MessageSquare className="w-4 h-4 text-[#006B47]" />
                  </CalmButton>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Groups */}
        {(tab === 'all' || tab === 'groups') && (
          <section className="space-y-3">
            <div className="flex items-center justify-between px-1">
              <h2 className="text-[14px] font-bold text-[#111815]">گروه‌ها و انجمن‌ها</h2>
              <span className="text-[12px] text-[#006B47] font-semibold tabular-nums">
                {formatPersianNumber(groups.length)} گروه
              </span>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {groups.map((grp) => (
                <div key={grp.id} className="calm-card p-4 flex flex-col gap-3">
                  <button
                    type="button"
                    onClick={() => navigate('group-detail', { groupId: grp.id })}
                    className="flex items-center gap-3 text-right hover:opacity-90 cursor-pointer"
                  >
                    <MediaImage
                      src={grp.coverUrl}
                      alt={grp.name}
                      className="w-14 h-14 rounded-xl object-cover shrink-0 border border-[#DEE5E0]"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <h3 className="text-[13.5px] font-bold text-[#111815] truncate">
                          {grp.name}
                        </h3>
                        {grp.status === 'pending' && <CalmBadge tone="warning">در انتظار تایید</CalmBadge>}
                      </div>
                      <p className="text-[11.5px] text-[#64736C] mt-0.5 tabular-nums">
                        {formatPersianNumber(grp.membersCount)} عضو • {formatPersianNumber(grp.postsToday)} پست امروز
                      </p>
                    </div>
                  </button>
                  <p className="text-[12.5px] text-[#43504A] line-clamp-2">{grp.description}</p>
                  <div className="flex items-center gap-2">
                    <CalmButton
                      variant={grp.isMember ? 'soft' : 'primary'}
                      size="sm"
                      className="flex-1"
                      onClick={() => navigate('group-detail', { groupId: grp.id })}
                    >
                      {grp.isMember ? 'ورود به گفتگو و پست‌ها' : 'مشاهده و عضویت'}
                    </CalmButton>
                    {grp.isMember && (
                      <CalmButton
                        variant="secondary"
                        size="sm"
                        onClick={() => toggleGroupMembership(grp.id)}
                      >
                        خروج
                      </CalmButton>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}
      </div>

      {/* Right Sidebar: Online Now */}
      <aside className="lg:col-span-3 flex flex-col gap-4 lg:sticky lg:top-20">
        <section className="calm-card p-4">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-[13.5px] font-bold text-[#111815]">آنلاین در این لحظه</h2>
            <CalmBadge tone="emerald">{formatPersianNumber(onlineUsers.length + 12)} نفر</CalmBadge>
          </div>
          <div className="space-y-3">
            {onlineUsers.map((u) => (
              <button
                key={u.id}
                type="button"
                onClick={() => navigate('profile', { handle: u.handle })}
                className="w-full flex items-center justify-between gap-2 text-right hover:opacity-90 cursor-pointer"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <FramedAvatar
                    src={u.avatarUrl}
                    initials={u.avatarInitials}
                    tint={u.avatarTint}
                    alt={u.name}
                    isOnline={true}
                    size="sm"
                  />
                  <span className="text-[12.5px] font-bold text-[#111815] truncate">{u.name}</span>
                </div>
                <span className="text-[11px] font-semibold text-[#006B47]">آنلاین</span>
              </button>
            ))}
          </div>
        </section>

        {/* Upcoming Events with Reminder Toggle */}
        {state.events.length > 0 && (
          <section className="calm-card p-4 space-y-3">
            <div className="flex items-center gap-2">
              <Calendar className="w-4 h-4 text-[#006B47]" />
              <h2 className="text-[13.5px] font-bold text-[#111815]">تجمعات و رویدادها</h2>
            </div>
            <div className="space-y-2.5">
              {state.events.slice(0, 4).map((ev) => {
                const reminded = remindedEventIds.includes(ev.id);
                return (
                  <div key={ev.id} className="p-2.5 rounded-xl bg-[#F4F7F5] border border-[#E2EAE4] space-y-2">
                    <div>
                      <div className="text-[12.5px] font-bold text-[#111815]">{ev.title}</div>
                      <div className="text-[11px] text-[#64736C] mt-0.5">
                        {ev.city} • {ev.timeLabel}
                      </div>
                    </div>
                    <CalmButton
                      variant={reminded ? 'soft' : 'secondary'}
                      size="sm"
                      className="w-full min-h-[30px] text-[11px]"
                      onClick={() => toggleEventReminder(ev.id, ev.title)}
                    >
                      {reminded ? <BellRing className="w-3.5 h-3.5" /> : <Bell className="w-3.5 h-3.5" />}
                      <span>{reminded ? 'یادآور فعال است' : 'فعال‌سازی یادآور'}</span>
                    </CalmButton>
                  </div>
                );
              })}
            </div>
          </section>
        )}
      </aside>

      {/* Create Group Modal */}
      {modalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="ساخت گروه جدید"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
          onClick={() => setModalOpen(false)}
        >
          <form
            onClick={(e) => e.stopPropagation()}
            onSubmit={handleCreateGroup}
            className="calm-card w-full max-w-md p-5 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-[16px] font-extrabold text-[#111815]">ساخت انجمن جدید</h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                aria-label="بستن"
                className="p-1 text-[#64736C] hover:text-[#111815] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div>
              <label className="block text-[12.5px] font-semibold text-[#43504A] mb-1">
                نام گروه یا انجمن
              </label>
              <input
                type="text"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="مثلاً: شب‌های همبستگی اصفهان"
                className="calm-input w-full h-10 px-3 text-[13px]"
              />
            </div>
            <div>
              <label className="block text-[12.5px] font-semibold text-[#43504A] mb-1">
                شهر یا استان
              </label>
              <input
                type="text"
                value={newCity}
                onChange={(e) => setNewCity(e.target.value)}
                className="calm-input w-full h-10 px-3 text-[13px]"
              />
            </div>
            <div>
              <label className="block text-[12.5px] font-semibold text-[#43504A] mb-1">
                توضیحات کوتاه
              </label>
              <textarea
                rows={3}
                value={newDesc}
                onChange={(e) => setNewDesc(e.target.value)}
                placeholder="هدف و موضوع این انجمن را بنویسید..."
                className="calm-input w-full p-3 text-[13px]"
              />
            </div>
            <div className="flex items-center gap-2 justify-end">
              <CalmButton type="button" variant="secondary" onClick={() => setModalOpen(false)}>
                انصراف
              </CalmButton>
              <CalmButton type="submit" variant="primary">
                ثبت درخواست ساخت گروه
              </CalmButton>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
