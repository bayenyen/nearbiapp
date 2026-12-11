import React, { useEffect, useRef, useState } from 'react';
import { useConfig } from '../utils/config';
import { useTheme } from '../utils/theme';
import { Spinner } from './ui';

let scriptPromise = null;
function loadGoogleScript() {
  if (window.google?.accounts?.id) return Promise.resolve();
  if (!scriptPromise) {
    scriptPromise = new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = 'https://accounts.google.com/gsi/client?hl=en'; // English, like the app
      script.async = true;
      script.onload = resolve;
      script.onerror = () => {
        scriptPromise = null;
        script.remove();
        reject(new Error('blocked'));
      };
      document.head.appendChild(script);
    });
  }
  return scriptPromise;
}

// Google's own button; onCredential receives a signed ID token for the server to verify.
export default function GoogleButton({ onCredential, text = 'continue_with' }) {
  const { loading, googleClientId, error } = useConfig();
  const { dark } = useTheme();
  const ref = useRef(null);
  const callbackRef = useRef(onCredential);
  const [failed, setFailed] = useState(false);
  callbackRef.current = onCredential;

  useEffect(() => {
    if (!googleClientId) return undefined;
    let active = true;
    loadGoogleScript()
      .then(() => {
        if (!active || !ref.current) return;
        window.google.accounts.id.initialize({
          client_id: googleClientId,
          callback: ({ credential }) => callbackRef.current(credential),
        });
        ref.current.innerHTML = '';
        window.google.accounts.id.renderButton(ref.current, {
          theme: dark ? 'filled_black' : 'outline',
          size: 'large',
          shape: 'pill',
          locale: 'en',
          text,
          width: Math.min(400, ref.current.parentElement.clientWidth || 300),
        });
      })
      .catch(() => active && setFailed(true));
    return () => { active = false; };
  }, [googleClientId, dark, text]);

  if (loading) return <div className="flex h-11 items-center justify-center"><Spinner /></div>;
  if (error || failed) {
    return <p className="rounded-xl border border-ink-line bg-ink-soft px-4 py-3 text-center text-xs text-slate-faint">Couldn’t reach Google. Check your connection and reload.</p>;
  }
  if (!googleClientId) {
    return <p className="rounded-xl border border-dashed border-ink-line px-4 py-3 text-center text-xs text-slate-faint">Google sign-in isn’t set up on this server yet.</p>;
  }
  return <div className="w-full"><div ref={ref} className="flex min-h-[44px] justify-center" style={{ colorScheme: 'light' }} /></div>;
}
