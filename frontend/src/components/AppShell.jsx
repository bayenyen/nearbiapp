import React, { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useDispatch, useSelector } from 'react-redux';
import {
  Bell, Bookmark, Clapperboard, Heart, Home, LogOut, Menu, MessageCircle, Moon, MapPin,
  Search, Settings, SquarePlus, Sun,
} from 'lucide-react';
import Avatar from './Avatar';
import Logo from './Logo';
import PermissionPrompts from './PermissionPrompts';
import { logoutUser } from '../features/auth/authSlice';
import { openCreate } from '../features/ui/uiSlice';
import { messagesApi, notificationsApi, usersApi } from '../api/resources';
import { confirmAction } from '../utils/confirm';
import { setThemeChoice, useTheme } from '../utils/theme';
import { geolocationPermission, getPosition } from '../utils/location';

function useBadges(path) {
  const [badges, setBadges] = useState({ messages: 0, notifications: 0 });

  useEffect(() => {
    let active = true;
    const load = async () => {
      if (document.visibilityState !== 'visible') return;
      try {
        const [m, n] = await Promise.all([messagesApi.getConversations(), notificationsApi.getNotifications()]);
        if (!active) return;
        const messages = (m.data.conversations || []).reduce((sum, c) => sum + (c.status === 'inbox' ? c.unread : 0), 0);
        const notifications = (n.data.notifications || []).filter((item) => !item.read).length;
        setBadges({ messages, notifications });
        if (messages + notifications) navigator.setAppBadge?.(messages + notifications)?.catch(() => {});
        else navigator.clearAppBadge?.()?.catch(() => {});
      } catch {
        // Keep the last counts while offline.
      }
    };
    load();
    const interval = window.setInterval(load, 20000);
    return () => {
      active = false;
      window.clearInterval(interval);
    };
  }, [path]);

  return badges;
}

// While the app is open, keeps a sharing user's position fresh so "nearby" stays accurate.
function useLocationHeartbeat(path) {
  const onNearby = path === '/nearby';
  useEffect(() => {
    if (onNearby) return undefined;
    const beat = async () => {
      if (document.visibilityState !== 'visible' || (await geolocationPermission()) !== 'granted') return;
      try {
        const { data } = await usersApi.getPrivacy();
        const settings = data.privacySettings;
        if (settings.locationSharing === 'hidden' || settings.locationVisibility === 'nobody') return;
        await usersApi.updateLocation(await getPosition());
      } catch {
        // Try again on the next beat.
      }
    };
    beat();
    const interval = window.setInterval(beat, 3 * 60 * 1000);
    return () => window.clearInterval(interval);
  }, [onNearby]);
}

function Dot({ count, className = '' }) {
  if (!count) return null;
  return (
    <span className={`absolute flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-coral px-1 text-[10px] font-bold text-white ring-2 ring-ink ${className}`}>
      {count > 9 ? '9+' : count}
    </span>
  );
}

const sideLink = 'group flex w-full items-center gap-4 rounded-xl px-3 py-3 text-[15px] transition hover:bg-ink-soft';

