import { notificationsApi } from '../api/resources';
import { loadConfig } from './config';

export const pushSupported = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
export const notificationState = () => (pushSupported() ? Notification.permission : 'unsupported');

function toBytes(base64) {
  const padded = `${base64}${'='.repeat((4 - (base64.length % 4)) % 4)}`.replace(/-/g, '+').replace(/_/g, '/');
  return Uint8Array.from(atob(padded), (c) => c.charCodeAt(0));
}

const sameKey = (buffer, bytes) => {
  const current = new Uint8Array(buffer || []);
  return current.length === bytes.length && current.every((v, i) => v === bytes[i]);
};

async function subscribe() {
  const { vapidPublicKey } = await loadConfig();
  const applicationServerKey = toBytes(vapidPublicKey);
  await navigator.serviceWorker.register('/service-worker.js');
  const registration = await navigator.serviceWorker.ready;

  let subscription = await registration.pushManager.getSubscription();
  if (subscription && !sameKey(subscription.options.applicationServerKey, applicationServerKey)) {
    await subscription.unsubscribe();
    subscription = null;
  }
  subscription = subscription || (await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey }));
  await notificationsApi.subscribe(subscription.toJSON());
}

// Must run from a tap: browsers only show the permission prompt on a gesture.
export async function enableNotifications() {
  if (!pushSupported()) throw new Error('This browser does not support notifications. On iPhone, add nearbi to your Home Screen first.');
  const permission = await Notification.requestPermission();
  if (permission !== 'granted') throw new Error('Notifications are blocked. Allow them in your browser settings.');
  await subscribe();
}

// Re-registers an already-permitted device after sign-in.
export async function syncPushSubscription() {
  if (notificationState() === 'granted') await subscribe().catch(() => {});
}

export async function disablePushForThisDevice() {
  if (!pushSupported()) return;
  const registration = await navigator.serviceWorker.getRegistration();
  const subscription = await registration?.pushManager.getSubscription();
  if (!subscription) return;
  await notificationsApi.unsubscribe(subscription.endpoint).catch(() => {});
  await subscription.unsubscribe().catch(() => {});
}
