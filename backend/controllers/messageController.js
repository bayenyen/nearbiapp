const Message = require('../models/Message');
const User = require('../models/User');
const ApiError = require('../utils/ApiError');
const catchAsync = require('../utils/catchAsync');
const { sendPush } = require('../utils/push');
const { normalizeUploadedFile } = require('../utils/upload');
const { AUTHOR_FIELDS, findVisiblePost, hiddenAuthorIds, has } = require('../utils/posts');
const { findViewableStory } = require('./storyController');

const participantFields = 'username displayName profilePicture isOnline lastActive privacySettings followers following messageConnections';
const followingFields = 'username displayName profilePicture isOnline lastActive note';

const isActive = (user) => Boolean(user.isOnline && user.lastActive && Date.now() - new Date(user.lastActive).getTime() < 2 * 60 * 1000);

// The client only needs identity and presence, not the other person's settings.
function presentParticipant(user) {
  return {
    _id: user._id,
    username: user.username,
    displayName: user.displayName,
    profilePicture: user.profilePicture,
    lastActive: user.lastActive,
    isOnline: isActive(user),
  };
}

function canMessage(sender, recipient) {
  const policy = recipient.privacySettings?.whoCanMessage || 'everyone';
  return policy === 'everyone' || (policy === 'followers' && has(recipient.followers, sender._id));
}

function connectionFor(user, participantId) {
  return (user.messageConnections || []).find((connection) => String(connection.user) === String(participantId));
}

const MEDIA_LABELS = { audio: 'Voice message', image: 'Photo', video: 'Video', gif: 'GIF', file: 'Attachment' };

function previewOf(message) {
  if (message.sharedPost) return message.text || 'Shared a post';
  if (message.storyReply?.story) return `Replied to a story: ${message.text}`;
  return message.text || MEDIA_LABELS[message.media?.type] || '';
}

exports.getConversations = catchAsync(async (req, res) => {
  const userId = req.user._id;
  const messages = await Message.find({ $or: [{ sender: userId }, { receiver: userId }] })
    .sort({ createdAt: -1 })
    .populate('sender receiver', participantFields);

  const byParticipant = new Map();
  messages.forEach((message) => {
    if (!message.sender || !message.receiver) return; // deleted account
    const participant = message.sender._id.equals(userId) ? message.receiver : message.sender;
    const id = String(participant._id);
    const settings = connectionFor(req.user, participant._id);
    const status = settings?.spam ? 'spam' : (message.receiver._id.equals(userId) ? message.status : 'inbox');

    let thread = byParticipant.get(id);
    if (!thread) {
      thread = {
        id,
        participant: presentParticipant(participant),
        preview: previewOf(message),
        unread: 0,
        updatedAt: message.createdAt,
        status,
        blocked: Boolean(settings?.blocked),
        nickname: settings?.nickname || '',
      };
      byParticipant.set(id, thread);
    } else if (message.sender._id.equals(userId)) {
      // Sending a reply accepts a request, so an old incoming request must not
      // keep the whole thread trapped in the Requests folder.
      thread.status = settings?.spam ? 'spam' : 'inbox';
    }

    if (message.receiver._id.equals(userId) && !message.readAt) thread.unread += 1;
  });

  const following = await User.find({ _id: { $in: req.user.following || [] } })
    .select(followingFields)
    .sort({ username: 1 });
  const now = new Date();
  const followingUsers = following.map((user) => ({
    id: String(user._id),
    username: user.username,
    displayName: user.displayName,
    profilePicture: user.profilePicture,
    isOnline: isActive(user),
    lastActive: user.lastActive,
    note: user.note?.expiresAt && user.note.expiresAt > now ? user.note.text : '',
  }));

  res.status(200).json({ success: true, conversations: [...byParticipant.values()], following: followingUsers });
});

// Hides shared posts the reader isn't allowed to open.
async function presentMessages(messages, viewer) {
  const hidden = (await hiddenAuthorIds(viewer)).map(String);
  return messages.map((message) => {
    const data = message.toObject();
    if (data.sharedPost !== undefined) {
      const post = data.sharedPost;
      const visible = post?.author && !post.isRemoved && !post.isArchived && !hidden.includes(String(post.author._id));
      data.sharedPost = visible
        ? { _id: post._id, caption: post.caption, media: post.media?.slice(0, 1), author: post.author }
        : { unavailable: true };
    }
    if (!data.storyReply?.story) delete data.storyReply;
    return data;
  });
}

const SHARED_POST_POPULATE = {
  path: 'sharedPost',
  select: 'caption media author isRemoved isArchived',
  populate: { path: 'author', select: AUTHOR_FIELDS },
};

exports.getConversation = catchAsync(async (req, res, next) => {
  if (String(req.user._id) === req.params.userId) return next(new ApiError(400, 'You cannot start a conversation with yourself.'));
  const participant = await User.findById(req.params.userId).select(participantFields);
  if (!participant) return next(new ApiError(404, 'User not found.'));

  const filter = { $or: [{ sender: req.user._id, receiver: participant._id }, { sender: participant._id, receiver: req.user._id }] };
  await Message.updateMany({ sender: participant._id, receiver: req.user._id, readAt: null }, { $set: { readAt: new Date() } });
  const messages = await Message.find(filter).sort({ createdAt: -1 }).limit(300).populate(SHARED_POST_POPULATE);
  const connection = connectionFor(req.user, participant._id);

  res.status(200).json({
    success: true,
    participant: presentParticipant(participant),
    messages: await presentMessages(messages.reverse(), req.user),
    connection: connection || {},
  });
});

