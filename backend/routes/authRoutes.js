const express = require('express');
const { body } = require('express-validator');
const authController = require('../controllers/authController');
const validate = require('../middleware/validate');
const { protect } = require('../middleware/auth');
const { authLimiter, emailLimiter } = require('../middleware/security');

const router = express.Router();

const strongPassword = (field) =>
  body(field)
    .isLength({ min: 8 })
    .withMessage('Password must be at least 8 characters')
    .matches(/\d/)
    .withMessage('Password must contain a number');

const credential = body('credential').isString().notEmpty().withMessage('Google verification is required');
const challengeId = body('challengeId').isString().isLength({ min: 20, max: 100 }).withMessage('Start again to get a new code');
const code = body('code').isString().trim().matches(/^\d{4}$/).withMessage('Enter the 4-digit code');

router.get('/config', authController.getConfig);

router.post('/register/code', emailLimiter, [credential], validate, authController.signupCode);
router.post('/register/verify', authLimiter, [challengeId, code], validate, authController.signupVerify);
router.post(
  '/register',
  authLimiter,
  [
    body('username')
      .trim()
      .isLength({ min: 3, max: 30 })
      .withMessage('Username must be 3-30 characters')
      .matches(/^[a-zA-Z0-9._]+$/)
      .withMessage('Username can only contain letters, numbers, dots, underscores'),
    strongPassword('password'),
    body('birthday').isISO8601({ strict: true }).withMessage('Valid birth date required'),
    body('gender').isIn(['male', 'female', 'other', 'prefer_not_to_say']).withMessage('Valid gender required'),
    body('nationality').trim().isLength({ min: 2, max: 60 }).withMessage('Nationality is required'),
  ],
  validate,
  authController.register
);

router.post(
  '/login',
  authLimiter,
  [
    body('identifier').isString().notEmpty().withMessage('Email or username is required'),
    body('password').isString().notEmpty().withMessage('Password is required'),
  ],
  validate,
  authController.login
);
router.post('/login/verify', authLimiter, [challengeId, code], validate, authController.verifyLoginCode);

router.post('/code/resend', emailLimiter, [challengeId, body('purpose').isIn(['login', 'signup', 'password_reset'])], validate, authController.resendCode);
router.post('/my-code/resend', emailLimiter, protect, [challengeId, body('purpose').isIn(['google_link', 'password_change'])], validate, authController.resendMyCode);

router.post('/google', authLimiter, [credential], validate, authController.googleLogin);
router.post('/google/link', emailLimiter, protect, [credential], validate, authController.linkGoogle);
router.post('/google/link/verify', authLimiter, protect, [challengeId, code], validate, authController.verifyLinkGoogle);
router.post('/google/unlink', authLimiter, protect, authController.unlinkGoogle);

router.post('/logout', protect, authController.logout);
router.post('/refresh', authController.refresh);

router.post('/forgot-password', emailLimiter, [body('email').isEmail().withMessage('Enter a valid email address')], validate, authController.forgotPassword);
router.post('/forgot-password/verify', authLimiter, [challengeId, code], validate, authController.forgotPasswordVerify);
router.post('/reset-password', authLimiter, [body('token').notEmpty(), strongPassword('newPassword')], validate, authController.resetPassword);

router.post(
  '/change-password',
  authLimiter,
  protect,
  [body('currentPassword').notEmpty(), strongPassword('newPassword')],
  validate,
  authController.changePassword
);

router.post('/verify-email', [body('token').notEmpty()], validate, authController.verifyEmail);
router.post('/resend-verification', emailLimiter, protect, authController.resendVerification);

router.get('/me', protect, authController.getMe);

module.exports = router;
