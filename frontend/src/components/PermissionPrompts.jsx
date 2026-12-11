import React, { useState } from 'react';
import { Bell, Download, Share, X } from 'lucide-react';
import { useDispatch } from 'react-redux';
import { pushToast } from '../features/ui/uiSlice';
import { enableNotifications, notificationState } from '../utils/push';
import { useInstall } from '../utils/pwa';

const SNOOZE_MS = 3 * 24 * 60 * 60 * 1000;
const snoozed = (key) => Date.now() - Number(localStorage.getItem(key) || 0) < SNOOZE_MS;

// Asks for notifications first, then offers to install. Both need a tap.
export default function PermissionPrompts() {
  const dispatch = useDispatch();
  const { installed, canPrompt, ios, install } = useInstall();
  const [, setTick] = useState(0);
  const [busy, setBusy] = useState(false);

  const notify = notificationState() === 'default' && !snoozed('nearbi:ask-notify');
  const offerInstall = !installed && (canPrompt || ios) && !snoozed('nearbi:ask-install');
  const kind = notify ? 'notify' : offerInstall ? 'install' : null;
  if (!kind) return null;

  const dismiss = () => {
    localStorage.setItem(`nearbi:ask-${kind}`, String(Date.now()));
    setTick((n) => n + 1);
  };

  const accept = async () => {
    setBusy(true);
    try {
      if (kind === 'notify') {
        await enableNotifications();
        dispatch(pushToast('Notifications are on.', 'success'));
      } else {
        await install();
      }
    } catch (err) {
      dispatch(pushToast(err.message || 'Something went wrong.', 'error'));
      dismiss();
    } finally {
      setBusy(false);
      setTick((n) => n + 1);
    }
  };

  const Icon = kind === 'notify' ? Bell : Download;
  const iosSteps = kind === 'install' && !canPrompt && ios;

  return (
    <div className="fixed inset-x-3 bottom-[calc(var(--mobile-nav-height)+0.75rem)] z-[900] animate-sheet rounded-2xl border border-ink-line bg-ink p-4 shadow-2xl md:inset-x-auto md:bottom-6 md:right-6 md:w-96">
      <div className="flex gap-3">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-brand text-white"><Icon size={22} /></span>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-bold">{kind === 'notify' ? 'Turn on notifications' : 'Install nearbi'}</p>
          <p className="mt-0.5 text-xs text-slate-faint">
            {kind === 'notify' && 'Know right away about messages, likes, follows and friends nearby.'}
            {kind === 'install' && !iosSteps && 'Add it to your home screen and open it like any app.'}
            {iosSteps && <>In Safari, tap <Share size={13} className="inline" /> then “Add to Home Screen”.</>}
          </p>
          {!iosSteps && (
            <button type="button" onClick={accept} disabled={busy} className="btn-primary mt-3 !py-1.5 text-xs">
              {kind === 'notify' ? 'Allow notifications' : 'Install app'}
            </button>
          )}
        </div>
        <button type="button" onClick={dismiss} className="icon-btn -mr-2 -mt-2 text-slate-faint" aria-label="Not now"><X size={18} /></button>
      </div>
    </div>
  );
}
