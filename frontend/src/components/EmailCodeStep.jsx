import React, { useEffect, useState } from 'react';
import { MailCheck } from 'lucide-react';
import CodeBoxes from './CodeBoxes';
import { errorMessage } from '../utils/format';

const RESEND_SECONDS = 30;

/**
 * "Enter the code we emailed to br***@gmail.com". Submits once 4 digits are typed.
 * onSubmit(code) and onResend() may throw; their messages are shown here.
 */
export default function EmailCodeStep({ email, onSubmit, onResend, onBack, submitLabel = 'Confirm' }) {
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [wait, setWait] = useState(RESEND_SECONDS);

  useEffect(() => {
    if (wait <= 0) return undefined;
    const timer = setTimeout(() => setWait((w) => w - 1), 1000);
    return () => clearTimeout(timer);
  }, [wait]);

  const submit = async (value) => {
    if (!/^\d{4}$/.test(value)) return setError('Enter the 4-digit code.');
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await onSubmit(value);
    } catch (err) {
      setError(errorMessage(err, err?.message || 'That code did not work.'));
      setCode('');
    } finally {
      setBusy(false);
    }
  };

  const change = (value) => {
    setCode(value);
    setError('');
    if (value.length === 4 && !busy) submit(value);
  };

  const resend = async () => {
    setError('');
    setNotice('');
    setWait(RESEND_SECONDS);
    try {
      await onResend();
      setCode('');
      setNotice('A new code is on its way. Use the newest email.');
    } catch (err) {
      setError(errorMessage(err, 'Could not send a new code.'));
    }
  };

  return (
    <form onSubmit={(e) => { e.preventDefault(); submit(code); }} className="space-y-4" noValidate>
      <div className="flex items-start gap-3 rounded-2xl border border-ink-line p-3">
        <MailCheck size={22} className="mt-0.5 shrink-0 text-emerald-500" />
        <p className="text-sm text-slate-faint">
          Enter the 4-digit code we sent to <strong className="break-words text-paper">{email}</strong>. It expires in 10 minutes. Check Spam if you don’t see it.
        </p>
      </div>
      <CodeBoxes value={code} onChange={change} disabled={busy} error={Boolean(error)} />
      {error && <p role="alert" className="text-center text-sm text-coral">{error}</p>}
      {notice && <p className="text-center text-sm text-emerald-500">{notice}</p>}
      <button type="submit" disabled={busy || code.length !== 4} className="btn-brand w-full !py-3">{busy ? 'Checking…' : submitLabel}</button>
      <div className="flex items-center justify-between text-xs font-bold">
        {onBack ? <button type="button" onClick={onBack} className="py-2 text-slate-faint">Back</button> : <span />}
        <button type="button" onClick={resend} disabled={wait > 0} className="py-2 text-sky-500 disabled:text-slate-mute">
          {wait > 0 ? `Send a new code in ${wait}s` : 'Send a new code'}
        </button>
      </div>
    </form>
  );
}
