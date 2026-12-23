import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  CheckCheck,
  Image as ImageIcon,
  Info,
  LogOut,
  MapPin,
  MessageSquare,
  Newspaper,
  Send,
  Share2,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import type { HamnavaStore } from '../../store/useHamnavaStore';
import { formatPersianNumber } from '../../utils/hamnavaLogic';
import {
  CalmButton,
  FramedAvatar,
  MediaImage,
} from '../ui/CalmKit';
import { PostCard } from './PostCard';

export const GroupDetailView: React.FC<{ store: HamnavaStore }> = ({ store }) => {
  const {
    state,
    selectedGroupId,
    navigate,
    toggleGroupMembership,
    openGroupChat,
    sendMessage,
    uploadImageFile,
    createPost,
    setLightboxImage,
    pushToast,
  } = store;

  const group = useMemo(
    () => state.groups.find((g) => g.id === selectedGroupId) ?? state.groups[0],
    [state.groups, selectedGroupId]
  );

  const [tab, setTab] = useState<'chat' | 'posts'>('chat');
  const [infoOpen, setInfoOpen] = useState(false);
  const [chatConvId, setChatConvId] = useState<string | null>(null);
  const [loadingChat, setLoadingChat] = useState(false);
  const [messageText, setMessageText] = useState('');
  const [chatImageUrl, setChatImageUrl] = useState<string | null>(null);
  const [uploadingChatImg, setUploadingChatImg] = useState(false);

  const [postText, setPostText] = useState('');
  const [postImageUrl, setPostImageUrl] = useState<string | null>(null);
  const [uploadingPostImg, setUploadingPostImg] = useState(false);

  const chatFileRef = useRef<HTMLInputElement>(null);
  const postFileRef = useRef<HTMLInputElement>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  const matchedConv = useMemo(() => {
    if (!group) return null;
    if (chatConvId) {
      const byId = state.conversations.find((c) => c.id === chatConvId);
      if (byId) return byId;
    }
    return (
      state.conversations.find(
        (c) => c.id === `conv-grp-${group.id}` || (c.isGroup && c.participantName === group.name)
      ) ?? null
    );
  }, [state.conversations, group, chatConvId]);

  useEffect(() => {
    if (!group || !state.isAuthenticated || !group.isMember) return;
    if (matchedConv) {
      setChatConvId(matchedConv.id);
      return;
    }
    let cancelled = false;
    setLoadingChat(true);
    openGroupChat(group.id).then((conv) => {
      if (!cancelled) {
        if (conv) setChatConvId(conv.id);
        setLoadingChat(false);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [group?.id, group?.isMember, state.isAuthenticated, matchedConv?.id, openGroupChat]);

  useEffect(() => {
    if (tab === 'chat') {
      messagesEndRef.current?.scrollIntoView({ behavior: 'auto' });
    }
  }, [matchedConv?.messages.length, tab]);

  const groupPosts = useMemo(() => {
    if (!group) return [];
    const cityKeyword = group.city.split('،')[0].trim();
    return state.posts.filter(
      (p) =>
        p.audience === 'group' ||
        p.city.includes(cityKeyword) ||
        p.content.includes(cityKeyword) ||
        p.hashtags.some((h) => h.includes(cityKeyword))
    );
  }, [state.posts, group]);

  const userById = useMemo(
    () => new Map(state.users.map((u) => [u.id, u])),
    [state.users]
  );

  const userByName = useMemo(
    () => new Map(state.users.map((u) => [u.name, u])),
    [state.users]
  );

  if (!group) {
    return (
      <div className="h-full flex items-center justify-center p-6">
        <div className="calm-card p-6 text-center space-y-3 max-w-sm w-full">
          <h1 className="text-[16px] font-bold text-[#111815]">گروه یافت نشد</h1>
          <CalmButton variant="primary" size="sm" onClick={() => navigate('friends')}>
            بازگشت به لیست گروه‌ها
          </CalmButton>
        </div>
      </div>
    );
  }

  const handleJoinAndOpen = async () => {
    if (!state.isAuthenticated) {
      pushToast('برای عضویت و ورود به گفتگو، ابتدا وارد حساب خود شوید.', 'info');
      navigate('auth');
      return;
    }
    await toggleGroupMembership(group.id);
  };

  const handleChatFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      pushToast('ارسال فیلم مجاز نیست؛ فقط تصویر قابل بارگذاری است.', 'error');
      return;
    }
    setUploadingChatImg(true);
    const url = await uploadImageFile(file);
    setUploadingChatImg(false);
    if (url) setChatImageUrl(url);
  };

  const handlePostFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      pushToast('ارسال فیلم مجاز نیست؛ فقط تصویر قابل بارگذاری است.', 'error');
      return;
    }
    setUploadingPostImg(true);
    const url = await uploadImageFile(file);
    setUploadingPostImg(false);
    if (url) setPostImageUrl(url);
  };

  const handleSendChat = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!state.isAuthenticated) {
      navigate('auth');
      return;
    }
    if (!group.isMember) {
      pushToast('ابتدا عضو این گروه شوید.', 'info');
      return;
    }
    if (!messageText.trim() && !chatImageUrl) return;
    let targetId = matchedConv?.id ?? chatConvId;
    if (!targetId) {
      const opened = await openGroupChat(group.id);
      targetId = opened?.id ?? null;
    }
    if (!targetId) return;
    sendMessage(targetId, messageText.trim(), chatImageUrl ?? undefined);
    setMessageText('');
    setChatImageUrl(null);
  };

  const handlePublishGroupPost = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!state.isAuthenticated) {
      navigate('auth');
      return;
    }
    if (postText.trim().length < 5) {
      pushToast('متن پست باید حداقل ۵ نویسه باشد.', 'error');
      return;
    }
    const res = await createPost({
      content: postText.trim(),
      city: group.city,
      audience: 'group',
      imageUrl: postImageUrl ?? undefined,
      imageUrls: postImageUrl ? [postImageUrl] : undefined,
      imageAlt: `گزارش تصویری در گروه ${group.name}`,
    });
    if (res.ok) {
      setPostText('');
      setPostImageUrl(null);
    }
  };

  const handleShare = () => {
    navigator.clipboard?.writeText(window.location.href).catch(() => {});
    pushToast('لینک گروه در حافظه کپی شد.');
  };

  const messages = matchedConv?.messages ?? [];

  return (
    <div className="flex flex-col flex-1 min-h-0 h-full overflow-hidden bg-white dark:bg-[#0A0A0A] lg:rounded-2xl lg:border lg:border-[#DEE5E0] lg:dark:border-[#222222] lg:shadow-sm">
      {/* Telegram-Style Compact Top Bar */}
      <header className="shrink-0 h-14 px-2.5 sm:px-3.5 bg-white dark:bg-[#0A0A0A] border-b border-[#DEE5E0] dark:border-[#222222] flex items-center justify-between gap-2 z-20">
        <div className="flex items-center gap-2 min-w-0 flex-1">
          <button
            type="button"
            onClick={() => navigate('friends')}
            aria-label="بازگشت به گروه‌ها"
            className="w-9 h-9 rounded-xl flex items-center justify-center text-[#111815] hover:bg-[#F1F5F2] dark:hover:bg-[#171717] shrink-0 cursor-pointer transition-colors"
          >
            <ArrowRight className="w-5 h-5" />
          </button>

          <button
            type="button"
            onClick={() => setInfoOpen((v) => !v)}
            className="flex items-center gap-2.5 min-w-0 flex-1 text-right cursor-pointer"
          >
            <div className="relative shrink-0">
              <MediaImage
                src={group.coverUrl}
                alt={group.name}
                className="w-10 h-10 rounded-xl object-cover border border-[#A8D5BE] dark:border-[#1E6B4B]"
              />
              <span className="absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full bg-[#0C9A63] border-2 border-white dark:border-[#0A0A0A]" />
            </div>
            <div className="min-w-0">
              <h1 className="text-[13.5px] sm:text-[14.5px] font-extrabold text-[#111815] truncate leading-tight">
                {group.name}
              </h1>
              <p className="text-[11px] text-[#64736C] truncate leading-tight mt-0.5 tabular-nums">
                {formatPersianNumber(group.membersCount)} عضو · {group.city.split('،')[0]}
              </p>
            </div>
          </button>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {/* Compact Chat / Posts Segmented Toggle */}
          <div className="flex items-center gap-0.5 p-0.5 rounded-lg bg-[#F1F5F2] dark:bg-[#141414] border border-[#DEE5E0] dark:border-[#242424]">
            <button
              type="button"
              onClick={() => setTab('chat')}
              aria-label="گفتگوی گروهی"
              title="گفتگو"
              className={`h-8 px-2.5 rounded-md inline-flex items-center gap-1 text-[11.5px] font-bold transition-colors cursor-pointer ${
                tab === 'chat'
                  ? 'bg-[#006B47] text-white'
                  : 'text-[#43504A] hover:text-[#111815]'
              }`}
            >
              <MessageSquare className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">گفتگو</span>
            </button>
            <button
              type="button"
              onClick={() => setTab('posts')}
              aria-label="پست‌های گروه"
              title="پست‌ها"
              className={`h-8 px-2.5 rounded-md inline-flex items-center gap-1 text-[11.5px] font-bold transition-colors cursor-pointer ${
                tab === 'posts'
                  ? 'bg-[#006B47] text-white'
                  : 'text-[#43504A] hover:text-[#111815]'
              }`}
            >
              <Newspaper className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">پست‌ها</span>
            </button>
          </div>

          <button
            type="button"
            onClick={() => setInfoOpen((v) => !v)}
            aria-label="اطلاعات گروه"
            title="اطلاعات گروه"
            className={`w-9 h-9 rounded-xl flex items-center justify-center transition-colors cursor-pointer ${
              infoOpen
                ? 'bg-[#E1F2E9] text-[#005437]'
                : 'text-[#43504A] hover:bg-[#F1F5F2] dark:hover:bg-[#171717]'
            }`}
          >
            <Info className="w-4.5 h-4.5" />
          </button>
        </div>
      </header>

      {/* Collapsible Group Info Drawer (only visible when user taps header info!) */}
      {infoOpen && (
        <div className="shrink-0 px-4 py-3 bg-[#F7FAF8] dark:bg-[#0E0E0E] border-b border-[#DEE5E0] dark:border-[#222222] space-y-2.5">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[12.5px] text-[#43504A] leading-relaxed">{group.description}</p>
              <div className="flex items-center gap-3 mt-1.5 text-[11.5px] text-[#64736C] flex-wrap">
                <span className="inline-flex items-center gap-1">
                  <MapPin className="w-3.5 h-3.5" />
                  {group.city}
                </span>
                <span className="inline-flex items-center gap-1 tabular-nums">
                  <Users className="w-3.5 h-3.5" />
                  {formatPersianNumber(group.membersCount)} عضو
                </span>
                <span>مدیر گروه: {group.adminName}</span>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setInfoOpen(false)}
              aria-label="بستن اطلاعات"
              className="p-1 text-[#64736C] hover:text-[#111815] cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            <CalmButton variant="secondary" size="sm" onClick={handleShare}>
              <Share2 className="w-3.5 h-3.5" />
              <span>کپی لینک گروه</span>
            </CalmButton>
            {group.isMember ? (
              <CalmButton
                variant="danger"
                size="sm"
                onClick={() => toggleGroupMembership(group.id)}
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>ترک گروه</span>
              </CalmButton>
            ) : (
              <CalmButton variant="primary" size="sm" onClick={handleJoinAndOpen}>
                <UserPlus className="w-3.5 h-3.5" />
                <span>عضویت در گروه</span>
              </CalmButton>
            )}
          </div>
        </div>
      )}

      {/* TAB: Full-Screen Telegram Chat */}
      {tab === 'chat' && (
        <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
          <div className="flex-1 min-h-0 overflow-y-auto telegram-chat-bg px-3 sm:px-5 py-3 flex flex-col">
            {!state.isAuthenticated ? (
              <div className="my-auto mx-auto max-w-xs w-full calm-card p-6 text-center space-y-3">
                <div className="w-12 h-12 mx-auto rounded-2xl bg-[#E1F2E9] flex items-center justify-center text-[#006B47]">
                  <MessageSquare className="w-6 h-6" />
                </div>
                <h2 className="text-[14.5px] font-extrabold text-[#111815]">
                  گفتگوی گروهی «{group.name}»
                </h2>
                <p className="text-[12px] text-[#64736C] leading-relaxed">
                  برای مشاهده پیام‌ها و ارسال متن یا تصویر وارد حساب کاربری شوید.
                </p>
                <CalmButton
                  variant="primary"
                  size="md"
                  className="w-full"
                  onClick={() => navigate('auth')}
                >
                  ورود / ثبت‌نام
                </CalmButton>
              </div>
            ) : !group.isMember ? (
              <div className="my-auto mx-auto max-w-xs w-full calm-card p-6 text-center space-y-3">
                <div className="w-12 h-12 mx-auto rounded-2xl bg-[#E1F2E9] flex items-center justify-center text-[#006B47]">
                  <Users className="w-6 h-6" />
                </div>
                <h2 className="text-[14.5px] font-extrabold text-[#111815]">
                  هنوز عضو این گروه نیستید
                </h2>
                <p className="text-[12px] text-[#64736C] leading-relaxed">
                  با پیوستن به گروه می‌توانید به صورت مستقیم با اعضا گفتگو کنید.
                </p>
                <CalmButton
                  variant="primary"
                  size="md"
                  className="w-full"
                  onClick={handleJoinAndOpen}
                >
                  عضویت و ورود به گفتگو
                </CalmButton>
              </div>
            ) : (
              <div className="space-y-2.5 flex-1 flex flex-col justify-end">
                <div className="flex justify-center my-1">
                  <span className="px-3 py-0.5 rounded-full bg-black/15 dark:bg-white/10 text-[#111815] dark:text-white/80 text-[10.5px] font-bold backdrop-blur-xs">
                    امروز
                  </span>
                </div>

                {loadingChat && messages.length === 0 ? (
                  <p className="text-[12px] text-[#64736C] text-center py-6">
                    در حال بارگذاری گفتگو...
                  </p>
                ) : messages.length === 0 ? (
                  <div className="my-auto flex justify-center">
                    <div className="px-4 py-2 rounded-xl bg-white/80 dark:bg-black/60 text-[12px] text-[#43504A] border border-[#DEE5E0] dark:border-[#222222]">
                      اولین پیام این گروه را ارسال کنید!
                    </div>
                  </div>
                ) : (
                  messages.map((msg) => {
                    const mine = msg.senderId === state.currentUser.id || msg.isMine;
                    const senderUser =
                      userById.get(msg.senderId) ||
                      (msg.senderName ? userByName.get(msg.senderName) : undefined);
                    const senderAvatar = senderUser?.avatarUrl;
                    const senderInitials =
                      senderUser?.avatarInitials || (msg.senderName?.slice(0, 2) ?? 'کا');
                    const senderTint = senderUser?.avatarTint || '#146A5D';

                    return (
                      <div
                        key={msg.id}
                        className={`flex items-end gap-2 ${
                          mine ? 'justify-start' : 'justify-end'
                        }`}
                      >
                        {!mine && (
                          <div className="shrink-0 mb-0.5">
                            {senderAvatar ? (
                              <img
                                src={senderAvatar}
                                alt={msg.senderName || 'کاربر'}
                                referrerPolicy="no-referrer"
                                className="w-7 h-7 rounded-lg object-cover border border-[#A8D5BE] dark:border-[#1E6B4B]"
                              />
                            ) : (
                              <div
                                style={{ backgroundColor: senderTint }}
                                className="w-7 h-7 rounded-lg flex items-center justify-center text-[10px] font-bold text-white"
                              >
                                {senderInitials}
                              </div>
                            )}
                          </div>
                        )}

                        <div
                          className={`max-w-[82%] sm:max-w-[68%] px-3 py-2 text-[13px] leading-relaxed shadow-xs ${
                            mine
                              ? 'bg-[#006B47] dark:bg-[#0D5C3E] text-white rounded-2xl rounded-br-xs'
                              : 'bg-white dark:bg-[#141414] text-[#111815] dark:text-[#F5F5F5] border border-[#DCE5DF] dark:border-[#242424] rounded-2xl rounded-bl-xs'
                          }`}
                        >
                          {!mine && msg.senderName && (
                            <div className="text-[11px] font-extrabold text-[#006B47] dark:text-[#34D399] mb-0.5">
                              {msg.senderName}
                            </div>
                          )}

                          {msg.imageUrl && (
                            <MediaImage
                              src={msg.imageUrl}
                              alt="تصویر ارسالی در گروه"
                              onClick={() =>
                                setLightboxImage({
                                  url: msg.imageUrl!,
                                  alt: msg.senderName || group.name,
                                })
                              }
                              className="w-full max-h-64 object-cover rounded-xl mb-1.5"
                            />
                          )}

                          {msg.text && (
                            <p className="whitespace-pre-wrap break-words">{msg.text}</p>
                          )}

                          <div
                            className={`flex items-center gap-1 justify-end mt-1 text-[10px] tabular-nums ${
                              mine ? 'text-emerald-100/90' : 'text-[#64736C]'
                            }`}
                          >
                            <span>{msg.createdAt}</span>
                            {mine && <CheckCheck className="w-3.5 h-3.5" />}
                          </div>
                        </div>
                      </div>
                    );
                  })
                )}
                <div ref={messagesEndRef} />
              </div>
            )}
          </div>

          {/* Staged image preview right above pinned composer */}
          {chatImageUrl && state.isAuthenticated && group.isMember && (
            <div className="shrink-0 px-3 pt-2 bg-white dark:bg-[#0A0A0A] border-t border-[#EDF2EE] dark:border-[#222222]">
              <div className="relative inline-block">
                <img
                  src={chatImageUrl}
                  alt="پیش‌نمایش تصویر"
                  className="w-20 h-16 object-cover rounded-lg border border-[#DEE5E0] dark:border-[#2A2A2A]"
                />
                <button
                  type="button"
                  onClick={() => setChatImageUrl(null)}
                  aria-label="حذف تصویر"
                  className="absolute -top-2 -left-2 w-5 h-5 rounded-full bg-[#8C2D3D] text-white flex items-center justify-center cursor-pointer"
                >
                  <X className="w-3 h-3" />
                </button>
              </div>
            </div>
          )}

          {/* Pinned Bottom Telegram Input Bar (Always visible, ZERO scrolling!) */}
          {state.isAuthenticated && group.isMember && (
            <form
              onSubmit={handleSendChat}
              className="shrink-0 px-2.5 sm:px-3 py-2 bg-white dark:bg-[#0A0A0A] border-t border-[#DEE5E0] dark:border-[#222222] flex items-center gap-2"
            >
              <input
                ref={chatFileRef}
                type="file"
                accept="image/jpeg,image/png,image/webp,image/gif"
                onChange={handleChatFileChange}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => chatFileRef.current?.click()}
                disabled={uploadingChatImg}
                aria-label="ارسال تصویر"
                title="پیوست تصویر (فقط عکس)"
                className="w-10 h-10 rounded-full flex items-center justify-center text-[#006B47] hover:bg-[#E1F2E9] dark:hover:bg-[#0A1F16] shrink-0 cursor-pointer transition-colors"
              >
                <ImageIcon className="w-5 h-5" />
              </button>

              <input
                type="text"
                value={messageText}
                onChange={(e) => setMessageText(e.target.value)}
                placeholder="پیام خود را بنویسید..."
                className="flex-1 h-10 px-4 rounded-full bg-[#F1F5F2] dark:bg-[#141414] border border-[#DEE5E0] dark:border-[#262626] text-[13.5px] text-[#111815] dark:text-[#F5F5F5] placeholder:text-[#64736C] focus:outline-none focus:border-[#006B47] min-w-0"
              />

              <button
                type="submit"
                aria-label="ارسال پیام"
                className="w-10 h-10 rounded-full bg-[#006B47] hover:bg-[#005638] text-white flex items-center justify-center shrink-0 cursor-pointer transition-colors"
              >
                <Send className="w-4.5 h-4.5" />
              </button>
            </form>
          )}
        </div>
      )}

      {/* TAB: Group Posts (Internally scrolling, zero outer scroll) */}
      {tab === 'posts' && (
        <div className="flex-1 min-h-0 overflow-y-auto bg-[#F4F7F5] dark:bg-[#000000] p-3 sm:p-4 space-y-3.5">
          <form onSubmit={handlePublishGroupPost} className="calm-card p-3.5 space-y-2.5">
            <div className="flex items-start gap-2.5">
              <FramedAvatar
                src={state.currentUser.avatarUrl}
                initials={state.currentUser.avatarInitials}
                tint={state.currentUser.avatarTint}
                alt={state.currentUser.name}
                isOnline={state.isAuthenticated}
                size="sm"
              />
              <textarea
                rows={2}
                value={postText}
                onChange={(e) => setPostText(e.target.value)}
                placeholder={`مطلب خود را در «${group.name}» بنویسید...`}
                className="calm-input flex-1 p-2.5 text-[13px] resize-none"
              />
            </div>

            {postImageUrl && (
              <div className="relative inline-block">
                <img
                  src={postImageUrl}
                  alt="پیش‌نمایش تصویر پست"
                  className="w-28 h-20 object-cover rounded-xl border border-[#DEE5E0]"
                />
                <button
                  type="button"
                  onClick={() => setPostImageUrl(null)}
                  aria-label="حذف تصویر پست"
                  className="absolute -top-2 -left-2 w-5 h-5 rounded-full bg-[#8C2D3D] text-white flex items-center justify-center cursor-pointer"
                >
                  <X className="w-3 h-3" />
                </button>
              </div>
            )}

            <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#EDF2EE]">
              <div>
                <input
                  ref={postFileRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/gif"
                  onChange={handlePostFileChange}
                  className="hidden"
                />
                <CalmButton
                  type="button"
                  variant="secondary"
                  size="sm"
                  disabled={uploadingPostImg}
                  onClick={() => postFileRef.current?.click()}
                >
                  <ImageIcon className="w-4 h-4 text-[#006B47]" />
                  <span>{uploadingPostImg ? 'در حال بارگذاری...' : 'افزودن تصویر'}</span>
                </CalmButton>
              </div>
              <CalmButton type="submit" variant="primary" size="sm">
                انتشار در گروه
              </CalmButton>
            </div>
          </form>

          {groupPosts.length === 0 ? (
            <div className="calm-card p-6 text-center text-[13px] text-[#64736C]">
              هنوز پستی برای این گروه ثبت نشده است.
            </div>
          ) : (
            groupPosts.map((post) => <PostCard key={post.id} post={post} store={store} />)
          )}
        </div>
      )}
    </div>
  );
};
