const Post = require('../models/Post');
const User = require('../models/User');
const ApiError = require('../utils/ApiError');
const catchAsync = require('../utils/catchAsync');
const { normalizeUploadedFile, cloudinary, usingCloudinary } = require('../utils/upload');
const { createNotification } = require('../utils/notifications');
const {
  AUTHOR_FIELDS,
  POST_POPULATE,
  hiddenAuthorIds,
  canViewAccount,
  findVisiblePost,
  presentPost,
  has,
} = require('../utils/posts');

function extractHashtags(caption = '') {
  const matches = caption.match(/#[\p{L}\p{N}_]+/gu) || [];
  return [...new Set(matches.map((h) => h.slice(1).toLowerCase()))];
}

async function extractMentions(caption = '') {
  const matches = caption.match(/@[\w.]+/g) || [];
  const usernames = [...new Set(matches.map((m) => m.slice(1).replace(/\.+$/, '').toLowerCase()))];
  if (!usernames.length) return [];
  const users = await User.find({ username: { $in: usernames } }).select('_id username');
  return users;
}

async function notifyMentions(users, actor, post, where) {
  await Promise.all(users.map((recipient) => createNotification({
    type: 'mention', actor, recipient, post: post._id,
    message: `${actor.username} mentioned you in a ${where}.`,
  })));
}

const pageParams = (req, fallback = 10) => {
  const page = Math.max(Number(req.query.page) || 1, 1);
  const limit = Math.min(Math.max(Number(req.query.limit) || fallback, 1), 50);
  return { page, limit, skip: (page - 1) * limit };
};

// Everything this viewer is allowed to browse.
async function browseFilter(req) {
  return {
    isArchived: false,
    isRemoved: false,
    author: { $nin: await hiddenAuthorIds(req.user) },
    hiddenBy: { $ne: req.user._id },
    notInterestedBy: { $ne: req.user._id },
  };
}

const present = (posts, viewer) => posts.map((post) => presentPost(post, viewer));

// ---------------- CREATE ----------------
exports.createPost = catchAsync(async (req, res, next) => {
  const { caption = '', locationLabel, longitude, latitude, postType } = req.body;

  if ((!req.files || req.files.length === 0) && !caption.trim()) {
    return next(new ApiError(400, 'A post needs media or a caption.'));
  }

  const media = (req.files || []).map((f) => {
    const n = normalizeUploadedFile(f);
    return { url: n.url, publicId: n.publicId, type: n.type };
  });
  if (media.some((m) => !['image', 'video', 'gif'].includes(m.type))) {
    return next(new ApiError(400, 'Posts can only contain photos and videos.'));
  }

  const mentioned = await extractMentions(caption);

  const post = await Post.create({
    author: req.user._id,
    caption,
    media,
    postType: postType === 'reel' && media.some((m) => m.type === 'video') ? 'reel' : 'post',
    hashtags: extractHashtags(caption),
    mentions: mentioned.map((u) => u._id),
    location:
      longitude !== undefined && latitude !== undefined && longitude !== '' && latitude !== ''
        ? { type: 'Point', coordinates: [Number(longitude), Number(latitude)], label: locationLabel || '' }
        : undefined,
  });

  await User.findByIdAndUpdate(req.user._id, { $inc: { postsCount: 1 } });
  await notifyMentions(mentioned, req.user, post, 'post');

  await post.populate(POST_POPULATE);
  res.status(201).json({ success: true, post: presentPost(post, req.user) });
});

// ---------------- FEEDS ----------------
async function listPosts(req, res, filter, { sort = { createdAt: -1 }, limit, skip = 0, extra = {} } = {}) {
  const posts = await Post.find(filter).sort(sort).skip(skip).limit(limit).populate(POST_POPULATE);
  res.status(200).json({ success: true, ...extra, count: posts.length, posts: present(posts, req.user) });
}

exports.getFeed = catchAsync(async (req, res) => {
  const { page, limit, skip } = pageParams(req);
  const filter = await browseFilter(req);
  if (req.query.scope === 'following') {
    filter.author = { ...filter.author, $in: [...(req.user.following || []), req.user._id] };
  }
  await listPosts(req, res, filter, { limit, skip, extra: { page } });
});

exports.getReels = catchAsync(async (req, res) => {
  const { page, limit, skip } = pageParams(req, 6);
  const filter = { ...(await browseFilter(req)), 'media.type': 'video' };
  await listPosts(req, res, filter, { limit, skip, extra: { page } });
});

exports.getByTag = catchAsync(async (req, res) => {
  const filter = { ...(await browseFilter(req)), hashtags: req.params.tag.toLowerCase() };
  await listPosts(req, res, filter, { limit: 60 });
});

exports.getTrending = catchAsync(async (req, res) => {
  const since = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
  const filter = await browseFilter(req);
  const ranked = await Post.aggregate([
    { $match: { ...filter, createdAt: { $gte: since } } },
    {
      $addFields: {
        score: {
          $add: [{ $size: '$likes' }, { $multiply: [{ $size: '$comments' }, 2] }, { $ifNull: ['$views', 0] }],
        },
      },
    },
    { $sort: { score: -1, createdAt: -1 } },
    { $limit: 45 },
  ]);
  await Post.populate(ranked, POST_POPULATE);
  res.status(200).json({ success: true, posts: present(ranked.filter((p) => p.author), req.user) });
});

// ---------------- SINGLE POST ----------------
exports.getPost = catchAsync(async (req, res) => {
  const post = await findVisiblePost(req.params.postId, req.user);
  await Post.updateOne({ _id: post._id }, { $inc: { views: 1 } });
  await post.populate(POST_POPULATE);
  res.status(200).json({ success: true, post: presentPost(post, req.user) });
});

// ---------------- UPDATE / DELETE ----------------
async function findOwnPost(req) {
  const post = await Post.findById(req.params.postId);
  if (!post) throw new ApiError(404, 'Post not found.');
  if (!post.author.equals(req.user._id)) throw new ApiError(403, 'You can only change your own posts.');
  return post;
}

exports.updatePost = catchAsync(async (req, res) => {
  const post = await findOwnPost(req);

  if (req.body.caption !== undefined) {
    const before = post.mentions.map(String);
    const mentioned = await extractMentions(String(req.body.caption));
    post.caption = String(req.body.caption);
    post.hashtags = extractHashtags(post.caption);
    post.mentions = mentioned.map((u) => u._id);
    post.isEdited = true;
    await post.save();
    await notifyMentions(mentioned.filter((u) => !before.includes(String(u._id))), req.user, post, 'post');
  }

  await post.populate(POST_POPULATE);
  res.status(200).json({ success: true, post: presentPost(post, req.user) });
});

exports.deletePost = catchAsync(async (req, res, next) => {
  const post = await Post.findById(req.params.postId);
  if (!post) return next(new ApiError(404, 'Post not found.'));
  if (!post.author.equals(req.user._id) && req.user.role === 'user') {
    return next(new ApiError(403, 'You can only delete your own posts.'));
  }

  if (usingCloudinary) {
    await Promise.all(
      post.media.filter((m) => m.publicId).map((m) =>
        cloudinary.uploader.destroy(m.publicId, { resource_type: m.type === 'video' ? 'video' : 'image' }).catch(() => {})
      )
    );
  }

  await post.deleteOne();
  await User.findByIdAndUpdate(post.author, { $inc: { postsCount: -1 } });

  res.status(200).json({ success: true, message: 'Post deleted.' });
});

exports.archivePost = catchAsync(async (req, res) => {
  const post = await findOwnPost(req);
  post.isArchived = !post.isArchived;
  await post.save();
  res.status(200).json({ success: true, isArchived: post.isArchived });
});

exports.pinPost = catchAsync(async (req, res) => {
  const post = await findOwnPost(req);
  post.isPinned = !post.isPinned;
  await post.save();
  res.status(200).json({ success: true, isPinned: post.isPinned });
});

// ---------------- ENGAGEMENT ----------------
exports.toggleLike = catchAsync(async (req, res) => {
  const post = await findVisiblePost(req.params.postId, req.user);
  const alreadyLiked = has(post.likes, req.user._id);

  const updated = await Post.findByIdAndUpdate(
    post._id,
    alreadyLiked ? { $pull: { likes: req.user._id } } : { $addToSet: { likes: req.user._id } },
    { new: true }
  );
  if (!alreadyLiked) {
    const recipient = await User.findById(post.author).select('username');
    await createNotification({
      type: 'like', actor: req.user, recipient, post: post._id,
      message: `${req.user.username} liked your post.`,
    });
  }

  res.status(200).json({ success: true, liked: !alreadyLiked, likesCount: updated.likes.length });
});

exports.getLikes = catchAsync(async (req, res) => {
  const post = await findVisiblePost(req.params.postId, req.user);
  await post.populate('likes', AUTHOR_FIELDS);
  res.status(200).json({
    success: true,
    users: post.likes.map((user) => ({ ...user.toObject(), isFollowing: has(req.user.following, user._id) })),
  });
});

async function respondWithPost(res, req, post, status = 200) {
  await post.populate(POST_POPULATE);
  res.status(status).json({ success: true, post: presentPost(post, req.user) });
}

exports.addComment = catchAsync(async (req, res, next) => {
  const text = req.body.text?.trim();
  if (!text) return next(new ApiError(400, 'Comment text is required.'));

  const post = await findVisiblePost(req.params.postId, req.user);
  post.comments.push({ user: req.user._id, text });
  await post.save();

  const recipient = await User.findById(post.author).select('username');
  await createNotification({
    type: 'comment', actor: req.user, recipient, post: post._id,
    message: `${req.user.username} commented: ${text.slice(0, 80)}`,
  });
  const mentioned = (await extractMentions(text)).filter((u) => !u._id.equals(post.author));
  await notifyMentions(mentioned, req.user, post, 'comment');

  await respondWithPost(res, req, post, 201);
});

exports.addReply = catchAsync(async (req, res, next) => {
  const text = req.body.text?.trim();
  if (!text) return next(new ApiError(400, 'Reply text is required.'));

  const post = await findVisiblePost(req.params.postId, req.user);
  const comment = post.comments.id(req.params.commentId);
  if (!comment) return next(new ApiError(404, 'Comment not found.'));

  comment.replies.push({ user: req.user._id, text });
  await post.save();

  const recipient = await User.findById(comment.user).select('username');
  await createNotification({
    type: 'reply', actor: req.user, recipient, post: post._id,
    message: `${req.user.username} replied to your comment.`,
  });

  await respondWithPost(res, req, post, 201);
});

function findCommentTarget(post, commentId, replyId) {
  const comment = post.comments.id(commentId);
  const target = replyId ? comment?.replies.id(replyId) : comment;
  if (!target) throw new ApiError(404, 'Comment not found.');
  return { comment, target };
}

exports.toggleCommentLike = catchAsync(async (req, res) => {
  const post = await findVisiblePost(req.params.postId, req.user);
  const { target } = findCommentTarget(post, req.params.commentId, req.params.replyId);

  if (has(target.likes, req.user._id)) target.likes.pull(req.user._id);
  else target.likes.push(req.user._id);
  await post.save();

  await respondWithPost(res, req, post);
});

exports.deleteComment = catchAsync(async (req, res, next) => {
  const post = await findVisiblePost(req.params.postId, req.user);
  const { comment, target } = findCommentTarget(post, req.params.commentId, req.params.replyId);

  if (!target.user.equals(req.user._id) && !post.author.equals(req.user._id)) {
    return next(new ApiError(403, 'You cannot delete this comment.'));
  }
  if (req.params.replyId) comment.replies.pull(target._id);
  else post.comments.pull(target._id);
  await post.save();

  await respondWithPost(res, req, post);
});

function toggleMembership(field, onChange) {
  return catchAsync(async (req, res) => {
    const post = await findVisiblePost(req.params.postId, req.user);
    const active = has(post[field], req.user._id);
    await Post.updateOne(
      { _id: post._id },
      active ? { $pull: { [field]: req.user._id } } : { $addToSet: { [field]: req.user._id } }
    );
    res.status(200).json(await onChange(post, !active));
  });
}

exports.toggleSave = toggleMembership('savedBy', async (post, saved) => ({ success: true, saved }));

exports.sharePost = catchAsync(async (req, res, next) => {
  const post = await findVisiblePost(req.params.postId, req.user);
  if (post.author.equals(req.user._id)) return next(new ApiError(403, 'You cannot repost your own post.'));

  const active = has(post.sharedBy, req.user._id);
  const updated = await Post.findByIdAndUpdate(
    post._id,
    active
      ? { $pull: { sharedBy: req.user._id }, $inc: { shares: -1 } }
      : { $addToSet: { sharedBy: req.user._id }, $inc: { shares: 1 } },
    { new: true }
  );
  res.status(200).json({ success: true, shares: Math.max(0, updated.shares), reposted: !active });
});

exports.reportPost = catchAsync(async (req, res) => {
  const { reason, details } = req.body;
  const post = await findVisiblePost(req.params.postId, req.user);

  post.reports.push({ user: req.user._id, reason, details });
  await post.save();

  res.status(200).json({ success: true, message: 'Post reported. Thank you.' });
});

function setViewerFlag(operator, field, message) {
  return catchAsync(async (req, res, next) => {
    const post = await Post.findByIdAndUpdate(req.params.postId, { [operator]: { [field]: req.user._id } });
    if (!post) return next(new ApiError(404, 'Post not found.'));
    res.status(200).json({ success: true, message });
  });
}

exports.hidePost = setViewerFlag('$addToSet', 'hiddenBy', 'Post hidden from your feed.');
exports.unhidePost = setViewerFlag('$pull', 'hiddenBy', 'Post restored to your feed.');
exports.notInterested = setViewerFlag('$addToSet', 'notInterestedBy', 'Got it, showing fewer posts like this.');
exports.interested = setViewerFlag('$pull', 'notInterestedBy', 'We’ll show you more posts like this.');

// ---------------- COLLECTIONS ----------------
exports.getSavedPosts = catchAsync(async (req, res) => {
  await listPosts(req, res, {
    savedBy: req.user._id,
    isRemoved: false,
    isArchived: false,
    author: { $nin: await hiddenAuthorIds(req.user) },
  }, { limit: 100 });
});

exports.getArchivedPosts = catchAsync(async (req, res) => {
  await listPosts(req, res, { author: req.user._id, isArchived: true, isRemoved: false }, { limit: 100 });
});

async function findViewableAccount(req) {
  const user = await User.findOne({ username: req.params.username.toLowerCase() });
  if (!user) throw new ApiError(404, 'User not found.');
  return { user, visible: canViewAccount(user, req.user) };
}

exports.getUserPosts = catchAsync(async (req, res) => {
  const { user, visible } = await findViewableAccount(req);
  if (!visible) return res.status(200).json({ success: true, private: true, posts: [] });
  await listPosts(req, res, { author: user._id, isArchived: false, isRemoved: false }, {
    sort: { isPinned: -1, createdAt: -1 },
    limit: 100,
  });
});

exports.getUserReposts = catchAsync(async (req, res) => {
  const { user, visible } = await findViewableAccount(req);
  if (!visible) return res.status(200).json({ success: true, private: true, posts: [] });
  await listPosts(req, res, {
    sharedBy: user._id,
    isArchived: false,
    isRemoved: false,
    author: { $nin: await hiddenAuthorIds(req.user) },
  }, { limit: 100 });
});

exports.getTaggedPosts = catchAsync(async (req, res) => {
  const { user, visible } = await findViewableAccount(req);
  if (!visible) return res.status(200).json({ success: true, private: true, posts: [] });
  await listPosts(req, res, {
    $or: [{ mentions: user._id }, { taggedUsers: user._id }],
    isArchived: false,
    isRemoved: false,
    author: { $nin: await hiddenAuthorIds(req.user) },
  }, { limit: 100 });
});
