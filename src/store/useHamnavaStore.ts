import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  INITIAL_CONTESTS,
  INITIAL_CURRENT_USER,
  INITIAL_EVENTS,
  INITIAL_GROUPS,
  INITIAL_POSTS,
  INITIAL_PRIVACY_SETTINGS,
  INITIAL_SYSTEM_SETTINGS,
  INITIAL_USERS,
} from '../data/seedData';
import type {
  ActiveSession,
  AppRoute,
  AuditLogItem,
  CommunityGroup,
  ContestItem,
  Conversation,
  FriendRequest,
  GatheringEvent,
  GroupReport,
  ModerationCase,
  NotificationItem,
  PostComment,
  PostDraft,
  PostItem,
  SystemSettings,
  ToastItem,
  UserAccount,
  UserPrivacySettings,
  UserRole,
  VerificationRequest,
} from '../types/hamnava';
import { apiRequest, readFileAsDataUrl, setAuthToken } from '../utils/apiClient';
import { pathToRoute, routeToPath } from '../utils/hamnavaLogic';

const THEME_KEY = 'hamnava_theme';

interface ServerStatePayload {
  auth: {
    isAuthenticated: boolean;
    isAdmin: boolean;
    adminSetupRequired: boolean;
    currentUser: UserAccount;
  };
  users: UserAccount[];
  posts: PostItem[];
  comments: PostComment[];
  conversations: Conversation[];
  notifications: NotificationItem[];
  friendRequests: FriendRequest[];
  groups: CommunityGroup[];
  events: GatheringEvent[];
  contests: ContestItem[];
  cases: ModerationCase[];
  groupReports: GroupReport[];
  verificationRequests: VerificationRequest[];
  auditLogs: AuditLogItem[];
  systemSettings: SystemSettings;
  privacySettings: UserPrivacySettings;
  sessions: ActiveSession[];
  drafts: PostDraft[];
  blockedUserIds: string[];
  mutedUserIds: string[];
}

export interface ClientState {
  currentUser: UserAccount;
  isAuthenticated: boolean;
  isAdmin: boolean;
  adminSetupRequired: boolean;
  users: UserAccount[];
  posts: PostItem[];
  comments: PostComment[];
  conversations: Conversation[];
  notifications: NotificationItem[];
  friendRequests: FriendRequest[];
  groups: CommunityGroup[];
  events: GatheringEvent[];
  contests: ContestItem[];
  cases: ModerationCase[];
  groupReports: GroupReport[];
  verificationRequests: VerificationRequest[];
  auditLogs: AuditLogItem[];
  systemSettings: SystemSettings;
  privacySettings: UserPrivacySettings;
  sessions: ActiveSession[];
  drafts: PostDraft[];
  blockedUserIds: string[];
  mutedUserIds: string[];
}

const INITIAL_FALLBACK_STATE: ClientState = {
  currentUser: INITIAL_CURRENT_USER,
  isAuthenticated: false,
  isAdmin: false,
  adminSetupRequired: true,
  users: INITIAL_USERS,
  posts: INITIAL_POSTS,
  comments: [],
  conversations: [],
  notifications: [],
  friendRequests: [],
  groups: INITIAL_GROUPS,
  events: INITIAL_EVENTS,
  contests: INITIAL_CONTESTS.map((c) => ({ ...c, correctOptionId: undefined })),
  cases: [],
  groupReports: [],
  verificationRequests: [],
  auditLogs: [],
  systemSettings: INITIAL_SYSTEM_SETTINGS,
  privacySettings: INITIAL_PRIVACY_SETTINGS,
  sessions: [],
  drafts: [],
  blockedUserIds: [],
  mutedUserIds: [],
};

function loadTheme(): 'light' | 'dark' {
  try {
    return window.localStorage.getItem(THEME_KEY) === 'dark' ? 'dark' : 'light';
  } catch {
    return 'light';
  }
}