exports.sendMessage = catchAsync(async (req, res, next) => {
  const text = req.body.text?.trim() || '';
  const { postId, storyId } = req.body;
  if (!text && !req.file && !postId) return next(new ApiError(400, 'Add a message or an image/video.'));
  if (text.length > 2000) return next(new ApiError(400, 'Messages cannot exceed 2,000 characters.'));
  if (String(req.user._id) === req.params.userId) return next(new ApiError(400, 'You cannot message yourself.'));

  const recipient = await User.findById(req.params.userId).select(participantFields);
  if (!recipient) return next(new ApiError(404, 'User not found.'));
  if (!canMessage(req.user, recipient)) return next(new ApiError(403, 'This user is not accepting messages from you.'));
  if (connectionFor(recipient, req.user._id)?.blocked) return next(new ApiError(403, 'This user has blocked you.'));

  const sharedPost = postId ? (await findVisiblePost(postId, req.user))._id : undefined;
  let storyReply;
  if (storyId) {
    const story = await findViewableStory(storyId, req.user);
    if (!story.author._id.equals(recipient._id)) return next(new ApiError(400, 'That story belongs to someone else.'));
    storyReply = { story: story._id, mediaUrl: story.media?.url, mediaType: story.media?.type, text: story.text };
  }

  const thread = {
    $or: [
      { sender: req.user._id, receiver: recipient._id },
      { sender: recipient._id, receiver: req.user._id },
    ],
  };
  const existingThread = await Message.exists(thread);
  const status = existingThread || has(recipient.following, req.user._id) ? 'inbox' : 'request';
  if (existingThread) await Message.updateMany({ ...thread, status: 'request' }, { $set: { status: 'inbox' } });

  const uploaded = req.file ? normalizeUploadedFile(req.file) : null;
  const message = await Message.create({
    sender: req.user._id,
    receiver: recipient._id,
    text,
    status,
    sharedPost,
    storyReply,
    media: uploaded ? { url: uploaded.url, publicId: uploaded.publicId, type: uploaded.type } : undefined,
  });

  if (status === 'inbox') {
    sendPush(recipient._id, {
      title: req.user.username,
      body: previewOf(message).slice(0, 140),
      url: `/messages?user=${req.user._id}`,
      tag: `message-${req.user._id}`,
    });
  }

  await message.populate(SHARED_POST_POPULATE);
  const [presented] = await presentMessages([message], req.user);
  res.status(201).json({ success: true, message: presented });
});

exports.toggleMessageLike = catchAsync(async (req, res, next) => {
  const message = await Message.findOne({
    _id: req.params.messageId,
    $or: [{ sender: req.user._id }, { receiver: req.user._id }],
  });
  if (!message) return next(new ApiError(404, 'Message not found.'));
  const liked = has(message.likedBy, req.user._id);
  await Message.updateOne(
    { _id: message._id },
    liked ? { $pull: { likedBy: req.user._id } } : { $addToSet: { likedBy: req.user._id } }
  );
  res.status(200).json({ success: true, liked: !liked });
});

exports.unsendMessage = catchAsync(async (req, res, next) => {
  const result = await Message.deleteOne({ _id: req.params.messageId, sender: req.user._id });
  if (!result.deletedCount) return next(new ApiError(404, 'Message not found.'));
  res.status(200).json({ success: true });
});

exports.updateConnection = catchAsync(async (req, res, next) => {
  const participant = await User.findById(req.params.userId).select('_id');
  if (!participant) return next(new ApiError(404, 'User not found.'));
  if (String(participant._id) === String(req.user._id)) return next(new ApiError(400, 'You cannot update settings for yourself.'));

  let connection = connectionFor(req.user, participant._id);
  if (!connection) {
    req.user.messageConnections.push({ user: participant._id });
    connection = req.user.messageConnections[req.user.messageConnections.length - 1];
  }
  if (typeof req.body.nickname === 'string') connection.nickname = req.body.nickname.trim().slice(0, 50);
  if (typeof req.body.blocked === 'boolean') connection.blocked = req.body.blocked;
  if (typeof req.body.spam === 'boolean') connection.spam = req.body.spam;
  await req.user.save({ validateBeforeSave: false });
  res.status(200).json({ success: true, connection });
});

exports.reportConversation = catchAsync(async (req, res, next) => {
  const participant = await User.findById(req.params.userId).select('_id username');
  if (!participant) return next(new ApiError(404, 'User not found.'));
  let connection = connectionFor(req.user, participant._id);
  if (!connection) {
    req.user.messageConnections.push({ user: participant._id, spam: true });
    connection = req.user.messageConnections[req.user.messageConnections.length - 1];
  } else {
    connection.spam = true;
  }
  await req.user.save({ validateBeforeSave: false });
  res.status(200).json({ success: true, message: 'Conversation reported and moved to spam.', connection });
});

exports.markRead = catchAsync(async (req, res) => {
  await Message.updateMany({ sender: req.params.conversationId, receiver: req.user._id, readAt: null }, { $set: { readAt: new Date() } });
  res.status(200).json({ success: true });
});
