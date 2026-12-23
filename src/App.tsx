/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { Suspense, lazy } from 'react';
import { AdminAuthGate } from './components/admin/AdminAuthGate';
import { ContestsView } from './components/contests/ContestsView';
import { SocialLayout } from './components/layout/SocialLayout';
import { AuthView } from './components/social/AuthView';
import { BookmarksView } from './components/social/BookmarksView';
import { CreatePostView } from './components/social/CreatePostView';
import { FriendsGroupsView } from './components/social/FriendsGroupsView';
import { GroupDetailView } from './components/social/GroupDetailView';
import { MessagesView } from './components/social/MessagesView';
import { NotificationsView } from './components/social/NotificationsView';
import { PostDetailView } from './components/social/PostDetailView';
import { ProfileView } from './components/social/ProfileView';
import { SettingsView } from './components/social/SettingsView';
import { TimelineView } from './components/social/TimelineView';
import { LightboxModal, ToastContainer } from './components/ui/CalmKit';
import { OfflineIndicator } from './components/ui/PWAWidgets';
import { useHamnavaStore } from './store/useHamnavaStore';

const AdminDashboardView = lazy(() =>
  import('./components/admin/AdminDashboardView').then((m) => ({ default: m.AdminDashboardView }))
);
const AdminUsersView = lazy(() =>
  import('./components/admin/AdminUsersView').then((m) => ({ default: m.AdminUsersView }))
);
const AdminPostsView = lazy(() =>
  import('./components/admin/AdminPostsView').then((m) => ({ default: m.AdminPostsView }))
);
const AdminGroupsView = lazy(() =>
  import('./components/admin/AdminGroupsView').then((m) => ({ default: m.AdminGroupsView }))
);
const AdminContestsView = lazy(() =>
  import('./components/admin/AdminContestsView').then((m) => ({ default: m.AdminContestsView }))
);
const AdminSettingsView = lazy(() =>
  import('./components/admin/AdminSettingsView').then((m) => ({ default: m.AdminSettingsView }))
);
const AdminCaseReviewView = lazy(() =>
  import('./components/admin/AdminCaseReviewView').then((m) => ({ default: m.AdminCaseReviewView }))
);

const AdminLoadingFallback: React.FC = () => (
  <div className="min-h-screen bg-[#F4F7F5] flex items-center justify-center p-6">
    <div className="calm-card px-6 py-4 text-[13.5px] font-semibold text-[#43504A]">
      در حال بارگذاری پنل مدیریت...
    </div>
  </div>
);

export default function App() {
  const store = useHamnavaStore();
  const { state, route, lightboxImage, setLightboxImage, toasts, dismissToast } = store;

  const isAdminRoute =
    route === 'admin-dashboard' ||
    route === 'admin-users' ||
    route === 'admin-posts' ||
    route === 'admin-groups' ||
    route === 'admin-contests' ||
    route === 'admin-settings' ||
    route === 'admin-case-review';

  const renderAdminScreen = () => {
    const isMhabib = state.currentUser?.handle?.toLowerCase().replace(/^@/, '') === 'mhabib70';
    const isUserAdmin =
      state.isAdmin ||
      isMhabib ||
      state.currentUser?.phone === '09105912852' ||
      state.currentUser?.role === 'super_admin';
    if (!state.isAuthenticated || !isUserAdmin) {
      return <AdminAuthGate store={store} />;
    }

    return (
      <Suspense fallback={<AdminLoadingFallback />}>
        {route === 'admin-dashboard' && <AdminDashboardView store={store} />}
        {route === 'admin-users' && <AdminUsersView store={store} />}
        {route === 'admin-posts' && <AdminPostsView store={store} />}
        {route === 'admin-groups' && <AdminGroupsView store={store} />}
        {route === 'admin-contests' && <AdminContestsView store={store} />}
        {route === 'admin-settings' && <AdminSettingsView store={store} />}
        {route === 'admin-case-review' && <AdminCaseReviewView store={store} />}
      </Suspense>
    );
  };

  const renderScreen = () => {
    if (route === 'auth') {
      return <AuthView store={store} />;
    }
    if (isAdminRoute) {
      return renderAdminScreen();
    }

    return (
      <SocialLayout store={store}>
        {route === 'timeline' && <TimelineView store={store} />}
        {route === 'bookmarks' && <BookmarksView store={store} />}
        {route === 'messages' && <MessagesView store={store} />}
        {route === 'notifications' && <NotificationsView store={store} />}
        {route === 'friends' && <FriendsGroupsView store={store} />}
        {route === 'group-detail' && <GroupDetailView store={store} />}
        {route === 'profile' && <ProfileView store={store} />}
        {route === 'post-detail' && <PostDetailView store={store} />}
        {route === 'settings' && <SettingsView store={store} />}
        {route === 'create-post' && <CreatePostView store={store} />}
        {route === 'contests' && <ContestsView store={store} />}
      </SocialLayout>
    );
  };

  return (
    <>
      <OfflineIndicator />
      {renderScreen()}
      <LightboxModal image={lightboxImage} onClose={() => setLightboxImage(null)} />
      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
    </>
  );
}
