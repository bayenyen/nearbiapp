import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useDispatch, useSelector } from 'react-redux';
import {
  Archive, Bell, Bookmark, CheckCircle2, ChevronRight, KeyRound, Lock, LogOut, Smartphone, SunMoon, UserRound, ShieldCheck,
} from 'lucide-react';
import Avatar from '../components/Avatar';
import FormInput from '../components/FormInput';
import GoogleButton from '../components/GoogleButton';
import EmailCodeStep from '../components/EmailCodeStep';
import { rememberDevice } from '../utils/trustedDevices';
import { PageHeader, PageLoader, Switch } from '../components/ui';
import { usersApi, notificationsApi } from '../api/resources';
import { authApi } from '../api/auth';
import { pushToast } from '../features/ui/uiSlice';
import { fetchMe, forceLogout, logoutUser, setUser } from '../features/auth/authSlice';
import { confirmAction } from '../utils/confirm';
import { disablePushForThisDevice, enableNotifications, notificationState } from '../utils/push';
import { useInstall } from '../utils/pwa';
import { setThemeChoice, useTheme } from '../utils/theme';
import { errorMessage } from '../utils/format';

const SECTIONS = [
  ['edit', 'Edit profile', UserRound],
  ['account', 'Account and Google', ShieldCheck],
  ['password', 'Password', KeyRound],
  ['privacy', 'Privacy', Lock],
  ['notifications', 'Notifications', Bell],
  ['app', 'Install app', Smartphone],
  ['appearance', 'Appearance', SunMoon],
];

export default function SettingsPage() {
  const [params, setParams] = useSearchParams();
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const user = useSelector((s) => s.auth.user);
  const requested = params.get('tab')?.toLowerCase();
  const tab = SECTIONS.some(([key]) => key === requested) ? requested : null;
  const current = tab || 'edit';
  const title = SECTIONS.find(([key]) => key === current)[1];

  const logout = async () => {
    if (!(await confirmAction({ title: 'Log out of nearbi?', confirmLabel: 'Log out', danger: true }))) return;
    await dispatch(logoutUser());
    navigate('/login');
  };

  const rowClass = 'flex w-full items-center gap-3 px-4 py-3.5 text-sm hover:bg-ink-soft';

  return (
    <div className="mx-auto max-w-4xl md:flex md:items-start">
      <nav className={`${tab ? 'hidden md:block' : ''} md:sticky md:top-0 md:h-[100dvh] md:w-72 md:shrink-0 md:overflow-y-auto md:border-r md:border-ink-line`}>
        <PageHeader title="Settings" back={`/profile/${user?.username}`} />
        {SECTIONS.map(([key, label, Icon]) => (
          <button key={key} type="button" onClick={() => setParams({ tab: key })} className={`${rowClass} ${current === key ? 'md:bg-ink-soft md:font-bold' : ''}`}>
            <Icon size={20} /><span className="flex-1 text-left">{label}</span><ChevronRight size={16} className="text-slate-mute md:hidden" />
          </button>
        ))}
        <div className="my-2 border-t border-ink-line" />
        <Link to="/saved" className={rowClass}><Bookmark size={20} /><span className="flex-1">Saved</span></Link>
        <Link to="/saved?tab=archive" className={rowClass}><Archive size={20} /><span className="flex-1">Archive</span></Link>
        <button type="button" onClick={logout} className={`${rowClass} font-bold text-coral`}><LogOut size={20} />Log out</button>
      </nav>

      <section className={`${tab ? '' : 'hidden md:block'} min-w-0 flex-1`}>
        <header className="safe-top sticky top-0 z-20 border-b border-ink-line bg-ink/95 backdrop-blur">
          <div className="flex h-14 items-center gap-2 px-3">
            <button type="button" onClick={() => setParams({})} className="icon-btn md:hidden" aria-label="Back to settings"><ChevronRight size={24} className="rotate-180" /></button>
            <h2 className="px-2 font-display text-lg font-bold">{title}</h2>
          </div>
        </header>
        <div className="mx-auto max-w-md p-4 pb-10">
          {current === 'edit' && <EditProfile user={user} />}
          {current === 'account' && <Account user={user} />}
          {current === 'password' && <Password />}
          {current === 'privacy' && <Privacy />}
          {current === 'notifications' && <Notifications />}
          {current === 'app' && <InstallApp />}
          {current === 'appearance' && <Appearance />}
        </div>
      </section>
    </div>
  );
}

