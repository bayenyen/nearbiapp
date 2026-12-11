const Story = require('../models/Story');
const ApiError = require('../utils/ApiError');
const catchAsync = require('../utils/catchAsync');
const { normalizeUploadedFile, cloudinary, usingCloudinary } = require('../utils/upload');
const { createNotification } = require('../utils/notifications');
const { AUTHOR_FIELDS, has } = require('../utils/posts');

const STORY_AUTHOR_FIELDS = `${AUTHOR_FIELDS} privacySettings followers`;

function canViewStory(story, viewer) {
  if (!story.author) return false;
  if (String(story.author._id) === String(viewer._id)) return true;
  const follows = has(story.author.followers, viewer._id);
  if (story.author.privacySettings?.accountPrivacy === 'private' && !follows) return false;
  const audience = story.author.privacySettings?.whoCanSeeStories || 'followers';
  if (audience === 'everyone') return true;
  if (audience === 'followers') return follows;
  return false;
}

// Never send follower lists, privacy settings or other people's views.
function presentStory(story, viewer) {
  const { author, viewers = [], likes = [], ...rest } = story.toObject();
  const own = String(author._id) === String(viewer._id);
  const { privacySettings, followers, ...publicAuthor } = author;
  return {
    ...rest,
    author: publicAuthor,
    seen: own || has(viewers, viewer._id),
    _liked: has(likes, viewer._id),
    ...(own ? { viewersCount: viewers.length, likesCount: likes.length } : {}),
  };
}

async function findViewableStory(storyId, viewer) {
  const story = await Story.findOne({ _id: storyId, expiresAt: { $gt: new Date() } })
    .populate('author', STORY_AUTHOR_FIELDS);
  if (!story) throw new ApiError(404, 'Story not found or expired.');
  if (!canViewStory(story, viewer)) throw new ApiError(403, 'You cannot view this story.');
  return story;
}

exports.getStories = catchAsync(async (req, res) => {
  const stories = await Story.find({ expiresAt: { $gt: new Date() } })
    .sort({ createdAt: 1 })
    .populate('author', STORY_AUTHOR_FIELDS);

  const visible = stories.filter((story) => canViewStory(story, req.user));
  res.status(200).json({ success: true, stories: visible.map((story) => presentStory(story, req.user)) });
});

exports.createStory = catchAsync(async (req, res, next) => {
  const text = req.body.text?.trim() || '';
  if (!text && !req.file) return next(new ApiError(400, 'Add text, an image, or a video to your story.'));
  if (text.length > 280) return next(new ApiError(400, 'Stories cannot exceed 280 characters.'));

  const uploaded = req.file ? normalizeUploadedFile(req.file) : null;
  if (uploaded && !['image', 'video', 'gif'].includes(uploaded.type)) {
    return next(new ApiError(400, 'Stories can only contain a photo or video.'));
  }
  const story = await Story.create({
    author: req.user._id,
    text,
    media: uploaded ? { url: uploaded.url, publicId: uploaded.publicId, type: uploaded.type } : undefined,
    expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
  });
  await story.populate('author', STORY_AUTHOR_FIELDS);
  res.status(201).json({ success: true, story: presentStory(story, req.user) });
});

exports.viewStory = catchAsync(async (req, res) => {
  const story = await findViewableStory(req.params.storyId, req.user);
  if (String(story.author._id) !== String(req.user._id)) {
    await Story.updateOne({ _id: story._id }, { $addToSet: { viewers: req.user._id } });
  }
  res.status(200).json({ success: true, story: presentStory(story, req.user) });
});

exports.getViewers = catchAsync(async (req, res, next) => {
  const story = await Story.findById(req.params.storyId).populate('viewers', AUTHOR_FIELDS);
  if (!story) return next(new ApiError(404, 'Story not found.'));
  if (!story.author.equals(req.user._id)) return next(new ApiError(403, 'Only you can see who viewed your story.'));
  res.status(200).json({
    success: true,
    users: story.viewers.map((user) => ({ ...user.toObject(), liked: has(story.likes, user._id) })),
  });
});

exports.toggleLike = catchAsync(async (req, res) => {
  const story = await findViewableStory(req.params.storyId, req.user);
  const liked = has(story.likes, req.user._id);
  await Story.updateOne(
    { _id: story._id },
    liked ? { $pull: { likes: req.user._id } } : { $addToSet: { likes: req.user._id } }
  );
  if (!liked) {
    await createNotification({
      type: 'story_like', actor: req.user, recipient: story.author,
      message: `${req.user.username} liked your story.`,
    });
  }
  res.status(200).json({ success: true, liked: !liked });
});

exports.deleteStory = catchAsync(async (req, res, next) => {
  const story = await Story.findById(req.params.storyId);
  if (!story) return next(new ApiError(404, 'Story not found.'));
  if (!story.author.equals(req.user._id)) return next(new ApiError(403, 'You can only delete your own stories.'));
  if (usingCloudinary && story.media?.publicId) {
    await cloudinary.uploader
      .destroy(story.media.publicId, { resource_type: story.media.type === 'video' ? 'video' : 'image' })
      .catch(() => {});
  }
  await story.deleteOne();
  res.status(200).json({ success: true });
});

exports.findViewableStory = findViewableStory;
