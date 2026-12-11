const User = require('../models/User');
const ApiError = require('../utils/ApiError');
const catchAsync = require('../utils/catchAsync');
const { normalizeUploadedFile, cloudinary, usingCloudinary } = require('../utils/upload');
const { createNotification } = require('../utils/notifications');
const { distanceMeters, approximate, isValidPosition } = require('../utils/geo');
const { AUTHOR_FIELDS, canViewAccount, has } = require('../utils/posts');
const { toAuthenticatedUser } = require('./authController');

const NEARBY_FRESH_MS = 24 * 60 * 60 * 1000; // positions older than this are not shown
const ALERT_RADIUS_M = 1000;
const ALERT_FRESH_MS = 30 * 60 * 1000;
const ALERT_COOLDOWN_MS = 6 * 60 * 60 * 1000;

const escapeRegex = (value) => String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

exports.updatePresence = catchAsync(async (req, res) => {
  await User.updateOne({ _id: req.user._id }, { $set: { isOnline: true, lastActive: new Date() } });
  res.status(204).send();
});

exports.getProfile = catchAsync(async (req, res, next) => {
  const user = await User.findOne({ username: req.params.username.toLowerCase() });
  if (!user) return next(new ApiError(404, 'User not found.'));

  const viewerId = req.user?._id;
  const isOwner = Boolean(viewerId && viewerId.equals(user._id));
  const profile = user.toPublicProfile();
  if (!canViewAccount(user, req.user)) {
    // Private account: identity and counts only.
    delete profile.lastActive;
    delete profile.isOnline;
    delete profile.note;
    delete profile.locationLabel;
    delete profile.interests;
  }

  res.status(200).json({
    success: true,
    user: profile,
    isFollowing: has(user.followers, viewerId),
    followsYou: has(user.following, viewerId),
    requested: has(user.followRequests, viewerId),
    isOwner,
    canViewFull: canViewAccount(user, req.user),
  });
});

exports.updateProfile = catchAsync(async (req, res, next) => {
  const allowedFields = ['displayName', 'bio', 'gender', 'birthday', 'locationLabel', 'interests'];
  const updates = {};
  allowedFields.forEach((field) => {
    if (req.body[field] !== undefined) updates[field] = req.body[field];
  });

  if (req.body.username !== undefined) {
    const username = String(req.body.username).trim().toLowerCase();
    if (username !== req.user.username) {
      if (!/^[a-z0-9._]{3,30}$/.test(username)) {
        return next(new ApiError(400, 'Username must be 3-30 letters, numbers, dots or underscores.'));
      }
      if (await User.exists({ username })) return next(new ApiError(409, 'That username is taken.'));
      updates.username = username;
    }
  }

  const user = await User.findByIdAndUpdate(req.user._id, updates, { new: true, runValidators: true });
  res.status(200).json({ success: true, user: await toAuthenticatedUser(user) });
});

const PRIVACY_FIELDS = ['accountPrivacy', 'locationSharing', 'locationVisibility', 'whoCanMessage', 'whoCanSeeStories'];

exports.updatePrivacySettings = catchAsync(async (req, res) => {
  const updates = {};
  PRIVACY_FIELDS.forEach((field) => {
    if (req.body[field] !== undefined) updates[`privacySettings.${field}`] = req.body[field];
  });

  const user = await User.findByIdAndUpdate(req.user._id, updates, { new: true, runValidators: true });
  res.status(200).json({ success: true, privacySettings: user.privacySettings });
});

exports.getPrivacySettings = catchAsync(async (req, res) => {
  const user = await User.findById(req.user._id).select('privacySettings');
  res.status(200).json({ success: true, privacySettings: user.privacySettings });
});

exports.updateNote = catchAsync(async (req, res, next) => {
  const text = req.body.text?.trim() || '';
  if (text.length > 60) return next(new ApiError(400, 'Notes cannot exceed 60 characters.'));

  const note = text ? { text, expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000) } : { text: '', expiresAt: null };
  const user = await User.findByIdAndUpdate(req.user._id, { note }, { new: true });
  res.status(200).json({ success: true, note: user.note });
});

