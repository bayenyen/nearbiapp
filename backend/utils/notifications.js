const { sendPush } = require('./push');

function buildFollowNotification(actor, recipient) {
  return {
    type: 'follow',
    recipient: recipient._id,
    actor: actor._id,
    message: `${actor.username} followed you.`,
    read: false,
    createdAt: new Date(),
  };
}

function buildNotification({ type, actor, recipient, message, post }) {
  return {
    type,
    recipient: recipient._id,
    actor: actor._id,
    message,
    post,
    read: false,
    createdAt: new Date(),
  };
}

function notificationUrl({ type, actor, post }) {
  if (post) return `/post/${post}`;
  if (type === 'nearby') return '/nearby';
  if (type === 'follow_request') return '/notifications';
  return actor?.username ? `/profile/${actor.username}` : '/notifications';
}

async function createNotification({ type, actor, recipient, message, post }) {
  if (!recipient || String(actor._id) === String(recipient._id)) return null;
  // Require lazily to avoid a circular dependency while User loads this utility.
  const User = require('../models/User');
  const notification = buildNotification({ type, actor, recipient, message, post });
  await User.updateOne(
    { _id: recipient._id },
    { $push: { notifications: { $each: [notification], $slice: -150 } } }
  );
  sendPush(recipient._id, {
    title: 'nearbi',
    body: message,
    url: notificationUrl({ type, actor, post }),
    tag: `${type}-${post || actor._id}`,
  });
  return notification;
}

module.exports = { buildFollowNotification, buildNotification, createNotification };
