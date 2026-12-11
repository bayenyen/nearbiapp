import { useEffect, useState } from 'react';
import api from '../api/client';

let configPromise = null;

export function loadConfig() {
  if (!configPromise) {
    configPromise = api
      .get('/auth/config')
      .then(({ data }) => data)
      .catch((err) => {
        configPromise = null;
        throw err;
      });
  }
  return configPromise;
}

export function useConfig() {
  const [state, setState] = useState({ loading: true, googleClientId: '', vapidPublicKey: '', emailCodes: false, error: false });
  useEffect(() => {
    let active = true;
    loadConfig()
      .then((data) => active && setState({ loading: false, error: false, googleClientId: data.googleClientId, vapidPublicKey: data.vapidPublicKey, emailCodes: Boolean(data.emailCodes) }))
      .catch(() => active && setState((s) => ({ ...s, loading: false, error: true })));
    return () => { active = false; };
  }, []);
  return state;
}