function uploadImage(field) {
  return catchAsync(async (req, res, next) => {
    if (!req.file) return next(new ApiError(400, 'No file uploaded.'));
    const file = normalizeUploadedFile(req.file);
    if (!['image', 'gif'].includes(file.type)) return next(new ApiError(400, 'Choose a photo.'));

    const user = await User.findById(req.user._id);
    if (usingCloudinary && user[field]?.publicId) {
      await cloudinary.uploader.destroy(user[field].publicId).catch(() => {});
    }
    user[field] = { url: file.url, publicId: file.publicId };
    await user.save({ validateBeforeSave: false });

    res.status(200).json({ success: true, [field]: user[field] });
  });
}

exports.uploadAvatar = uploadImage('profilePicture');
exports.uploadCoverPhoto = uploadImage('coverPhoto');

// ---------------- FOLLOW ----------------
async function addFollower(follower, target) {
  await Promise.all([
    User.updateOne({ _id: target._id }, { $addToSet: { followers: follower._id }, $pull: { followRequests: follower._id } }),
    User.updateOne({ _id: follower._id }, { $addToSet: { following: target._id } }),
  ]);
}

exports.followUser = catchAsync(async (req, res, next) => {
  const targetId = req.params.userId;
  if (targetId === String(req.user._id)) return next(new ApiError(400, 'You cannot follow yourself.'));

  const target = await User.findById(targetId);
  if (!target) return next(new ApiError(404, 'User not found.'));
  if (has(target.followers, req.user._id)) return next(new ApiError(409, 'Already following this user.'));

  if (target.privacySettings.accountPrivacy === 'private') {
    if (!has(target.followRequests, req.user._id)) {
      await User.updateOne({ _id: target._id }, { $addToSet: { followRequests: req.user._id } });
      await createNotification({
        type: 'follow_request', actor: req.user, recipient: target,
        message: `${req.user.username} requested to follow you.`,
      });
    }
    return res.status(200).json({ success: true, requested: true, message: 'Follow request sent.' });
  }

  await addFollower(req.user, target);
  await createNotification({
    type: 'follow', actor: req.user, recipient: target,
    message: `${req.user.username} followed you.`,
  });

  res.status(200).json({ success: true, requested: false, message: `You are now following ${target.username}.` });
});

// Also cancels a pending follow request.
exports.unfollowUser = catchAsync(async (req, res, next) => {
  const target = await User.findById(req.params.userId);
  if (!target) return next(new ApiError(404, 'User not found.'));

  await Promise.all([
    User.updateOne({ _id: target._id }, { $pull: { followers: req.user._id, followRequests: req.user._id } }),
    User.updateOne({ _id: req.user._id }, { $pull: { following: target._id } }),
  ]);

  res.status(200).json({ success: true, message: `Unfollowed ${target.username}.` });
});

exports.removeFollower = catchAsync(async (req, res) => {
  await Promise.all([
    User.updateOne({ _id: req.user._id }, { $pull: { followers: req.params.userId } }),
    User.updateOne({ _id: req.params.userId }, { $pull: { following: req.user._id } }),
  ]);
  res.status(200).json({ success: true });
});

exports.getFollowRequests = catchAsync(async (req, res) => {
  const user = await User.findById(req.user._id).populate('followRequests', AUTHOR_FIELDS);
  res.status(200).json({ success: true, users: user.followRequests });
});

exports.acceptFollowRequest = catchAsync(async (req, res, next) => {
  if (!has(req.user.followRequests, req.params.userId)) return next(new ApiError(404, 'No such follow request.'));
  const follower = await User.findById(req.params.userId);
  if (!follower) return next(new ApiError(404, 'User not found.'));

  await addFollower(follower, req.user);
  await createNotification({
    type: 'follow_accept', actor: req.user, recipient: follower,
    message: `${req.user.username} accepted your follow request.`,
  });
  res.status(200).json({ success: true });
});

