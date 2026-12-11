/**
 * Web Push: delivers notifications to installed phones / browsers even when
 * nearbi is closed. VAPID keys come from the environment, or are generated
 * once and kept in MongoDB so a redeploy doesn't break subscriptions.
 */
const webpush = require('web-push');
const AppSetting = require('../models/AppSetting');

let keysPromise = null;

function getVapidKeys() {
  if (process.env.VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY) {
    return Promise.resolve({ publicKey: process.env.VAPID_PUBLIC_KEY, privateKey: process.env.VAPID_PRIVATE_KEY });
  }
  if (!keysPromise) {
    keysPromise = AppSetting.findOneAndUpdate(
      { key: 'vapid' },
      { $setOnInsert: { value: webpush.generateVAPIDKeys() } },
      { upsert: true, new: true }
    )
      .then((doc) => doc.value)
      .catch((err) => {
        keysPromise = null;
        throw err;
      });
  }
  return keysPromise;
}

// Only real browser push services; stops the server being pointed elsewhere.
const PUSH_HOSTS = [
  /^fcm\.googleapis\.com$/,
  /(^|\.)push\.services\.mozilla\.com$/,
  /(^|\.)push\.apple\.com$/,
  /(^|\.)notify\.windows\.com$/,
];

function isAllowedEndpoint(endpoint) {
  try {
    const url = new URL(endpoint);
    return url.protocol === 'https:' && PUSH_HOSTS.some((re) => re.test(url.hostname));
  } catch {
    return false;
  }
}

function vapidSubject() {
  if (process.env.VAPID_SUBJECT) return process.env.VAPID_SUBJECT;
  const client = (process.env.CLIENT_URL || '').split(',')[0].trim();
  return client.startsWith('https://') ? client : 'mailto:admin@nearbi.app';
}

async function deliver(userId, payload) {
  const User = require('../models/User');
  const user = await User.findById(userId).select('+pushSubscriptions');
  if (!user?.pushSubscriptions?.length) return;
  const { publicKey, privateKey } = await getVapidKeys();
  const options = { vapidDetails: { subject: vapidSubject(), publicKey, privateKey }, TTL: 60 * 60 * 24 };
  const body = JSON.stringify(payload);

  await Promise.all(
    user.pushSubscriptions.map(async ({ endpoint, keys }) => {
      try {
        await webpush.sendNotification({ endpoint, keys: { p256dh: keys.p256dh, auth: keys.auth } }, body, options);
      } catch (err) {
        if (err.statusCode === 404 || err.statusCode === 410) {
          await User.updateOne({ _id: userId }, { $pull: { pushSubscriptions: { endpoint } } });
        } else {
          console.warn('Push delivery failed:', err.statusCode || err.message);
        }
      }
    })
  );
}

// Fire and forget: a slow push service must never slow down the API.
function sendPush(userId, payload) {
  deliver(userId, payload).catch((err) => console.warn('Push error:', err.message));
}

module.exports = { sendPush, getVapidKeys, isAllowedEndpoint };
