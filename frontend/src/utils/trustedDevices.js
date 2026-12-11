// Tokens this browser received after a code was confirmed (one per account used here).
const KEY = 'nearbi:trusted-devices';

export function trustedDevices() {
  try {
    const list = JSON.parse(localStorage.getItem(KEY) || '[]');
    return Array.isArray(list) ? list.filter((t) => typeof t === 'string').slice(0, 10) : [];
  } catch {
    return [];
  }
}

export function rememberDevice(token) {
  if (!token) return;
  try {
    localStorage.setItem(KEY, JSON.stringify([token, ...trustedDevices().filter((t) => t !== token)].slice(0, 10)));
  } catch {
    // Storage full or blocked: this browser is simply asked again next time.
  }
}
