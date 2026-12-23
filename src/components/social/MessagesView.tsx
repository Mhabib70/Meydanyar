import React, { useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  CheckCheck,
  Image as ImageIcon,
  Info,
  PenSquare,
  Phone,
  Search,
  Send,
  Upload,
  X,
} from 'lucide-react';
import { ASSETS } from '../../data/seedData';
import type { HamnavaStore } from '../../store/useHamnavaStore';
import { toPersianDigits } from '../../utils/hamnavaLogic';
import {
  CalmButton,
  FramedAvatar,
  MediaImage,
  VerifiedBadge,
} from '../ui/CalmKit';

export const MessagesView: React.FC<{ store: HamnavaStore }> = ({ store }) => {
  const {
    state,
    selectedConversationId,
    setSelectedConversationId,
    sendMessage,
    markConversationRead,
    startConversation,
    uploadImageFile,
    navigate,
    setLightboxImage,
    pushToast,
  } = store;

  const [filter, setFilter] = useState<'all' | 'unread' | 'groups'>('all');
  const [search, setSearch] = useState('');
  const [draft, setDraft] = useState('');
  const [attachOpen, setAttachOpen] = useState(false);
  const [mobileShowChat, setMobileShowChat] = useState(false);
  const [newChatOpen, setNewChatOpen] = useState(false);
  const [userSearch, setUserSearch] = useState('');
  const [infoOpen, setInfoOpen] = useState(false);
  const [uploading, setUploading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const filteredConversations = useMemo(() => {
    const q = search.trim().toLowerCase();
    return state.conversations.filter((c) => {
      if (filter === 'unread' && c.unreadCount === 0) return false;
      if (filter === 'groups' && !c.isGroup) return false;
      if (!q) return true;
      return c.participantName.toLowerCase().includes(q);
    });
  }, [state.conversations, filter, search]);

  const activeConv =
    state.conversations.find((c) => c.id === selectedConversationId) ??
    state.conversations[0];

  const onlineUsers = state.users
    .filter((u) => u.isOnline && u.id !== state.currentUser.id)
    .slice(0, 6);

  const candidateUsers = useMemo(() => {
    const q = userSearch.trim().toLowerCase();
    return state.users
      .filter((u) => u.id !== state.currentUser.id)
      .filter(
        (u) =>
          !q ||
          u.name.toLowerCase().includes(q) ||
          u.handle.toLowerCase().includes(q) ||
          u.city.toLowerCase().includes(q)
      );
  }, [state.users, state.currentUser.id, userSearch]);

  const handleSend = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeConv || !draft.trim()) return;
    sendMessage(activeConv.id, draft);
    setDraft('');
  };

  const handleSelectConv = (id: string) => {
    setSelectedConversationId(id);
    markConversationRead(id);
    setMobileShowChat(true);
    setInfoOpen(false);
  };

  const handleStartWithUser = async (u: typeof state.users[number]) => {
    await startConversation({
      name: u.name,
      handle: u.handle,
    });
    setNewChatOpen(false);
    setUserSearch('');
    setMobileShowChat(true);
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !activeConv) return;
    setUploading(true);
    const url = await uploadImageFile(file);
    setUploading(false);
    e.target.value = '';
    if (url) {
      await sendMessage(activeConv.id, draft.trim() || 'تصویر ارسال‌شده', url);
      setDraft('');
      setAttachOpen(false);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch min-h-[calc(100vh-120px)]">
      {/* Conversations List (4 cols) */}
      <aside
        className={`lg:col-span-4 calm-card flex flex-col overflow-hidden ${
          mobileShowChat ? 'hidden lg:flex' : 'flex'
        }`}
      >
        <div className="p-4 border-b border-[#EDF2EE]">
          <div className="flex items-center justify-between gap-2 mb-3">
            <h1 className="text-[17px] font-extrabold text-[#111815]">پیام‌ها</h1>
            <CalmButton variant="primary" size="sm" onClick={() => setNewChatOpen(true)}>
              <PenSquare className="w-3.5 h-3.5" />
              <span>گفتگوی جدید</span>
            </CalmButton>
          </div>

          {/* Online friends strip */}
          <div className="flex items-center gap-2.5 overflow-x-auto no-scrollbar pb-2 mb-2">
            {onlineUsers.map((u) => (
              <button
                key={u.id}
                type="button"
                onClick={() => handleStartWithUser(u)}
                className="flex flex-col items-center gap-1 shrink-0 cursor-pointer"
                title={u.name}
              >
                <FramedAvatar
                  src={u.avatarUrl}
                  initials={u.avatarInitials}
                  tint={u.avatarTint}
                  alt={u.name}
                  isOnline={true}
                  size="sm"
                />
                <span className="text-[10.5px] font-medium text-[#43504A] max-w-[48px] truncate">
                  {u.name.split(' ')[0]}
                </span>
              </button>
            ))}
          </div>

          <div className="relative">
            <Search className="w-4 h-4 text-[#64736C] absolute right-3 top-2.5 pointer-events-none" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="جستجو در گفتگوها..."
              className="calm-input w-full h-9 pr-9 pl-3 text-[12.5px]"
            />
          </div>

          <div className="mt-2.5 grid grid-cols-3 gap-1 p-1 bg-[#F1F5F2] rounded-lg">
            {[
              { id: 'all', label: 'همه' },
              { id: 'unread', label: 'خوانده‌نشده' },
              { id: 'groups', label: 'گروه‌ها' },
            ].map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setFilter(t.id as typeof filter)}
                className={`h-7 rounded-md text-[11.5px] font-bold transition-colors cursor-pointer ${
                  filter === t.id
                    ? 'bg-white text-[#005437] shadow-xs border border-[#DEE5E0]'
                    : 'text-[#43504A]'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex-1 divide-y divide-[#EDF2EE] overflow-y-auto max-h-[540px]">
          {filteredConversations.map((c) => {
            const active = activeConv?.id === c.id;
            const lastMsg = c.messages[c.messages.length - 1];
            return (
              <button
                key={c.id}
                type="button"
                onClick={() => handleSelectConv(c.id)}
                className={`w-full p-3.5 flex items-center gap-3 text-right transition-colors cursor-pointer ${
                  active ? 'bg-[#EBF6F0]' : 'hover:bg-[#F7FAF8]'
                }`}
              >
                <FramedAvatar
                  src={c.participantAvatarUrl}
                  initials={c.participantInitials}
                  tint={c.participantTint}
                  alt={c.participantName}
                  isOnline={c.isOnline}
                  size="md"
                />
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-2">
                    <span className="flex items-center gap-1 min-w-0">
                      <span className="text-[13px] font-bold text-[#111815] truncate">
                        {c.participantName}
                      </span>
                      {c.verified && <VerifiedBadge />}
                    </span>
                    <span className="text-[10.5px] text-[#64736C] whitespace-nowrap tabular-nums">
                      {c.lastTime}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2 mt-1">
                    <p className="text-[12px] text-[#64736C] truncate">
                      {lastMsg ? lastMsg.text : 'هنوز پیامی ردوبدل نشده است'}
                    </p>
                    {c.unreadCount > 0 && (
                      <span className="inline-flex items-center justify-center min-w-[20px] h-5 px-1.5 rounded-[5px] bg-[#006B47] text-white text-[10.5px] font-bold tabular-nums shrink-0">
                        {toPersianDigits(c.unreadCount)}
                      </span>
                    )}
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </aside>

      {/* Active Chat Panel (8 cols) */}
      <section
        className={`lg:col-span-8 calm-card flex flex-col overflow-hidden ${
          !mobileShowChat ? 'hidden lg:flex' : 'flex'
        }`}
      >
        {activeConv ? (
          <>
            {/* Chat Header */}
            <div className="px-4 py-3 border-b border-[#EDF2EE] flex items-center justify-between gap-3 bg-white">
              <div className="flex items-center gap-3 min-w-0">
                <button
                  type="button"
                  onClick={() => setMobileShowChat(false)}
                  aria-label="بازگشت به فهرست گفتگوها"
                  className="lg:hidden calm-control w-9 h-9 flex items-center justify-center bg-white"
                >
                  <ArrowRight className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() =>
                    !activeConv.isGroup &&
                    activeConv.participantHandle &&
                    navigate('profile', { handle: activeConv.participantHandle })
                  }
                  className="flex items-center gap-3 min-w-0 text-right cursor-pointer"
                >
                  <FramedAvatar
                    src={activeConv.participantAvatarUrl}
                    initials={activeConv.participantInitials}
                    tint={activeConv.participantTint}
                    alt={activeConv.participantName}
                    isOnline={activeConv.isOnline}
                    size="sm"
                  />
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="text-[14px] font-bold text-[#111815] truncate">
                        {activeConv.participantName}
                      </span>
                      {activeConv.verified && <VerifiedBadge />}
                    </div>
                    <div className="text-[11px] font-medium text-[#006B47]">
                      {activeConv.isGroup
                        ? `${toPersianDigits(activeConv.memberCount ?? 0)} عضو فعال`
                        : activeConv.isOnline
                        ? 'آنلاین'
                        : 'آفلاین'}
                    </div>
                  </div>
                </button>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => pushToast('تماس صوتی رمزگذاری‌شده در حال آماده‌سازی است.', 'info')}
                  aria-label="تماس صوتی"
                  className="calm-control w-9 h-9 flex items-center justify-center bg-white text-[#43504A] hover:text-[#006B47] cursor-pointer"
                >
                  <Phone className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setInfoOpen((v) => !v)}
                  aria-label="اطلاعات گفتگو"
                  className="calm-control w-9 h-9 flex items-center justify-center bg-white text-[#43504A] hover:text-[#006B47] cursor-pointer"
                >
                  <Info className="w-4 h-4" />
                </button>
              </div>
            </div>

            {infoOpen && (
              <div className="px-4 py-3 bg-[#F4F8F6] border-b border-[#DCE7E0] flex items-center justify-between gap-3 text-[12.5px]">
                <div>
                  <strong className="text-[#111815]">{activeConv.participantName}</strong>
                  {activeConv.participantHandle && (
                    <span dir="ltr" className="mr-2 text-[#64736C] inline-block">
                      {activeConv.participantHandle}
                    </span>
                  )}
                  <div className="text-[11.5px] text-[#64736C] mt-0.5">
                    {toPersianDigits(activeConv.messages.length)} پیام در این گفتگو ثبت شده است.
                  </div>
                </div>
                {!activeConv.isGroup && activeConv.participantHandle && (
                  <CalmButton
                    variant="secondary"
                    size="sm"
                    onClick={() => navigate('profile', { handle: activeConv.participantHandle })}
                  >
                    مشاهده پروفایل
                  </CalmButton>
                )}
              </div>
            )}

            {/* Messages Area */}
            <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4 bg-[#F9FBFA] max-h-[520px]">
              <div className="text-center">
                <span className="inline-block px-3 py-1 rounded-[6px] bg-white border border-[#DEE5E0] text-[11px] font-semibold text-[#64736C]">
                  امروز
                </span>
              </div>

              {activeConv.messages.length === 0 && (
                <div className="text-center py-10 text-sm text-[#64736C]">
                  هنوز پیامی ارسال نشده است. اولین پیام را بنویسید.
                </div>
              )}

              {activeConv.messages.map((msg) => (
                <div
                  key={msg.id}
                  className={`flex flex-col ${msg.isMine ? 'items-start' : 'items-end'}`}
                >
                  <div
                    className={`max-w-[85%] sm:max-w-[70%] rounded-2xl p-3 text-[13.5px] leading-relaxed border ${
                      msg.isMine
                        ? 'bg-[#006B47] text-white border-[#005C3D]'
                        : 'bg-white text-[#111815] border-[#DEE5E0]'
                    }`}
                  >
                    {msg.senderName && !msg.isMine && (
                      <div className="text-[11px] font-bold text-[#006B47] mb-1">
                        {msg.senderName}
                      </div>
                    )}
                    {msg.imageUrl && (
                      <MediaImage
                        src={msg.imageUrl}
                        alt="تصویر پیوست‌شده در گفتگو"
                        onClick={() =>
                          setLightboxImage({ url: msg.imageUrl!, alt: 'تصویر پیوست‌شده در گفتگو' })
                        }
                        className="w-full rounded-xl mb-2 object-cover max-h-60"
                      />
                    )}
                    <p>{msg.text}</p>
                    <div
                      className={`mt-1.5 flex items-center gap-1 text-[10.5px] tabular-nums ${
                        msg.isMine ? 'text-emerald-100' : 'text-[#64736C]'
                      }`}
                    >
                      <span>{msg.createdAt}</span>
                      {msg.isMine && <CheckCheck className="w-3.5 h-3.5" />}
                    </div>
                  </div>
                </div>
              ))}
            </div>

            {/* Image Attachment Picker (real upload + quick gallery) */}
            {attachOpen && (
              <div className="px-4 py-2.5 border-t border-[#EDF2EE] bg-white flex items-center gap-2 overflow-x-auto no-scrollbar">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/gif"
                  onChange={handleFileUpload}
                  className="hidden"
                />
                <button
                  type="button"
                  disabled={uploading}
                  onClick={() => fileInputRef.current?.click()}
                  className="flex items-center gap-2 px-3 py-2 rounded-lg border border-[#006B47] bg-[#E1F2E9] text-[#005437] text-[11.5px] font-bold shrink-0 cursor-pointer"
                >
                  <Upload className="w-4 h-4" />
                  <span>{uploading ? 'در حال آپلود...' : 'آپلود از دستگاه'}</span>
                </button>
                {[
                  { url: ASSETS.rashtSquare, label: 'میدان شهرداری رشت' },
                  { url: ASSETS.azadiTower, label: 'برج آزادی' },
                  { url: ASSETS.mirzaMemorial, label: 'میرزا کوچک‌خان' },
                  { url: ASSETS.iranFlag, label: 'پرچم ایران' },
                ].map((img) => (
                  <button
                    key={img.label}
                    type="button"
                    onClick={() => {
                      sendMessage(activeConv.id, img.label, img.url);
                      setAttachOpen(false);
                    }}
                    className="flex items-center gap-2 p-1.5 pl-3 rounded-lg border border-[#DEE5E0] bg-[#F7FAF8] hover:bg-[#E1F2E9] text-[11.5px] font-semibold shrink-0 cursor-pointer"
                  >
                    <img src={img.url} alt="" className="w-8 h-8 rounded object-cover" />
                    <span>{img.label}</span>
                  </button>
                ))}
              </div>
            )}

            {/* Composer */}
            <form
              onSubmit={handleSend}
              className="p-3 sm:p-4 border-t border-[#EDF2EE] bg-white flex items-center gap-2"
            >
              <button
                type="button"
                onClick={() => setAttachOpen((v) => !v)}
                aria-label="پیوست تصویر"
                className="calm-control w-10 h-10 flex items-center justify-center bg-white text-[#43504A] hover:text-[#006B47] cursor-pointer shrink-0"
              >
                <ImageIcon className="w-4 h-4" />
              </button>
              <input
                type="text"
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                placeholder="پیام خود را بنویسید..."
                aria-label="متن پیام"
                className="calm-input flex-1 h-10 px-3.5 text-[13px]"
              />
              <CalmButton type="submit" variant="primary" size="md">
                <Send className="w-4 h-4" />
                <span>ارسال</span>
              </CalmButton>
            </form>
          </>
        ) : null}
      </section>

      {/* New Conversation User Picker Modal */}
      {newChatOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="شروع گفتگوی جدید"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
          onClick={() => setNewChatOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="calm-card w-full max-w-md p-5 space-y-3 max-h-[80vh] flex flex-col"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-[16px] font-extrabold text-[#111815]">شروع گفتگوی جدید</h2>
              <button
                type="button"
                onClick={() => setNewChatOpen(false)}
                aria-label="بستن"
                className="p-1 text-[#64736C] hover:text-[#111815] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="relative">
              <Search className="w-4 h-4 text-[#64736C] absolute right-3 top-2.5 pointer-events-none" />
              <input
                type="search"
                value={userSearch}
                onChange={(e) => setUserSearch(e.target.value)}
                placeholder="جستجوی نام، @آیدی یا شهر..."
                className="calm-input w-full h-9 pr-9 pl-3 text-[13px]"
              />
            </div>
            <div className="flex-1 overflow-y-auto divide-y divide-[#EDF2EE]">
              {candidateUsers.map((u) => (
                <button
                  key={u.id}
                  type="button"
                  onClick={() => handleStartWithUser(u)}
                  className="w-full py-2.5 px-2 flex items-center justify-between gap-3 text-right hover:bg-[#F4F8F6] rounded-lg cursor-pointer"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <FramedAvatar
                      src={u.avatarUrl}
                      initials={u.avatarInitials}
                      tint={u.avatarTint}
                      alt={u.name}
                      isOnline={u.isOnline}
                      size="sm"
                    />
                    <div className="min-w-0">
                      <div className="text-[13px] font-bold text-[#111815] truncate">{u.name}</div>
                      <div dir="ltr" className="text-[11px] text-[#64736C] inline-block">
                        {u.handle}
                      </div>
                    </div>
                  </div>
                  <span className="text-[11.5px] font-semibold text-[#006B47] shrink-0">
                    گفتگو
                  </span>
                </button>
              ))}
              {candidateUsers.length === 0 && (
                <div className="py-8 text-center text-[13px] text-[#64736C]">
                  کاربری با این مشخصات پیدا نشد.
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