exports.declineFollowRequest = catchAsync(async (req, res) => {
  await User.updateOne({ _id: req.user._id }, { $pull: { followRequests: req.params.userId } });
  res.status(200).json({ success: true });
});

function connectionList(field) {
  return catchAsync(async (req, res, next) => {
    const user = await User.findOne({ username: req.params.username.toLowerCase() });
    if (!user) return next(new ApiError(404, 'User not found.'));
    if (!canViewAccount(user, req.user)) return next(new ApiError(403, 'This account is private.'));

    await user.populate(field, AUTHOR_FIELDS);
    const users = user[field].map((item) => ({
      ...item.toObject(),
      isFollowing: has(req.user.following, item._id),
    }));
    res.status(200).json({ success: true, [field]: users });
  });
}

exports.getFollowers = connectionList('followers');
exports.getFollowing = connectionList('following');

exports.searchUsers = catchAsync(async (req, res) => {
  const q = String(req.query.q || '').trim().slice(0, 50);
  if (!q) return res.status(200).json({ success: true, users: [] });

  const pattern = escapeRegex(q);
  const users = await User.find({
    isBanned: { $ne: true },
    $or: [
      { username: { $regex: pattern, $options: 'i' } },
      { displayName: { $regex: pattern, $options: 'i' } },
    ],
  })
    .limit(20)
    .select(`${AUTHOR_FIELDS} followersCount`);

  res.status(200).json({ success: true, users });
});

exports.getSuggestions = catchAsync(async (req, res) => {
  const following = req.user.following || [];
  const users = await User.aggregate([
    { $match: { _id: { $nin: [...following, req.user._id] }, isBanned: { $ne: true } } },
    {
      $addFields: {
        mutual: { $size: { $setIntersection: [{ $ifNull: ['$followers', []] }, following] } },
        popularity: { $size: { $ifNull: ['$followers', []] } },
      },
    },
    { $sort: { mutual: -1, popularity: -1, createdAt: -1 } },
    { $limit: 12 },
    { $project: { username: 1, displayName: 1, profilePicture: 1, isVerified: 1, mutual: 1, followRequests: 1 } },
  ]);

  res.status(200).json({
    success: true,
    users: users.map(({ followRequests, ...user }) => ({ ...user, requested: has(followRequests, req.user._id) })),
  });
});

exports.getMentionSuggestions = catchAsync(async (req, res) => {
  const query = escapeRegex(String(req.query.q || '').trim().slice(0, 30));
  const users = await User.find({
    _id: { $in: req.user.following || [] },
    ...(query ? {
      $or: [
        { username: { $regex: query, $options: 'i' } },
        { displayName: { $regex: query, $options: 'i' } },
      ],
    } : {}),
  })
    .sort({ username: 1 })
    .limit(8)
    .select(AUTHOR_FIELDS);

  res.status(200).json({ success: true, users });
});

// ---------------- LOCATION ----------------
const isSharing = (user) =>
  user.privacySettings?.locationSharing !== 'hidden' && user.privacySettings?.locationVisibility !== 'nobody';

// Does `owner` let `viewer` see where they are?
function sharesWith(owner, viewer) {
  if (!isSharing(owner)) return false;
  const visibility = owner.privacySettings.locationVisibility;
  if (visibility === 'everyone') return true;
  const viewerFollows = has(owner.followers, viewer._id);
  if (visibility === 'followers') return viewerFollows;
  if (visibility === 'friends') return viewerFollows && has(owner.following, viewer._id);
  return false;
}

const displayPosition = (user) =>
  user.privacySettings.locationSharing === 'approximate'
    ? approximate(user.location.coordinates)
    : user.location.coordinates;

const blockedBetween = (a, b) =>
  (a.messageConnections || []).some((c) => c.blocked && String(c.user) === String(b._id))
  || (b.messageConnections || []).some((c) => c.blocked && String(c.user) === String(a._id));

