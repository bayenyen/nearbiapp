const express = require('express');
const { body } = require('express-validator');
const postController = require('../controllers/postController');
const { protect } = require('../middleware/auth');
const { upload } = require('../utils/upload');
const { uploadLimiter } = require('../middleware/security');
const validate = require('../middleware/validate');

const router = express.Router();

router.use(protect); // every post route requires auth in this scaffold

const textRule = [body('text').trim().isLength({ min: 1, max: 500 }).withMessage('Write up to 500 characters')];

router.get('/feed', postController.getFeed);
router.get('/reels', postController.getReels);
router.get('/trending', postController.getTrending);
router.get('/saved', postController.getSavedPosts);
router.get('/archived', postController.getArchivedPosts);
router.get('/tag/:tag', postController.getByTag);
router.get('/user/:username', postController.getUserPosts);
router.get('/user/:username/reposts', postController.getUserReposts);
router.get('/user/:username/tagged', postController.getTaggedPosts);

router.post('/', uploadLimiter, upload.array('media', 12), postController.createPost);

router.get('/:postId', postController.getPost);
router.patch('/:postId', postController.updatePost);
router.delete('/:postId', postController.deletePost);
router.patch('/:postId/archive', postController.archivePost);
router.patch('/:postId/pin', postController.pinPost);

router.get('/:postId/likes', postController.getLikes);
router.post('/:postId/like', postController.toggleLike);
router.post('/:postId/save', postController.toggleSave);
router.post('/:postId/share', postController.sharePost);
router.post('/:postId/hide', postController.hidePost);
router.post('/:postId/unhide', postController.unhidePost);
router.post('/:postId/not-interested', postController.notInterested);
router.post('/:postId/interested', postController.interested);

router.post('/:postId/comments', textRule, validate, postController.addComment);
router.post('/:postId/comments/:commentId/replies', textRule, validate, postController.addReply);
router.post('/:postId/comments/:commentId/like', postController.toggleCommentLike);
router.post('/:postId/comments/:commentId/replies/:replyId/like', postController.toggleCommentLike);
router.delete('/:postId/comments/:commentId', postController.deleteComment);
router.delete('/:postId/comments/:commentId/replies/:replyId', postController.deleteComment);

router.post(
  '/:postId/report',
  [
    body('reason')
      .isIn(['spam', 'nudity', 'violence', 'hate_speech', 'misinformation', 'other'])
      .withMessage('Invalid report reason'),
  ],
  validate,
  postController.reportPost
);

module.exports = router;