function useToast() {
  const dispatch = useDispatch();
  return {
    ok: (message) => dispatch(pushToast(message, 'success')),
    fail: (err, fallback) => dispatch(pushToast(errorMessage(err, err?.message || fallback), 'error')),
  };
}

function EditProfile({ user }) {
  const dispatch = useDispatch();
  const toast = useToast();
  const [form, setForm] = useState({
    displayName: user?.displayName || '',
    username: user?.username || '',
    bio: user?.bio || '',
    locationLabel: user?.locationLabel || '',
  });
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const update = (field) => (e) => setForm((f) => ({ ...f, [field]: e.target.value }));

  const changePhoto = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    setUploading(true);
    try {
      const data = new FormData();
      data.append('avatar', file);
      await usersApi.uploadAvatar(data);
      await dispatch(fetchMe());
      toast.ok('Profile photo updated');
    } catch (err) {
      toast.fail(err, 'Upload failed.');
    } finally {
      setUploading(false);
    }
  };

  const save = async (event) => {
    event.preventDefault();
    setSaving(true);
    try {
      const { data } = await usersApi.updateProfile(form);
      dispatch(setUser(data.user));
      setForm((f) => ({ ...f, username: data.user.username }));
      toast.ok('Profile saved');
    } catch (err) {
      toast.fail(err, 'Could not save your profile.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={save} className="space-y-4">
      <div className="flex items-center gap-4 rounded-2xl bg-ink-soft p-4">
        <Avatar src={user?.profilePicture?.url} alt={user?.username} size="lg" />
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-bold">{user?.username}</p>
          <p className="truncate text-xs text-slate-faint">{user?.displayName}</p>
        </div>
        <label className={`btn-primary cursor-pointer !py-1.5 text-xs ${uploading ? 'opacity-50' : ''}`}>
          {uploading ? 'Uploading…' : 'Change photo'}
          <input type="file" accept="image/*" onChange={changePhoto} disabled={uploading} className="sr-only" />
        </label>
      </div>
      <FormInput label="Name" value={form.displayName} onChange={update('displayName')} maxLength={50} />
      <FormInput label="Username" value={form.username} onChange={update('username')} maxLength={30} autoCapitalize="none" />
      <div>
        <label htmlFor="bio" className="mb-1.5 block text-xs font-semibold text-slate-faint">Bio</label>
        <textarea id="bio" value={form.bio} onChange={update('bio')} rows={3} maxLength={250} className="field resize-none" />
        <p className="mt-1 text-right text-xs text-slate-mute">{form.bio.length}/250</p>
      </div>
      <FormInput label="Location label" value={form.locationLabel} onChange={update('locationLabel')} placeholder="e.g. Ormoc City, PH" />
      <button type="submit" disabled={saving} className="btn-primary w-full !py-2.5">{saving ? 'Saving…' : 'Save'}</button>
    </form>
  );
}

function Account({ user }) {
  const dispatch = useDispatch();
  const toast = useToast();
  const [password, setPassword] = useState('');
  const [unlinking, setUnlinking] = useState(false);
  const [sending, setSending] = useState(false);

  const [challenge, setChallenge] = useState(null);

  const link = async (credential) => {
    try {
      const { data } = await authApi.linkGoogle(credential);
      if (data.verificationRequired) return setChallenge(data);
      dispatch(setUser(data.user));
      toast.ok('Google account linked');
    } catch (err) {
      toast.fail(err, 'Could not link Google.');
    }
  };

  const confirmLink = async (code) => {
    const { data } = await authApi.verifyLinkGoogle(challenge.challengeId, code);
    rememberDevice(data.trustedDevice);
    setChallenge(null);
    dispatch(setUser(data.user));
    toast.ok('Google account linked');
  };

  const unlink = async (event) => {
    event.preventDefault();
    if (!(await confirmAction({ title: 'Unlink Google?', message: 'You won’t be able to sign in with it until you link it again.', confirmLabel: 'Unlink', danger: true }))) return;
    try {
      const { data } = await authApi.unlinkGoogle(password);
      dispatch(setUser(data.user));
      setUnlinking(false);
      setPassword('');
      toast.ok('Google account unlinked');
    } catch (err) {
      toast.fail(err, 'Could not unlink.');
    }
  };

  const resend = async () => {
    setSending(true);
    try {
      await authApi.resendVerification();
      toast.ok('Verification email sent. Check Inbox and Spam.');
    } catch (err) {
      toast.fail(err, 'Could not send the email.');
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="space-y-5">
      <section className="rounded-2xl border border-ink-line p-4">
        <p className="text-xs font-semibold text-slate-faint">Email</p>
        <p className="mt-1 break-all text-sm font-semibold">{user?.email}</p>
        {user?.isEmailVerified ? (
          <p className="mt-1 flex items-center gap-1.5 text-xs font-semibold text-emerald-500"><CheckCircle2 size={14} />Verified</p>
        ) : (
          <>
            <p className="mt-1 text-xs text-slate-faint">Not verified yet. Linking Google with this address verifies it.</p>
            <button type="button" onClick={resend} disabled={sending} className="mt-2 text-xs font-bold text-sky-500 disabled:opacity-50">{sending ? 'Sending…' : 'Email me a verification link'}</button>
          </>
        )}
      </section>

      <section className="rounded-2xl border border-ink-line p-4">
        <p className="text-sm font-bold">Google account</p>
        {user?.googleLinked ? (
          <>
            <p className="mt-1 flex items-center gap-1.5 text-sm"><CheckCircle2 size={16} className="shrink-0 text-emerald-500" /><span className="truncate">Linked: {user.googleEmail}</span></p>
            <p className="mt-1 text-xs text-slate-faint">Use it to log in and to reset your password.</p>
            {unlinking ? (
              <form onSubmit={unlink} className="mt-3 space-y-2">
                <FormInput label="Confirm your password" type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" />
                <div className="flex gap-2">
                  <button type="submit" disabled={!password} className="btn-primary">Unlink</button>
                  <button type="button" onClick={() => setUnlinking(false)} className="btn-secondary">Cancel</button>
                </div>
              </form>
            ) : (
              <button type="button" onClick={() => setUnlinking(true)} className="mt-3 text-xs font-bold text-coral">Unlink Google</button>
            )}
          </>
        ) : (
          <>
            <p className="mb-3 mt-1 text-xs text-slate-faint">Link Google to sign in with one tap and to recover your password.</p>
            {challenge ? (
              <EmailCodeStep
                email={challenge.email}
                onSubmit={confirmLink}
                onResend={() => authApi.resendMyCode(challenge.challengeId, 'google_link')}
                onBack={() => setChallenge(null)}
              />
            ) : (
              <GoogleButton onCredential={link} />
            )}
          </>
        )}
      </section>
    </div>
  );
}

function Password() {
  const dispatch = useDispatch();
  const toast = useToast();
  const navigate = useNavigate();
  const [form, setForm] = useState({ current: '', next: '', confirm: '' });
  const [challenge, setChallenge] = useState(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const update = (field) => (e) => setForm((f) => ({ ...f, [field]: e.target.value }));

  const submit = async (event) => {
    event.preventDefault();
    if (form.next.length < 8 || !/\d/.test(form.next)) return setError('Use at least 8 characters, including a number.');
    if (form.next !== form.confirm) return setError('The new passwords don’t match.');
    if (!(await confirmAction({ title: 'Change password?', message: 'You’ll be signed out on every device.', confirmLabel: 'Change password' }))) return;
    setSaving(true);
    setError('');
    try {
      const { data } = await authApi.changePassword({ currentPassword: form.current, newPassword: form.next });
      if (data.verificationRequired) {
        setChallenge(data);
        setSaving(false);
        return;
      }
      done();
    } catch (err) {
      setError(errorMessage(err, 'Could not change your password.'));
      setSaving(false);
    }
  };

  function done() {
    dispatch(forceLogout());
    toast.ok('Password changed. Log in again.');
    navigate('/login');
  }

  if (challenge) {
    return (
      <EmailCodeStep
        email={challenge.email}
        submitLabel="Change password"
        onSubmit={async (code) => {
          await authApi.changePassword({ currentPassword: form.current, newPassword: form.next, challengeId: challenge.challengeId, code });
          done();
        }}
        onResend={() => authApi.resendMyCode(challenge.challengeId, 'password_change')}
        onBack={() => setChallenge(null)}
      />
    );
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      <FormInput label="Current password" type="password" value={form.current} onChange={update('current')} autoComplete="current-password" required />
      <FormInput label="New password" type="password" value={form.next} onChange={update('next')} autoComplete="new-password" required />
      <FormInput label="Confirm new password" type="password" value={form.confirm} onChange={update('confirm')} autoComplete="new-password" required />
      {error && <p className="text-sm text-coral">{error}</p>}
      <button type="submit" disabled={saving} className="btn-primary w-full !py-2.5">{saving ? 'Saving…' : 'Change password'}</button>
      <Link to="/forgot-password" className="block text-center text-xs font-bold text-sky-500">Forgot your current password?</Link>
    </form>
  );
}

function Privacy() {
  const toast = useToast();
  const [settings, setSettings] = useState(null);

  useEffect(() => {
    usersApi.getPrivacy().then(({ data }) => setSettings(data.privacySettings)).catch((err) => toast.fail(err, 'Could not load privacy settings.'));
  }, []);

  if (!settings) return <PageLoader />;

  const change = async (changes) => {
    const previous = settings;
    setSettings({ ...settings, ...changes });
    try {
      await usersApi.updatePrivacy(changes);
      toast.ok('Saved');
    } catch (err) {
      setSettings(previous);
      toast.fail(err, 'Could not save.');
    }
  };

  const select = (field, label, options) => (
    <div>
      <label htmlFor={field} className="mb-1.5 block text-xs font-semibold text-slate-faint">{label}</label>
      <select id={field} value={settings[field]} onChange={(e) => change({ [field]: e.target.value })} className="field">
        {options.map(([value, text]) => <option key={value} value={value}>{text}</option>)}
      </select>
    </div>
  );

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-3">
        <div>
          <p className="text-sm font-bold">Private account</p>
          <p className="text-xs text-slate-faint">Only followers you approve see your posts and stories.</p>
        </div>
        <Switch label="Private account" checked={settings.accountPrivacy === 'private'} onChange={(on) => change({ accountPrivacy: on ? 'private' : 'public' })} />
      </div>
      {select('locationSharing', 'Location sharing', [['hidden', 'Off'], ['approximate', 'Approximate (about 1 km)'], ['precise', 'Precise']])}
      {select('locationVisibility', 'Who can see my location', [['everyone', 'Everyone'], ['followers', 'People who follow me'], ['friends', 'Friends (we follow each other)'], ['nobody', 'Nobody']])}
      {select('whoCanMessage', 'Who can message me', [['everyone', 'Everyone'], ['followers', 'People who follow me'], ['nobody', 'Nobody']])}
      {select('whoCanSeeStories', 'Who can see my stories', [['everyone', 'Everyone'], ['followers', 'People who follow me']])}
    </div>
  );
}

function Notifications() {
  const toast = useToast();
  const [permission, setPermission] = useState(notificationState());
  const [subscribed, setSubscribed] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    navigator.serviceWorker?.getRegistration()
      .then((r) => r?.pushManager?.getSubscription())
      .then((s) => setSubscribed(Boolean(s)))
      .catch(() => {});
  }, []);

  const toggle = async (on) => {
    setBusy(true);
    try {
      if (on) {
        await enableNotifications();
        toast.ok('Notifications are on');
      } else {
        await disablePushForThisDevice();
        toast.ok('Notifications are off on this device');
      }
      setSubscribed(on);
    } catch (err) {
      toast.fail(err, 'Could not change notifications.');
    } finally {
      setPermission(notificationState());
      setBusy(false);
    }
  };

  const on = permission === 'granted' && subscribed;
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <div>
          <p className="text-sm font-bold">Push notifications</p>
          <p className="text-xs text-slate-faint">Messages, likes, comments, follows and people nearby.</p>
        </div>
        <Switch label="Push notifications" checked={on} onChange={toggle} disabled={busy || permission === 'unsupported'} />
      </div>
      {permission === 'denied' && <p className="rounded-xl bg-amber-500/10 px-3 py-2 text-xs text-amber-600">Notifications are blocked for this site. Allow them in your browser or phone settings first.</p>}
      {permission === 'unsupported' && <p className="rounded-xl bg-ink-soft px-3 py-2 text-xs text-slate-faint">This browser can’t receive notifications. On iPhone, add nearbi to your Home Screen and open it from there.</p>}
      {on && (
        <button type="button" onClick={() => notificationsApi.test().then(() => toast.ok('Test sent')).catch((err) => toast.fail(err, 'Test failed.'))} className="btn-secondary">
          Send a test notification
        </button>
      )}
    </div>
  );
}