async function findAround(user, coordinates, maxMeters, freshMs) {
  return User.find({
    _id: { $ne: user._id },
    isBanned: { $ne: true },
    'privacySettings.locationSharing': { $ne: 'hidden' },
    'privacySettings.locationVisibility': { $ne: 'nobody' },
    'location.updatedAt': { $gte: new Date(Date.now() - freshMs) },
    location: { $near: { $geometry: { type: 'Point', coordinates }, $maxDistance: maxMeters } },
  }).limit(200);
}

// Tell people who are close (and who can see this user) that they're around.
async function alertNearby(mover) {
  if (!isSharing(mover)) return;
  const neighbours = await findAround(mover, mover.location.coordinates, ALERT_RADIUS_M + 1500, ALERT_FRESH_MS);
  const here = displayPosition(mover);
  const since = new Date(Date.now() - ALERT_COOLDOWN_MS);

  for (const other of neighbours) {
    if (!sharesWith(mover, other) || blockedBetween(mover, other)) continue;
    if (distanceMeters(here, other.location.coordinates) > ALERT_RADIUS_M) continue;

    const claimed = await User.updateOne(
      { _id: other._id, nearbyAlerts: { $not: { $elemMatch: { user: mover._id, at: { $gt: since } } } } },
      { $push: { nearbyAlerts: { $each: [{ user: mover._id, at: new Date() }], $slice: -50 } } }
    );
    if (claimed.modifiedCount) {
      await createNotification({
        type: 'nearby', actor: mover, recipient: other,
        message: `${mover.username} is nearby.`,
      });
    }
  }
}

exports.updateLocation = catchAsync(async (req, res, next) => {
  const { longitude, latitude, accuracy } = req.body;
  if (!isValidPosition(longitude, latitude)) {
    return next(new ApiError(400, 'A valid longitude and latitude are required.'));
  }

  const user = await User.findByIdAndUpdate(
    req.user._id,
    {
      location: {
        type: 'Point',
        coordinates: [longitude, latitude],
        accuracy: Number.isFinite(accuracy) ? Math.round(accuracy) : null,
        updatedAt: new Date(),
      },
    },
    { new: true }
  );

  // A very rough fix (IP-based) would announce people who aren't really close.
  if (!Number.isFinite(accuracy) || accuracy <= ALERT_RADIUS_M) {
    alertNearby(user).catch((err) => console.warn('Nearby alert failed:', err.message));
  }

  res.status(200).json({ success: true, location: user.location });
});

exports.getNearbyUsers = catchAsync(async (req, res, next) => {
  const radiusKm = Math.min(Math.max(Number(req.query.radiusKm) || 5, 0.5), 200);
  const user = req.user;

  if (!isValidPosition(...(user.location?.coordinates || []))) {
    return next(new ApiError(400, 'Your location is not set yet.'));
  }
  const origin = user.location.coordinates;

  // Search a little wider: approximate positions are snapped before filtering.
  const candidates = await findAround(user, origin, radiusKm * 1000 + 1500, NEARBY_FRESH_MS);

  const users = candidates
    .filter((candidate) => sharesWith(candidate, user) && !blockedBetween(user, candidate))
    .map((candidate) => {
      const coordinates = displayPosition(candidate);
      const isApproximate = candidate.privacySettings.locationSharing === 'approximate';
      return {
        _id: candidate._id,
        username: candidate.username,
        displayName: candidate.displayName,
        profilePicture: candidate.profilePicture,
        isVerified: candidate.isVerified,
        isOnline: candidate.toPublicProfile().isOnline,
        locationLabel: candidate.locationLabel,
        isFollowing: has(user.following, candidate._id),
        approximate: isApproximate,
        distanceMeters: Math.round(distanceMeters(origin, coordinates)),
        location: {
          coordinates,
          accuracy: isApproximate ? null : candidate.location.accuracy,
          updatedAt: candidate.location.updatedAt,
        },
      };
    })
    .filter((candidate) => candidate.distanceMeters <= radiusKm * 1000)
    .sort((a, b) => a.distanceMeters - b.distanceMeters)
    .slice(0, 100);

  res.status(200).json({ success: true, users });
});
