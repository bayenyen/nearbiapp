const express = require('express');
const { protect } = require('../middleware/auth');
const catchAsync = require('../utils/catchAsync');
const ApiError = require('../utils/ApiError');
const { isAllowedEndpoint, sendPush } = require('../utils/push');
const User = require('../models/User');
require('../models/Post');

const router = express.Router();
router.use(protect);

router.get('/', catchAsync(async (req, res) => {
  const user = await User.findById(req.user._id)
    .populate('notifications.actor', 'username displayName profilePicture')
    .populate('notifications.post', 'media');
  const following = new Set((user.following || []).map(String));
  const pending = new Set((user.followRequests || []).map(String));

  const notifications = (user?.notifications || [])
    .slice()
    .sort((a, b) => b.createdAt - a.createdAt)
    .slice(0, 100)
    .map((item) => {
      const data = item.toObject();
      const actorId = data.actor?._id && String(data.actor._id);
      return {
        ...data,
        post: data.post ? { _id: data.post._id, media: data.post.media?.slice(0, 1) } : null,
        isFollowing: following.has(actorId),
        pending: data.type === 'follow_request' && pending.has(actorId),
      };
    });

  res.status(200).json({ success: true, notifications });
}));

router.post('/subscribe', catchAsync(async (req, res, next) => {
  const { endpoint, keys } = req.body || {};
  if (!isAllowedEndpoint(endpoint) || typeof keys?.p256dh !== 'string' || typeof keys?.auth !== 'string') {
    return next(new ApiError(400, 'Invalid push subscription.'));
  }
  // A phone belongs to whoever signed in on it last.
  await User.updateMany({ 'pushSubscriptions.endpoint': endpoint }, { $pull: { pushSubscriptions: { endpoint } } });
  await User.updateOne(
    { _id: req.user._id },
    { $push: { pushSubscriptions: { $each: [{ endpoint, keys: { p256dh: keys.p256dh, auth: keys.auth } }], $slice: -10 } } }
  );
  res.status(201).json({ success: true });
}));

router.post('/unsubscribe', catchAsync(async (req, res) => {
  await User.updateOne(
    { _id: req.user._id },
    { $pull: { pushSubscriptions: { endpoint: String(req.body?.endpoint || '') } } }
  );
  res.status(200).json({ success: true });
}));

router.post('/test', catchAsync(async (req, res) => {
  sendPush(req.user._id, { title: 'nearbi', body: 'Notifications are on.', url: '/notifications', tag: 'test' });
  res.status(200).json({ success: true });
}));

router.patch('/read', catchAsync(async (req, res) => {
  await User.updateOne({ _id: req.user._id }, { $set: { 'notifications.$[].read': true } });
  res.status(200).json({ success: true, message: 'All notifications marked as read.' });
}));

router.patch('/:notificationId/read', catchAsync(async (req, res) => {
  await User.updateOne(
    { _id: req.user._id, 'notifications._id': req.params.notificationId },
    { $set: { 'notifications.$.read': true } }
  );
  res.status(200).json({ success: true, message: 'Notification marked as read.' });
}));

module.exports = router;