export default function AppShell() {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const user = useSelector((s) => s.auth.user);
  const badges = useBadges(pathname);
  const { dark } = useTheme();
  const [moreOpen, setMoreOpen] = useState(false);
  useLocationHeartbeat(pathname);

  useEffect(() => setMoreOpen(false), [pathname]);

  const logout = async () => {
    setMoreOpen(false);
    if (!(await confirmAction({ title: 'Log out of nearbi?', confirmLabel: 'Log out', danger: true }))) return;
    await dispatch(logoutUser());
    navigate('/login');
  };

  const profilePath = `/profile/${user?.username}`;
  const links = [
    { to: '/feed', icon: Home, label: 'Home' },
    { to: '/explore', icon: Search, label: 'Search' },
    { to: '/reels', icon: Clapperboard, label: 'Reels' },
    { to: '/nearby', icon: MapPin, label: 'Nearby' },
    { to: '/messages', icon: MessageCircle, label: 'Messages', count: badges.messages },
    { to: '/notifications', icon: Heart, label: 'Notifications', count: badges.notifications },
  ];

  return (
    <div className="min-h-[100dvh]">
      {/* Desktop and tablet sidebar */}
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-[76px] flex-col border-r border-ink-line bg-ink px-3 py-5 md:flex xl:w-64">
        <Link to="/feed" className="mb-6 flex h-14 items-center justify-center xl:justify-start">
          <Logo size={170} className="hidden xl:block" />
          <img src="/weblogo.png" alt="nearbi" className="h-9 w-9 object-contain xl:hidden" />
        </Link>
        <nav className="flex flex-1 flex-col gap-1">
          {links.map(({ to, icon: Icon, label, count }) => (
            <NavLink key={to} to={to} title={label} className={({ isActive }) => `${sideLink} ${isActive ? 'font-bold' : ''}`}>
              {({ isActive }) => (
                <>
                  <span className="relative">
                    <Icon size={24} strokeWidth={isActive ? 2.6 : 1.8} />
                    <Dot count={count} className="-right-2 -top-2" />
                  </span>
                  <span className="hidden xl:inline">{label}</span>
                </>
              )}
            </NavLink>
          ))}
          <button type="button" title="Create" onClick={() => dispatch(openCreate('menu'))} className={sideLink}>
            <SquarePlus size={24} strokeWidth={1.8} />
            <span className="hidden xl:inline">Create</span>
          </button>
          <NavLink to={profilePath} title="Profile" className={({ isActive }) => `${sideLink} ${isActive ? 'font-bold' : ''}`}>
            <Avatar src={user?.profilePicture?.url} alt={user?.username} size="xs" />
            <span className="hidden xl:inline">Profile</span>
          </NavLink>
        </nav>

        <div className="relative">
          {moreOpen && (
            <div className="absolute bottom-full left-0 mb-2 w-60 animate-sheet overflow-hidden rounded-2xl border border-ink-line bg-ink p-1.5 shadow-2xl">
              <Link to="/settings" className={sideLink}><Settings size={20} />Settings</Link>
              <Link to="/saved" className={sideLink}><Bookmark size={20} />Saved</Link>
              <button type="button" onClick={() => setThemeChoice(dark ? 'light' : 'dark')} className={sideLink}>
                {dark ? <Sun size={20} /> : <Moon size={20} />}{dark ? 'Light mode' : 'Dark mode'}
              </button>
              <button type="button" onClick={logout} className={`${sideLink} border-t border-ink-line text-coral`}><LogOut size={20} />Log out</button>
            </div>
          )}
          <button type="button" onClick={() => setMoreOpen((v) => !v)} className={sideLink} aria-expanded={moreOpen} aria-label="More">
            <Menu size={24} />
            <span className="hidden xl:inline">More</span>
          </button>
        </div>
      </aside>

      <div className="pb-[var(--mobile-nav-height)] md:pb-0 md:pl-[76px] xl:pl-64">
        {pathname === '/feed' && (
          <header className="safe-top sticky top-0 z-30 border-b border-ink-line bg-ink/95 backdrop-blur md:hidden">
            <div className="flex h-14 items-center gap-1 pl-3 pr-2">
              <Logo size={116} />
              <span className="flex-1" />
              <Link to="/reels" className="icon-btn" aria-label="Reels"><Clapperboard size={23} /></Link>
              <Link to="/notifications" className="icon-btn relative" aria-label="Notifications">
                <Bell size={23} />
                <Dot count={badges.notifications} className="right-0.5 top-0.5" />
              </Link>
              <Link to="/messages" className="icon-btn relative" aria-label="Messages">
                <MessageCircle size={23} />
                <Dot count={badges.messages} className="right-0.5 top-0.5" />
              </Link>
            </div>
          </header>
        )}
        <Outlet />
      </div>

      <nav className="safe-bottom fixed inset-x-0 bottom-0 z-40 flex h-[var(--mobile-nav-height)] items-center justify-around border-t border-ink-line bg-ink md:hidden">
        <MobileLink to="/feed" label="Home" icon={Home} />
        <MobileLink to="/explore" label="Search" icon={Search} />
        <button type="button" onClick={() => dispatch(openCreate('menu'))} className="flex h-9 w-12 items-center justify-center rounded-xl bg-brand text-white shadow-md" aria-label="Create">
          <SquarePlus size={22} />
        </button>
        <MobileLink to="/nearby" label="Nearby" icon={MapPin} />
        <NavLink to={profilePath} aria-label="Profile" className="flex h-12 w-14 items-center justify-center">
          {({ isActive }) => <Avatar src={user?.profilePicture?.url} alt={user?.username} size="xs" className={isActive ? 'rounded-full ring-2 ring-paper' : ''} />}
        </NavLink>
      </nav>

      <PermissionPrompts />
    </div>
  );
}

function MobileLink({ to, label, icon: Icon }) {
  return (
    <NavLink to={to} aria-label={label} className="flex h-12 w-14 items-center justify-center">
      {({ isActive }) => <Icon size={25} strokeWidth={isActive ? 2.8 : 1.8} />}
    </NavLink>
  );
}
