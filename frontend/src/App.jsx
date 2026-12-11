import React, { useEffect } from 'react';
import { Routes, Route, Navigate, Link, useNavigate, useLocation } from 'react-router-dom';
import { useDispatch, useSelector, useStore } from 'react-redux';
import { usersApi } from './api/resources';
import { clearAuthError, fetchMe, forceLogout } from './features/auth/authSlice';
import ProtectedRoute from './components/ProtectedRoute';
import AppShell from './components/AppShell';
import ToastStack from './components/ToastStack';
import CreateModal from './components/CreatePostModal';
import { ConfirmHost } from './components/ui';
import { syncPushSubscription } from './utils/push';
import { userId } from './utils/format';

import LoginPage from './pages/LoginPage';
import RegisterPage from './pages/RegisterPage';
import ForgotPasswordPage from './pages/ForgotPasswordPage';
import ResetPasswordPage from './pages/ResetPasswordPage';
import VerifyEmailPage from './pages/VerifyEmailPage';
import FeedPage from './pages/FeedPage';
import ReelsPage from './pages/ReelsPage';
import ProfilePage from './pages/ProfilePage';
import SettingsPage from './pages/SettingsPage';
import ExplorePage from './pages/ExplorePage';
import TagPage from './pages/TagPage';
import SavedPage from './pages/SavedPage';
import NearbyPage from './pages/NearbyPage';
import PostDetailPage from './pages/PostDetailPage';
import MessagesPage from './pages/MessagesPage';
import NotificationsPage from './pages/NotificationsPage';

export default function App() {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const location = useLocation();
  const store = useStore();
  const signedInId = useSelector((state) => userId(state.auth.user));

  useEffect(() => {
    dispatch(clearAuthError());
    window.scrollTo(0, 0);
  }, [location.pathname, dispatch]);

  useEffect(() => {
    dispatch(fetchMe());
  }, [dispatch]);

  useEffect(() => {
    if (!signedInId) return undefined;
    syncPushSubscription();
    const updatePresence = () => document.visibilityState === 'visible' && usersApi.updatePresence().catch(() => {});
    updatePresence();
    const interval = window.setInterval(updatePresence, 60 * 1000);
    document.addEventListener('visibilitychange', updatePresence);
    return () => {
      window.clearInterval(interval);
      document.removeEventListener('visibilitychange', updatePresence);
    };
  }, [signedInId]);

  useEffect(() => {
    const onLogout = () => {
      // Visitors who were never signed in stay on the page they opened.
      if (!store.getState().auth.user) return;
      dispatch(forceLogout());
      navigate('/login');
    };
    // A tapped notification asks the open app to show its page.
    const onWorkerMessage = (event) => {
      if (event.data?.type === 'nearbi:navigate') navigate(event.data.url);
    };
    window.addEventListener('auth:logout', onLogout);
    navigator.serviceWorker?.addEventListener('message', onWorkerMessage);
    return () => {
      window.removeEventListener('auth:logout', onLogout);
      navigator.serviceWorker?.removeEventListener('message', onWorkerMessage);
    };
  }, [dispatch, navigate, store]);

  return (
    <>
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/login" element={<LoginPage />} />
        <Route path="/register" element={<RegisterPage />} />
        <Route path="/forgot-password" element={<ForgotPasswordPage />} />
        <Route path="/reset-password" element={<ResetPasswordPage />} />
        <Route path="/verify-email" element={<VerifyEmailPage />} />

        <Route element={<ProtectedRoute><AppShell /></ProtectedRoute>}>
          <Route path="/feed" element={<FeedPage />} />
          <Route path="/reels" element={<ReelsPage />} />
          <Route path="/explore" element={<ExplorePage />} />
          <Route path="/search" element={<Navigate to="/explore" replace />} />
          <Route path="/tags/:tag" element={<TagPage />} />
          <Route path="/nearby" element={<NearbyPage />} />
          <Route path="/saved" element={<SavedPage />} />
          <Route path="/settings" element={<SettingsPage />} />
          <Route path="/profile/:username" element={<ProfilePage />} />
          <Route path="/post/:postId" element={<PostDetailPage />} />
          <Route path="/messages" element={<MessagesPage />} />
          <Route path="/notifications" element={<NotificationsPage />} />
        </Route>

        <Route path="*" element={<NotFound />} />
      </Routes>
      <ToastStack />
      <CreateModal />
      <ConfirmHost />
    </>
  );
}

function Home() {
  const { user, checkingSession } = useSelector((state) => state.auth);
  if (checkingSession) return <ProtectedRoute><span /></ProtectedRoute>;
  return <Navigate to={user ? '/feed' : '/login'} replace />;
}

function NotFound() {
  return (
    <div className="flex min-h-[100dvh] flex-col items-center justify-center px-6 text-center">
      <p className="font-display text-5xl font-extrabold">404</p>
      <p className="mt-2 text-sm text-slate-faint">This page doesn’t exist.</p>
      <Link to="/" className="btn-primary mt-6">Go home</Link>
    </div>
  );
}