function InstallApp() {
  const { installed, canPrompt, ios, install } = useInstall();
  return (
    <div className="text-center">
      <img src="/icons/icon-192x192.png" alt="" className="mx-auto h-24 w-24 rounded-3xl bg-white p-2 shadow-lg" />
      <p className="mt-4 font-display text-xl font-extrabold">{installed ? 'nearbi is installed' : 'Install nearbi'}</p>
      <p className="mt-1 text-sm text-slate-faint">Open it from your home screen, full screen, like any app.</p>
      {!installed && canPrompt && <button type="button" onClick={install} className="btn-brand mt-5 w-full !py-3">Install app</button>}
      {!installed && !canPrompt && (
        <ol className="mt-5 list-decimal space-y-2 rounded-2xl bg-ink-soft p-4 pl-9 text-left text-sm">
          {ios ? (
            <>
              <li>Open nearbi in Safari.</li>
              <li>Tap the Share button.</li>
              <li>Choose “Add to Home Screen”, then “Add”.</li>
            </>
          ) : (
            <>
              <li>Open nearbi in Chrome or Edge.</li>
              <li>Open the browser menu.</li>
              <li>Choose “Install app” or “Add to Home screen”.</li>
            </>
          )}
        </ol>
      )}
    </div>
  );
}

function Appearance() {
  const { choice } = useTheme();
  return (
    <div className="space-y-1">
      {[['system', 'Match my device'], ['light', 'Light'], ['dark', 'Dark']].map(([value, label]) => (
        <label key={value} className="flex cursor-pointer items-center justify-between rounded-xl px-3 py-3 text-sm hover:bg-ink-soft">
          {label}
          <input type="radio" name="theme" checked={choice === value} onChange={() => setThemeChoice(value)} className="h-4 w-4 accent-rose-500" />
        </label>
      ))}
    </div>
  );
}
