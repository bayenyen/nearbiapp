const express = require('express');
const { protect } = require('../middleware/auth');
const { upload } = require('../utils/upload');
const { uploadLimiter } = require('../middleware/security');
const storyController = require('../controllers/storyController');

const router = express.Router();
router.use(protect);
router.get('/', storyController.getStories);
router.post('/', uploadLimiter, upload.single('media'), storyController.createStory);
router.get('/:storyId', storyController.viewStory);
router.get('/:storyId/viewers', storyController.getViewers);
router.post('/:storyId/like', storyController.toggleLike);
router.delete('/:storyId', storyController.deleteStory);

module.exports = router;
