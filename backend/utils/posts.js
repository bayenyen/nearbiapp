/** Shared rules for who may see a post, and what the client receives. */
const Post = require('../models/Post');
const User = require('../models/User');
const ApiError = require('./ApiError');

const AUTHOR_FIELDS = 'username displayName profilePicture isVerified';

const POST_POPULATE = [
  { path: 'author', select: AUTHOR_FIELDS },
  { path: 'mentions', select: 'username' },
  { path: 'comments.user', select: AUTHOR_FIELDS },
  { path: 'comments.replies.user', select: AUTHOR_FIELDS },
];

const has = (list, id) => (list || []).some((item) => String(item) === String(id));

// Private accounts the viewer does not follow.
function hiddenAuthorIds(viewer) {
  return User.find({
    'privacySettings.accountPrivacy': 'private',
    _id: { $ne: viewer._id },
    followers: { $ne: viewer._id },
  }).distinct('_id');
}

function canViewAccount(author, viewer) {
  if (viewer && String(author._id) === String(viewer._id)) return true;
  if (author.privacySettings?.accountPrivacy !== 'private') return true;
  return Boolean(viewer && has(author.followers, viewer._id));
}

async function findVisiblePost(postId, viewer) {
  const post = await Post.findById(postId);
  if (!post || post.isRemoved) throw new ApiError(404, 'Post not found.');
  if (String(post.author) === String(viewer._id)) return post;
  if (post.isArchived) throw new ApiError(404, 'Post not found.');
  const author = await User.findById(post.author).select('privacySettings followers');
  if (!author || !canViewAccount(author, viewer)) throw new ApiError(403, 'This account is private.');
  return post;
}

function presentReaction(item, viewerId) {
  const { likes = [], ...rest } = item;
  return { ...rest, likesCount: likes.length, _liked: has(likes, viewerId) };
}

// Removes who-reported / who-hid / who-saved lists before anything leaves the API.
function presentPost(post, viewer) {
  const data = post.toObject ? post.toObject() : { ...post };
  const viewerId = viewer._id;
  const { likes = [], savedBy = [], sharedBy = [], reports, hiddenBy, notInterestedBy, comments = [], ...rest } = data;
  return {
    ...rest,
    likesCount: likes.length,
    commentsCount: comments.length + comments.reduce((sum, c) => sum + (c.replies?.length || 0), 0),
    _liked: has(likes, viewerId),
    _saved: has(savedBy, viewerId),
    _reposted: has(sharedBy, viewerId),
    comments: comments.map((comment) => ({
      ...presentReaction(comment, viewerId),
      replies: (comment.replies || []).map((reply) => presentReaction(reply, viewerId)),
    })),
  };
}

module.exports = { AUTHOR_FIELDS, POST_POPULATE, hiddenAuthorIds, canViewAccount, findVisiblePost, presentPost, has };