export function useHamnavaStore() {
  const initialRoute = useMemo(() => pathToRoute(window.location.pathname), []);

  const [rawState, setRawState] = useState<ClientState>(INITIAL_FALLBACK_STATE);
  const [loading, setLoading] = useState(true);
  const [route, setRoute] = useState<AppRoute>(initialRoute.route);
  const [selectedPostId, setSelectedPostId] = useState<string>(initialRoute.postId ?? 'post-1');
  const [selectedGroupId, setSelectedGroupId] = useState<string>(initialRoute.groupId ?? 'grp-rasht');
  const [selectedCaseId, setSelectedCaseId] = useState<string>(initialRoute.caseId ?? 'case-1');
  const [selectedProfileHandle, setSelectedProfileHandle] = useState<string | null>(
    initialRoute.handle ?? null
  );
  const [selectedConversationId, setSelectedConversationId] = useState<string>('conv-1');
  const [lightboxImage, setLightboxImage] = useState<{ url: string; alt: string } | null>(null);
  const [globalSearch, setGlobalSearch] = useState<string>('');
  const [adminSearch, setAdminSearch] = useState<string>('');
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [theme, setTheme] = useState<'light' | 'dark'>(loadTheme);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const toastTimerRefs = useRef<number[]>([]);
  const knownNotificationIds = useRef<Set<string> | null>(null);

  // Apply Dark Mode class to <html>
  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    try {
      window.localStorage.setItem(THEME_KEY, theme);
    } catch {
      // ignore
    }
  }, [theme]);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
  }, []);

  // Pure clock tick — NEVER serializes state to localStorage!
  useEffect(() => {
    const id = window.setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => window.clearInterval(id);
  }, []);

  // Derived contests with live countdown computed from server endsAt
  const state: ClientState = useMemo(() => {
    const contests = rawState.contests.map((c) => {
      if (c.status !== 'active' || !c.endsAt) return c;
      const secs = Math.max(0, Math.floor((c.endsAt - nowMs) / 1000));
      return { ...c, remainingSeconds: secs };
    });
    return { ...rawState, contests };
  }, [rawState, nowMs]);

  useEffect(() => {
    return () => {
      toastTimerRefs.current.forEach((id) => window.clearTimeout(id));
    };
  }, []);

  const pushToast = useCallback((message: string, tone: ToastItem['tone'] = 'success') => {
    const id = `t-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev.slice(-3), { id, message, tone }]);
    const timer = window.setTimeout(() => {
      setToasts((prev) => prev.filter((item) => item.id !== id));
    }, 3600);
    toastTimerRefs.current.push(timer);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const refreshFromServer = useCallback(async () => {
    try {
      const data = await apiRequest<ServerStatePayload>('/api/bootstrap');
      setRawState({
        currentUser: data.auth.currentUser,
        isAuthenticated: data.auth.isAuthenticated,
        isAdmin: data.auth.isAdmin,
        adminSetupRequired: data.auth.adminSetupRequired,
        users: data.users,
        posts: data.posts,
        comments: data.comments,
        conversations: data.conversations,
        notifications: data.notifications,
        friendRequests: data.friendRequests,
        groups: data.groups,
        events: data.events,
        contests: data.contests,
        cases: data.cases,
        groupReports: data.groupReports,
        verificationRequests: data.verificationRequests,
        auditLogs: data.auditLogs,
        systemSettings: data.systemSettings,
        privacySettings: data.privacySettings,
        sessions: data.sessions,
        drafts: data.drafts,
        blockedUserIds: data.blockedUserIds,
        mutedUserIds: data.mutedUserIds,
      });

      const currentNotificationIds = new Set(data.notifications.map((notification) => notification.id));
      if (knownNotificationIds.current === null) {
        knownNotificationIds.current = currentNotificationIds;
      } else {
        const newNotifications = data.notifications.filter(
          (notification) => !knownNotificationIds.current?.has(notification.id) && !notification.read
        );
        knownNotificationIds.current = currentNotificationIds;
        if (
          data.privacySettings.browserNotifications &&
          typeof Notification !== 'undefined' &&
          Notification.permission === 'granted'
        ) {
          for (const notification of newNotifications) {
            if (
              !data.privacySettings.directMentionAlerts &&
              (notification.type === 'mention' || notification.type === 'comment')
            ) {
              continue;
            }
            const browserNotification = new Notification('میدان‌یار', {
              body: `${notification.actorName} ${notification.text}`,
              icon: '/pwa-192x192.png',
              tag: notification.id,
            });
            browserNotification.onclick = () => window.focus();
          }
        }
      }
    } catch {
      // Keep current view state if offline
    } finally {
      setLoading(false);
    }
  }, []);

  // Initial load
  useEffect(() => {
    refreshFromServer();
  }, [refreshFromServer]);

  // Real-time Server-Sent Events subscription
  useEffect(() => {
    let es: EventSource | null = null;
    try {
      es = new EventSource('/api/events');
      es.onmessage = (event) => {
        try {
          const payload = JSON.parse(event.data) as { type?: string };
          if (payload.type === 'state_updated') {
            refreshFromServer();
          }
        } catch {
          // ignore keepalive
        }
      };
    } catch {
      // SSE unavailable
    }
    return () => {
      es?.close();
    };
  }, [refreshFromServer]);

  // Browser Back/Forward URL sync
  useEffect(() => {
    const handlePop = () => {
      const parsed = pathToRoute(window.location.pathname);
      setRoute(parsed.route);
      if (parsed.postId) setSelectedPostId(parsed.postId);
      if (parsed.groupId) setSelectedGroupId(parsed.groupId);
      if (parsed.caseId) setSelectedCaseId(parsed.caseId);
      setSelectedProfileHandle(parsed.handle ?? null);
    };
    window.addEventListener('popstate', handlePop);
    return () => window.removeEventListener('popstate', handlePop);
  }, []);

  const navigate = useCallback(
    (
      nextRoute: AppRoute,
      opts?: {
        postId?: string;
        groupId?: string;
        caseId?: string;
        conversationId?: string;
        handle?: string;
      }
    ) => {
      if (opts?.postId) setSelectedPostId(opts.postId);
      if (opts?.groupId) setSelectedGroupId(opts.groupId);
      if (opts?.caseId) setSelectedCaseId(opts.caseId);
      if (opts?.conversationId) setSelectedConversationId(opts.conversationId);
      if (nextRoute === 'profile') {
        setSelectedProfileHandle(opts?.handle ?? null);
      }
      setRoute(nextRoute);
      const nextPath = routeToPath(nextRoute, {
        postId: opts?.postId,
        groupId: opts?.groupId,
        caseId: opts?.caseId,
        handle: opts?.handle,
      });
      if (window.location.pathname !== nextPath) {
        window.history.pushState({}, '', nextPath);
      }
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },
    []
  );

  const handleAuthError = useCallback(
    (err: unknown) => {
      const error = err as Error & { status?: number };
      pushToast(error.message || 'خطایی رخ داد.', 'error');
      if (error.status === 401) {
        navigate('auth');
      }
    },
    [navigate, pushToast]
  );

  const requireAuthClient = useCallback((): boolean => {
    if (!rawState.isAuthenticated) {
      pushToast('برای انجام این کار ابتدا وارد حساب کاربری شوید یا ثبت‌نام کنید.', 'info');
      navigate('auth');
      return false;
    }
    return true;
  }, [rawState.isAuthenticated, navigate, pushToast]);

  // --- Auth Actions ---
  const register = useCallback(
    async (payload: {
      name: string;
      phone: string;
      handle: string;
      password: string;
      city?: string;
    }) => {
      try {
        const res = await apiRequest<{ token: string }>('/api/auth/register', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        setAuthToken(res.token);
        await refreshFromServer();
        pushToast('حساب کاربری شما با موفقیت ایجاد شد.');
        return { ok: true };
      } catch (err) {
        const msg = (err as Error).message;
        pushToast(msg, 'error');
        return { ok: false, error: msg };
      }
    },
    [pushToast, refreshFromServer]
  );

  const login = useCallback(
    async (payload: { identifier: string; password: string }) => {
      try {
        const res = await apiRequest<{
          token?: string;
          isAdmin?: boolean;
          requiresTotp?: boolean;
          requiresSms?: boolean;
          challengeToken?: string;
        }>('/api/auth/login', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        if (res.requiresTotp && res.challengeToken) {
          return { ok: true, requiresTotp: true, challengeToken: res.challengeToken };
        }
        if (res.requiresSms && res.challengeToken) {
          return { ok: true, requiresSms: true, challengeToken: res.challengeToken };
        }
        if (!res.token) throw new Error('پاسخ ورود سرور معتبر نیست.');
        setAuthToken(res.token);
        await refreshFromServer();
        pushToast(
          res.isAdmin
            ? 'با موفقیت با دسترسی مدیریت وارد میدان یار شدید.'
            : 'با موفقیت وارد حساب میدان یار شدید.'
        );
        return { ok: true, isAdmin: Boolean(res.isAdmin), requiresTotp: false };
      } catch (err) {
        const msg = (err as Error).message;
        pushToast(msg, 'error');
        return { ok: false, error: msg };
      }
    },
    [pushToast, refreshFromServer]
  );

  const loginWithTotp = useCallback(
    async (payload: { challengeToken: string; code: string }) => {
      try {
        const res = await apiRequest<{ token: string; isAdmin?: boolean }>('/api/auth/login/totp', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        setAuthToken(res.token);
        await refreshFromServer();
        pushToast('ورود با احراز هویت دوم مرحله‌ای انجام شد.');
        return { ok: true, isAdmin: Boolean(res.isAdmin) };
      } catch (err) {
        const msg = (err as Error).message;
        pushToast(msg, 'error');
        return { ok: false, error: msg };
      }
    },
    [pushToast, refreshFromServer]
  );

  const loginWithSms = useCallback(
    async (payload: { challengeToken: string; code: string }) => {
      try {
        const res = await apiRequest<{ token: string; isAdmin?: boolean }>('/api/auth/login/sms', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        setAuthToken(res.token);
        await refreshFromServer();
        pushToast('ورود با کد پیامکی انجام شد.');
        return { ok: true, isAdmin: Boolean(res.isAdmin) };
      } catch (err) {
        const msg = (err as Error).message;
        pushToast(msg, 'error');
        return { ok: false, error: msg };
      }
    },
    [pushToast, refreshFromServer]
  );

  const logout = useCallback(async () => {
    try {
      await apiRequest('/api/auth/logout', { method: 'POST' });
    } catch {
      // ignore
    }
    setAuthToken(null);
    await refreshFromServer();
    pushToast('از حساب کاربری خارج شدید.', 'info');
    navigate('timeline');
  }, [navigate, pushToast, refreshFromServer]);

  const loginAdmin = useCallback(
    async (password: string) => {
      try {
        const res = await apiRequest<{ token: string }>('/api/admin/login', {
          method: 'POST',
          body: JSON.stringify({ password }),
        });
        setAuthToken(res.token);
        await refreshFromServer();
        pushToast('ورود موفق به مرکز فرماندهی مدیریت.');
        return { ok: true };
      } catch (err) {
        const msg = (err as Error).message;
        pushToast(msg, 'error');
        return { ok: false, error: msg };
      }
    },
    [pushToast, refreshFromServer]
  );

  // --- File Upload (Images ONLY — Video forbidden) ---
  const uploadImageFile = useCallback(
    async (file: File): Promise<string | null> => {
      if (!requireAuthClient()) return null;
      if (file.type && !file.type.startsWith('image/')) {
        pushToast('ارسال فیلم مجاز نیست؛ فقط متن و تصویر قابل بارگذاری است.', 'error');
        return null;
      }
      if (/\.(mp4|mov|webm|mkv|avi|flv|wmv|m4v|3gp)$/i.test(file.name)) {
        pushToast('ارسال فیلم مجاز نیست؛ فقط متن و تصویر قابل بارگذاری است.', 'error');
        return null;
      }
      if (file.size > 5 * 1024 * 1024) {
        pushToast('حجم تصویر نباید بیش از ۵ مگابایت باشد.', 'error');
        return null;
      }
      try {
        const dataUrl = await readFileAsDataUrl(file);
        const res = await apiRequest<{ url: string }>('/api/upload', {
          method: 'POST',
          body: JSON.stringify({ dataUrl, filename: file.name }),
        });
        pushToast('تصویر با موفقیت بارگذاری شد.');
        return res.url;
      } catch (err) {
        handleAuthError(err);
        return null;
      }
    },
    [handleAuthError, pushToast, requireAuthClient]
  );

  // --- Social Post Actions ---
  const createPost = useCallback(
    async (payload: {
      content: string;
      city?: string;
      imageUrl?: string;
      imageUrls?: string[];
      imageAlt?: string;
      audience?: PostItem['audience'];
      groupId?: string;
      poll?: PostItem['poll'];
      eventInfo?: PostItem['eventInfo'];
      category?: PostItem['category'];
    }): Promise<{ ok: boolean; error?: string }> => {
      if (!requireAuthClient()) return { ok: false, error: 'نیاز به ورود' };
      try {
        await apiRequest('/api/posts', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        await refreshFromServer();
        pushToast('پست شما با موفقیت در سرور منتشر شد.');
        return { ok: true };
      } catch (err) {
        handleAuthError(err);
        return { ok: false, error: (err as Error).message };
      }
    },
    [handleAuthError, pushToast, refreshFromServer, requireAuthClient]
  );

  const editPost = useCallback(
    async (postId: string, content: string) => {
      if (!requireAuthClient()) return false;
      try {
        await apiRequest(`/api/posts/${postId}`, {
          method: 'PATCH',
          body: JSON.stringify({ content }),
        });
        await refreshFromServer();
        pushToast('پست ویرایش شد.');
        return true;
      } catch (err) {
        handleAuthError(err);
        return false;
      }
    },
    [handleAuthError, pushToast, refreshFromServer, requireAuthClient]
  );

  const deletePost = useCallback(
    async (postId: string) => {
      if (!requireAuthClient()) return;
      try {
        await apiRequest(`/api/posts/${postId}`, { method: 'DELETE' });
        await refreshFromServer();
        pushToast('پست حذف شد.', 'info');
      } catch (err) {
        handleAuthError(err);
      }
    },
    [handleAuthError, pushToast, refreshFromServer, requireAuthClient]
  );

  const toggleLike = useCallback(
    async (postId: string) => {
      if (!requireAuthClient()) return;
      try {
        await apiRequest(`/api/posts/${postId}/like`, { method: 'POST' });
        await refreshFromServer();
      } catch (err) {
        handleAuthError(err);
      }
    },
    [handleAuthError, refreshFromServer, requireAuthClient]
  );

  const toggleDislike = useCallback(
    async (postId: string) => {
      if (!requireAuthClient()) return;
      try {
        await apiRequest(`/api/posts/${postId}/dislike`, { method: 'POST' });
        await refreshFromServer();
      } catch (err) {
        handleAuthError(err);
      }
    },
    [handleAuthError, refreshFromServer, requireAuthClient]
  );

  const toggleHeart = useCallback(
    async (postId: string) => {
      if (!requireAuthClient()) return;
      try {
        await apiRequest(`/api/posts/${postId}/heart`, { method: 'POST' });
        await refreshFromServer();
      } catch (err) {
        handleAuthError(err);
      }
    },
    [handleAuthError, refreshFromServer, requireAuthClient]
  );

  const toggleBookmark = useCallback(
    async (postId: string) => {
      if (!requireAuthClient()) return;
      try {
        const updated = await apiRequest<PostItem>(`/api/posts/${postId}/bookmark`, {
          method: 'POST',
        });
        await refreshFromServer();
        pushToast(
          updated.bookmarkedByMe ? 'پست در نشان‌شده‌ها ذخیره شد.' : 'پست از نشان‌شده‌ها حذف شد.',
          'info'
        );
      } catch (err) {
        handleAuthError(err);
      }
    },
    [handleAuthError, pushToast, refreshFromServer, requireAuthClient]
  );

  const toggleRepost = useCallback(
    async (postId: string) => {
      if (!requireAuthClient()) return;
      try {
        const updated = await apiRequest<PostItem>(`/api/posts/${postId}/repost`, {
          method: 'POST',
        });
        await refreshFromServer();
        pushToast(updated.repostedByMe ? 'پست بازنشر شد.' : 'بازنشر لغو شد.');
      } catch (err) {
        handleAuthError(err);
      }
    },
    [handleAuthError, pushToast, refreshFromServer, requireAuthClient]
  );

  const voteInPoll = useCallback(
    async (postId: string, optionId: string) => {
      if (!requireAuthClient()) return;
      try {
        await apiRequest(`/api/posts/${postId}/vote`, {
          method: 'POST',
          body: JSON.stringify({ optionId }),
        });
        await refreshFromServer();
        pushToast('رای شما در نظرسنجی ثبت شد.');
      } catch (err) {
        handleAuthError(err);
      }
    },
    [handleAuthError, pushToast, refreshFromServer, requireAuthClient]
  );

  const reportPost = useCallback(
    async (postId: string, reason?: string) => {
      if (!requireAuthClient()) return;
      try {
        await apiRequest(`/api/posts/${postId}/report`, {
          method: 'POST',
          body: JSON.stringify({ reason }),
        });
        await refreshFromServer();
        pushToast('گزارش شما به‌صورت واقعی در صف بررسی ناظران ثبت شد.');
      } catch (err) {
        handleAuthError(err);
      }
    },
    [handleAuthError, pushToast, refreshFromServer, requireAuthClient]
  );

  const addComment = useCallback(
    async (postId: string, content: string, parentId?: string | null) => {
      if (!requireAuthClient()) return;
      try {
        await apiRequest(`/api/posts/${postId}/comments`, {
          method: 'POST',
          body: JSON.stringify({ content, parentId }),
        });
        await refreshFromServer();
        pushToast('دیدگاه شما ثبت شد.');
      } catch (err) {
        handleAuthError(err);
      }
    },
    [handleAuthError, pushToast, refreshFromServer, requireAuthClient]
  );

  const deleteComment = useCallback(
    async (commentId: string) => {
      if (!requireAuthClient()) return;
      try {
        await apiRequest(`/api/comments/${commentId}`, { method: 'DELETE' });
        await refreshFromServer();
        pushToast('دیدگاه حذف شد.', 'info');
      } catch (err) {
        handleAuthError(err);
      }
    },
    [handleAuthError, pushToast, refreshFromServer, requireAuthClient]
  );

  const toggleCommentLike = useCallback(
    async (commentId: string) => {
      if (!requireAuthClient()) return;
      try {
        await apiRequest(`/api/comments/${commentId}/like`, { method: 'POST' });
        await refreshFromServer();
      } catch (err) {
        handleAuthError(err);
      }
    },
    [handleAuthError, refreshFromServer, requireAuthClient]
  );

  // --- Drafts ---
  const saveDraft = useCallback(
    async (payload: {
      content: string;
      city: string;
      imageUrls: string[];
      audience: 'public' | 'followers' | 'group';
      groupId?: string;
    }) => {
      if (!requireAuthClient()) return false;
      try {
        await apiRequest('/api/drafts', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        await refreshFromServer();
        pushToast('پیش‌نویس در حساب شما ذخیره شد.', 'info');
        return true;
      } catch (err) {
        handleAuthError(err);
        return false;
      }
    },
    [handleAuthError, pushToast, refreshFromServer, requireAuthClient]
  );

  const deleteDraft = useCallback(
    async (draftId: string) => {
      if (!requireAuthClient()) return;
      try {
        await apiRequest(`/api/drafts/${draftId}`, { method: 'DELETE' });
        await refreshFromServer();
      } catch (err) {
        handleAuthError(err);
      }
    },
    [handleAuthError, refreshFromServer, requireAuthClient]
  );

  // --- Follow / Block / Mute ---
  const toggleFollowUser = useCallback(
    async (userId: string) => {
      if (!requireAuthClient()) return;
      try {
        const res = await apiRequest<{ isFollowing: boolean }>(`/api/users/${userId}/follow`, {
          method: 'POST',
        });
        await refreshFromServer();
        pushToast(res.isFollowing ? 'کاربر دنبال شد.' : 'دنبال کردن لغو شد.', 'info');
      } catch (err) {
        handleAuthError(err);
      }
    },
    [handleAuthError, pushToast, refreshFromServer, requireAuthClient]
  );

  const toggleBlockUser = useCallback(
    async (userId: string) => {
      if (!requireAuthClient()) return;
      try {
        const res = await apiRequest<{ blocked: boolean }>(`/api/users/${userId}/block`, {
          method: 'POST',
        });
        await refreshFromServer();
        pushToast(res.blocked ? 'کاربر مسدود شد و پست‌هایش پنهان می‌شود.' : 'مسدودیت کاربر برداشته شد.', 'info');
      } catch (err) {
        handleAuthError(err);
      }
    },
    [handleAuthError, pushToast, refreshFromServer, requireAuthClient]
  );

  const toggleMuteUser = useCallback(
    async (userId: string) => {
      if (!requireAuthClient()) return;
      try {
        const res = await apiRequest<{ muted: boolean }>(`/api/users/${userId}/mute`, {
          method: 'POST',
        });
        await refreshFromServer();
        pushToast(res.muted ? 'کاربر بی‌صدا شد.' : 'صدای کاربر فعال شد.', 'info');
      } catch (err) {
        handleAuthError(err);
      }
    },
    [handleAuthError, pushToast, refreshFromServer, requireAuthClient]
  );

  // --- Conversations & Messages ---
  const sendMessage = useCallback(
    async (conversationId: string, text: string, imageUrl?: string) => {
      if (!requireAuthClient()) return { ok: false as const };
      try {
        await apiRequest(`/api/conversations/${conversationId}/messages`, {
          method: 'POST',
          body: JSON.stringify({ text, imageUrl }),
        });
        await refreshFromServer();
        return { ok: true as const };
      } catch (err) {
        handleAuthError(err);
        return { ok: false as const, error: (err as Error).message };
      }
    },
    [handleAuthError, refreshFromServer, requireAuthClient]
  );

  const markConversationRead = useCallback(
    async (conversationId: string) => {
      if (!rawState.isAuthenticated) return;
      try {
        await apiRequest(`/api/conversations/${conversationId}/read`, { method: 'POST' });
        await refreshFromServer();
      } catch {
        // ignore
      }
    },
    [rawState.isAuthenticated, refreshFromServer]
  );

  const startConversation = useCallback(
    async (user: { name: string; handle: string }) => {
      if (!requireAuthClient()) return;
      try {
        const conv = await apiRequest<Conversation>('/api/conversations', {
          method: 'POST',
          body: JSON.stringify({ name: user.name, handle: user.handle }),
        });
        await refreshFromServer();
        navigate('messages', { conversationId: conv.id });
      } catch (err) {
        handleAuthError(err);
      }
    },
    [handleAuthError, navigate, refreshFromServer, requireAuthClient]
  );

  // --- Notifications / Friends / Groups / Reminders ---
  const markAllNotificationsRead = useCallback(async () => {
    if (!requireAuthClient()) return;
    await apiRequest('/api/notifications/read-all', { method: 'POST' });
    await refreshFromServer();
    pushToast('همه اعلان‌ها به‌عنوان خوانده‌شده علامت خورد.');
  }, [pushToast, refreshFromServer, requireAuthClient]);

  const markNotificationRead = useCallback(
    async (id: string) => {
      if (!rawState.isAuthenticated) return;
      await apiRequest(`/api/notifications/${id}/read`, { method: 'POST' });
      await refreshFromServer();
    },
    [rawState.isAuthenticated, refreshFromServer]
  );

  const actOnNotification = useCallback(
    async (id: string, action: 'followed' | 'accepted' | 'rejected') => {
      if (!requireAuthClient()) return;
      await apiRequest(`/api/notifications/${id}/action`, {
        method: 'POST',
        body: JSON.stringify({ action }),
      });
      await refreshFromServer();
      pushToast(
        action === 'followed'
          ? 'کاربر دنبال شد.'
          : action === 'accepted'
          ? 'دعوت‌نامه پذیرفته شد.'
          : 'دعوت‌نامه رد شد.'
      );
    },
    [pushToast, refreshFromServer, requireAuthClient]
  );

  const respondFriendRequest = useCallback(
    async (id: string, accept: boolean) => {
      if (!requireAuthClient()) return;
      await apiRequest(`/api/friends/${id}/respond`, {
        method: 'POST',
        body: JSON.stringify({ accept }),
      });
      await refreshFromServer();
      pushToast(accept ? 'درخواست دوستی پذیرفته شد.' : 'درخواست دوستی رد شد.', 'info');
    },
    [pushToast, refreshFromServer, requireAuthClient]
  );

  const toggleGroupMembership = useCallback(
    async (groupId: string) => {
      if (!requireAuthClient()) return;
      try {
        const grp = await apiRequest<CommunityGroup>(`/api/groups/${groupId}/membership`, {
          method: 'POST',
        });
        await refreshFromServer();
        pushToast(grp.isMember ? `به گروه «${grp.name}» پیوستید.` : `از گروه «${grp.name}» خارج شدید.`);
      } catch (err) {
        handleAuthError(err);
      }
    },
    [handleAuthError, pushToast, refreshFromServer, requireAuthClient]
  );

  const openGroupChat = useCallback(
    async (groupId: string): Promise<Conversation | null> => {
      if (!requireAuthClient()) return null;
      try {
        const conv = await apiRequest<Conversation>(`/api/groups/${groupId}/open-chat`, {
          method: 'POST',
        });
        await refreshFromServer();
        setSelectedConversationId(conv.id);
        return conv;
      } catch (err) {
        handleAuthError(err);
        return null;
      }
    },
    [handleAuthError, refreshFromServer, requireAuthClient]
  );

  const createGroup = useCallback(
    async (payload: { name: string; description: string; city: string }) => {
      if (!requireAuthClient()) return;
      try {
        await apiRequest('/api/groups', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        await refreshFromServer();
        pushToast('گروه جدید ایجاد و برای تایید مدیر ارسال شد.');
      } catch (err) {
        handleAuthError(err);
      }
    },
    [handleAuthError, pushToast, refreshFromServer, requireAuthClient]
  );

  // --- Profile & Settings ---
  const updateProfile = useCallback(
    async (patch: Partial<Pick<UserAccount, 'name' | 'handle' | 'bio' | 'city' | 'website' | 'avatarUrl'>>) => {
      if (!requireAuthClient()) return;
      try {
        await apiRequest('/api/profile', {
          method: 'PATCH',
          body: JSON.stringify(patch),
        });
        await refreshFromServer();
        pushToast('تغییرات پروفایل روی سرور ذخیره شد.');
      } catch (err) {
        handleAuthError(err);
      }
    },
    [handleAuthError, pushToast, refreshFromServer, requireAuthClient]
  );

  const togglePrivacySetting = useCallback(
    async (key: keyof UserPrivacySettings, value?: boolean) => {
      if (!requireAuthClient()) return;
      try {
        await apiRequest('/api/settings/privacy', {
          method: 'PATCH',
          body: JSON.stringify({ key, ...(typeof value === 'boolean' ? { value } : {}) }),
        });
        await refreshFromServer();
      } catch (err) {
        handleAuthError(err);
      }
    },
    [handleAuthError, refreshFromServer, requireAuthClient]
  );

  const logoutOtherSessions = useCallback(async () => {
    if (!requireAuthClient()) return;
    await apiRequest('/api/settings/logout-others', { method: 'POST' });
    await refreshFromServer();
    pushToast('نشست‌های دیگر با موفقیت خارج شدند.');
  }, [pushToast, refreshFromServer, requireAuthClient]);

  // --- Contest Actions (Server-Authoritative!) ---
  const submitContestAnswer = useCallback(
    async (
      contestId: string,
      payload: { selectedOptionId?: string; descriptiveAnswer?: string }
    ): Promise<{ ok: boolean; trackingCode?: string; error?: string }> => {
      if (!requireAuthClient()) return { ok: false, error: 'برای شرکت در مسابقه وارد حساب شوید.' };
      try {
        const res = await apiRequest<{ trackingCode: string; contest: ContestItem }>(
          `/api/contests/${contestId}/submit`,
          {
            method: 'POST',
            body: JSON.stringify(payload),
          }
        );
        await refreshFromServer();
        pushToast(`پاسخ شما ثبت شد! کد پیگیری: ${res.trackingCode}`);
        return { ok: true, trackingCode: res.trackingCode };
      } catch (err) {
        const msg = (err as Error).message;
        pushToast(msg, 'error');
        return { ok: false, error: msg };
      }
    },
    [pushToast, refreshFromServer, requireAuthClient]
  );

  // --- Admin RBAC Actions ---
  const setUserRole = useCallback(
    async (userId: string, role: UserRole) => {
      try {
        await apiRequest(`/api/admin/users/${userId}/role`, {
          method: 'POST',
          body: JSON.stringify({ role }),
        });
        await refreshFromServer();
        pushToast('نقش کاربر به‌روزرسانی شد.');
      } catch (err) {
        handleAuthError(err);
      }
    },
    [handleAuthError, pushToast, refreshFromServer]
  );

  const toggleUserSuspend = useCallback(
    async (userId: string) => {
      try {
        await apiRequest(`/api/admin/users/${userId}/suspend`, { method: 'POST' });
        await refreshFromServer();
        pushToast('وضعیت حساب کاربری تغییر کرد.', 'info');
      } catch (err) {
        handleAuthError(err);
      }
    },
    [handleAuthError, pushToast, refreshFromServer]
  );

  const toggleUserVerify = useCallback(
    async (userId: string) => {
      try {
        await apiRequest(`/api/admin/users/${userId}/verify`, { method: 'POST' });
        await refreshFromServer();
        pushToast('وضعیت تیک آبی کاربر به‌روزرسانی شد.');
      } catch (err) {
        handleAuthError(err);
      }
    },
    [handleAuthError, pushToast, refreshFromServer]
  );

  const reviewVerificationRequest = useCallback(
    async (id: string, approved: boolean) => {
      try {
        await apiRequest(`/api/admin/verifications/${id}`, {
          method: 'POST',
          body: JSON.stringify({ approved }),
        });
        await refreshFromServer();
        pushToast(approved ? 'درخواست تیک آبی تایید شد.' : 'درخواست رد شد.');
      } catch (err) {
        handleAuthError(err);
      }
    },
    [handleAuthError, pushToast, refreshFromServer]
  );

  const togglePostPinExplore = useCallback(
    async (postId: string) => {
      try {
        await apiRequest(`/api/admin/posts/${postId}/pin`, { method: 'POST' });
        await refreshFromServer();
        pushToast('وضعیت سنجاق پست در کاوش تغییر کرد.');
      } catch (err) {
        handleAuthError(err);
      }
    },
    [handleAuthError, pushToast, refreshFromServer]
  );

  const reviewGroupStatus = useCallback(
    async (groupId: string, status: 'approved' | 'rejected') => {
      try {
        await apiRequest(`/api/admin/groups/${groupId}/status`, {
          method: 'POST',
          body: JSON.stringify({ status }),
        });
        await refreshFromServer();
        pushToast(status === 'approved' ? 'گروه تایید شد.' : 'گروه رد شد.');
      } catch (err) {
        handleAuthError(err);
      }
    },
    [handleAuthError, pushToast, refreshFromServer]
  );

  const updateGroup = useCallback(
    async (groupId: string, payload: { name: string; description: string; city: string }) => {
      try {
        await apiRequest(`/api/admin/groups/${groupId}`, {
          method: 'PATCH',
          body: JSON.stringify(payload),
        });
        await refreshFromServer();
        pushToast('تنظیمات گروه ذخیره شد.');
      } catch (err) {
        handleAuthError(err);
      }
    },
    [handleAuthError, pushToast, refreshFromServer]
  );

  const resolveGroupReport = useCallback(
    async (reportId: string, status: 'muted' | 'dismissed') => {
      try {
        await apiRequest(`/api/admin/group-reports/${reportId}`, {
          method: 'POST',
          body: JSON.stringify({ status }),
        });
        await refreshFromServer();
        pushToast(status === 'muted' ? 'پیام‌دهنده بی‌صدا شد.' : 'گزارش بسته شد.');
      } catch (err) {
        handleAuthError(err);
      }
    },
    [handleAuthError, pushToast, refreshFromServer]
  );

  const addGatheringEvent = useCallback(
    async (payload: {
      title: string;
      city: string;
      location: string;
      timeLabel: string;
      coordinator: string;
      note: string;
    }) => {
      try {
        await apiRequest('/api/admin/events', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        await refreshFromServer();
        pushToast('رویداد تجمع شبانه ثبت شد.');
      } catch (err) {
        handleAuthError(err);
      }
    },
    [handleAuthError, pushToast, refreshFromServer]
  );

  const toggleContestFlag = useCallback(
    async (
      contestId: string,
      key: 'hideAnswerWhileActive' | 'autoPublishWinners' | 'oneEntryPerUser'
    ) => {
      try {
        await apiRequest(`/api/admin/contests/${contestId}/toggle`, {
          method: 'POST',
          body: JSON.stringify({ key }),
        });
        await refreshFromServer();
      } catch (err) {
        handleAuthError(err);
      }
    },
    [handleAuthError, refreshFromServer]
  );

  const runLotteryDraw = useCallback(
    async (contestId: string) => {
      try {
        const res = await apiRequest<{ winners: ContestItem['winners']; drawSeed: string }>(
          `/api/admin/contests/${contestId}/draw`,
          { method: 'POST' }
        );
        await refreshFromServer();
        pushToast(`قرعه‌کشی انجام شد! کد تایید: ${res.drawSeed}`);
      } catch (err) {
        handleAuthError(err);
      }
    },
    [handleAuthError, pushToast, refreshFromServer]
  );

  const gradeDescriptiveEntry = useCallback(
    async (contestId: string, entryId: string, isCorrect: boolean) => {
      try {
        await apiRequest(`/api/admin/contests/${contestId}/grade`, {
          method: 'POST',
          body: JSON.stringify({ entryId, isCorrect }),
        });
        await refreshFromServer();
        pushToast(isCorrect ? 'پاسخ تایید شد.' : 'پاسخ رد شد.', 'info');
      } catch (err) {
        handleAuthError(err);
      }
    },
    [handleAuthError, pushToast, refreshFromServer]
  );

  const createContest = useCallback(
    async (payload: {
      title: string;
      questionText: string;
      questionType: 'mcq' | 'descriptive';
      prizeCount: number;
      prizeAmountLabel: string;
      options: string[];
      correctIndex: number;
      imageUrl: string;
      startsAt?: string;
      endsAt?: string;
    }) => {
      try {
        await apiRequest('/api/admin/contests', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        await refreshFromServer();
        pushToast('مسابقه جدید با کلید پاسخ محرمانه در سرور ایجاد شد.');
      } catch (err) {
        handleAuthError(err);
      }
    },
    [handleAuthError, pushToast, refreshFromServer]
  );

  const updateContest = useCallback(
    async (
      contestId: string,
      payload: {
        title: string;
        questionText: string;
        questionType: 'mcq' | 'descriptive';
        prizeCount: number;
        prizeAmountLabel: string;
        options: string[];
        correctIndex: number;
        imageUrl: string;
        startsAt?: string;
        endsAt?: string;
      }
    ) => {
      try {
        await apiRequest(`/api/admin/contests/${contestId}`, {
          method: 'PATCH',
          body: JSON.stringify(payload),
        });
        await refreshFromServer();
        pushToast('مسابقه به‌روزرسانی شد.');
      } catch (err) {
        handleAuthError(err);
      }
    },
    [handleAuthError, pushToast, refreshFromServer]
  );

  const toggleSystemSetting = useCallback(
    async (key: 'openRegistration' | 'autoSpamFilter' | 'maintenanceMode') => {
      try {
        await apiRequest('/api/admin/system/toggle', {
          method: 'POST',
          body: JSON.stringify({ key }),
        });
        await refreshFromServer();
      } catch (err) {
        handleAuthError(err);
      }
    },
    [handleAuthError, refreshFromServer]
  );

  const runInstantBackup = useCallback(async () => {
    try {
      const snapshot = await apiRequest<Record<string, unknown>>('/api/admin/system/backup');
      const blob = new Blob([JSON.stringify(snapshot, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `meydanyar-backup-${Date.now()}.json`;
      a.click();
      URL.revokeObjectURL(url);
      await refreshFromServer();
      pushToast('نسخه پشتیبان سرور تهیه و دانلود شد.');
    } catch (err) {
      handleAuthError(err);
    }
  }, [handleAuthError, pushToast, refreshFromServer]);

  const clearSystemCache = useCallback(async () => {
    try {
      await apiRequest('/api/admin/system/clear-cache', { method: 'POST' });
      await refreshFromServer();
      pushToast('حافظه کش سرور پاک‌سازی شد.');
    } catch (err) {
      handleAuthError(err);
    }
  }, [handleAuthError, pushToast, refreshFromServer]);

  const submitCaseVerdict = useCallback(
    async (
      caseId: string,
      verdict: NonNullable<ModerationCase['verdict']>,
      auditNote: string
    ) => {
      try {
        await apiRequest(`/api/admin/cases/${caseId}/verdict`, {
          method: 'POST',
          body: JSON.stringify({ verdict, auditNote }),
        });
        await refreshFromServer();
        pushToast('حکم ناظر به‌صورت واقعی اجرا و پرونده مختومه شد.');
      } catch (err) {
        handleAuthError(err);
      }
    },
    [handleAuthError, pushToast, refreshFromServer]
  );

  const reopenCase = useCallback(
    async (caseId: string) => {
      try {
        await apiRequest(`/api/admin/cases/${caseId}/reopen`, { method: 'POST' });
        await refreshFromServer();
        pushToast('پرونده برای بازبینی مجدد بازگشایی شد.', 'info');
      } catch (err) {
        handleAuthError(err);
      }
    },
    [handleAuthError, pushToast, refreshFromServer]
  );

  const resetAllDemoData = useCallback(async () => {
    if (!window.confirm('همه داده‌های سرور به حالت اولیه بازنشانی شود. ادامه می‌دهید؟')) return;
    try {
      await apiRequest('/api/admin/system/reset', { method: 'POST' });
      await refreshFromServer();
      pushToast('داده‌های سرور به حالت اولیه بازنشانی شد.', 'info');
    } catch (err) {
      handleAuthError(err);
    }
  }, [handleAuthError, pushToast, refreshFromServer]);

  return {
    state,
    loading,
    route,
    selectedPostId,
    selectedGroupId,
    selectedCaseId,
    selectedProfileHandle,
    selectedConversationId,
    lightboxImage,
    globalSearch,
    adminSearch,
    toasts,
    theme,
    toggleTheme,
    setSelectedConversationId,
    setLightboxImage,
    setGlobalSearch,
    setAdminSearch,
    navigate,
    pushToast,
    dismissToast,
    refreshFromServer,
    register,
    login,
    loginWithTotp,
    loginWithSms,
    logout,
    loginAdmin,
    uploadImageFile,
    createPost,
    editPost,
    deletePost,
    toggleLike,
    toggleDislike,
    toggleHeart,
    toggleBookmark,
    toggleRepost,
    voteInPoll,
    reportPost,
    addComment,
    deleteComment,
    toggleCommentLike,
    saveDraft,
    deleteDraft,
    toggleFollowUser,
    toggleBlockUser,
    toggleMuteUser,
    sendMessage,
    markConversationRead,
    startConversation,
    markAllNotificationsRead,
    markNotificationRead,
    actOnNotification,
    respondFriendRequest,
    toggleGroupMembership,
    openGroupChat,
    createGroup,
    updateProfile,
    togglePrivacySetting,
    logoutOtherSessions,
    submitContestAnswer,
    setUserRole,
    toggleUserSuspend,
    reviewVerificationRequest,
    togglePostPinExplore,
    reviewGroupStatus,
    updateGroup,
    resolveGroupReport,
    addGatheringEvent,
    toggleContestFlag,
    runLotteryDraw,
    gradeDescriptiveEntry,
    createContest,
    updateContest,
    toggleSystemSetting,
    runInstantBackup,
    clearSystemCache,
    submitCaseVerdict,
    reopenCase,
    resetAllDemoData,
    toggleUserVerify,
  };
}

export type HamnavaStore = ReturnType<typeof useHamnavaStore>;
