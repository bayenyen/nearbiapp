const crypto = require('crypto');
const User = require('../models/User');
const ApiError = require('../utils/ApiError');
const catchAsync = require('../utils/catchAsync');
const {
  generateAccessToken,
  generateRefreshToken,
  verifyRefreshToken,
  setAuthCookies,
  clearAuthCookies,
  msFromExpiryString,
} = require('../utils/tokens');
const { sendEmail, sendVerificationEmail, layout, emailAvailable } = require('../utils/email');
const codes = require('../utils/emailCodes');
const { verifyGoogleCredential, isGoogleEnabled, googleClientId, emailCandidates } = require('../utils/google');
const { getVapidKeys } = require('../utils/push');

const MAX_LOGIN_ATTEMPTS = 5;
const LOCK_TIME = 15 * 60 * 1000; // 15 minutes
const MIN_AGE = 13;

// Fields hidden by default that a session response or update needs. Selecting
// refreshTokens.token matters: saving the array without it wipes other devices.
const SESSION_FIELDS = '+password +loginAttempts +lockUntil +googleId +googleEmail +refreshTokens.token';

function ageFromBirthday(birthday) {
  const today = new Date();
  const date = new Date(birthday);
  let age = today.getUTCFullYear() - date.getUTCFullYear();
  const hasHadBirthday = today.getUTCMonth() > date.getUTCMonth()
    || (today.getUTCMonth() === date.getUTCMonth() && today.getUTCDate() >= date.getUTCDate());
  if (!hasHadBirthday) age -= 1;
  return age;
}

// Private details are only included in responses for the signed-in account.
async function toAuthenticatedUser(user) {
  const account = await User.findById(user._id).select('+googleId +googleEmail');
  return {
    ...account.toPublicProfile(),
    email: account.email,
    googleLinked: Boolean(account.googleId),
    googleEmail: account.googleEmail || '',
    followRequestCount: account.followRequests?.length || 0,
  };
}

async function issueSession(user, req, res, statusCode, extra = {}) {
  const accessToken = generateAccessToken(user._id, user.role);
  const refreshToken = generateRefreshToken(user._id);

  const now = new Date();
  await User.updateOne({ _id: user._id }, { $pull: { refreshTokens: { expiresAt: { $lte: now } } } });
  await User.updateOne(
    { _id: user._id },
    {
      $push: {
        refreshTokens: {
          $each: [{
            token: refreshToken,
            device: req.headers['user-agent'] || 'unknown',
            createdAt: now,
            expiresAt: new Date(now.getTime() + msFromExpiryString(process.env.JWT_REFRESH_EXPIRES)),
          }],
          $slice: -20,
        },
      },
      $set: { isOnline: true, lastActive: now, loginAttempts: 0 },
      $unset: { lockUntil: 1 },
    }
  );

  setAuthCookies(res, accessToken, refreshToken);

  res.status(statusCode).json({
    success: true,
    accessToken,
    refreshToken,
    user: await toAuthenticatedUser(user),
    ...extra,
  });
}

const trust = (user, req) => codes.trustDevice(user._id, req.headers['user-agent']);

// ---------------- PUBLIC CONFIG ----------------
exports.getConfig = catchAsync(async (req, res) => {
  const { publicKey } = await getVapidKeys();
  res.status(200).json({
    success: true,
    googleClientId: googleClientId(),
    vapidPublicKey: publicKey,
    emailCodes: emailAvailable(),
  });
});

// ---------------- SIGN-UP: confirm the Google account first ----------------
exports.signupCode = catchAsync(async (req, res, next) => {
  const google = await verifyGoogleCredential(req.body.credential);
  const taken = await User.exists({
    $or: [{ googleId: google.googleId }, { email: { $in: emailCandidates(google.email) } }],
  });
  if (taken) return next(new ApiError(409, 'An account already uses this email. Log in or reset your password instead.'));

  const challenge = await codes.sendCode({ purpose: 'signup', email: google.email, googleSub: google.googleId });
  res.status(200).json({ success: true, ...challenge });
});

exports.signupVerify = catchAsync(async (req, res) => {
  const doc = await codes.checkCode({ challengeId: req.body.challengeId, code: req.body.code, purpose: 'signup' });
  res.status(200).json({ success: true, signupToken: await codes.issueProof(doc), email: doc.email });
});

// ---------------- REGISTER ----------------
exports.register = catchAsync(async (req, res, next) => {
  const { username, password, displayName, birthday, gender, nationality, credential, signupToken } = req.body;

  // When Google is configured, a confirmed Google account is mandatory and its
  // address becomes the account email.
  let google = null;
  let proof = null;
  if (isGoogleEnabled()) {
    if (emailAvailable()) {
      if (!signupToken) return next(new ApiError(400, 'Confirm your Google account with the emailed code first.'));
      proof = await codes.findProof(signupToken);
      if (!proof) return next(new ApiError(400, 'Your Google confirmation has expired. Please link Google again.'));
      // The picture and name are a bonus; an expired credential just means none.
      const profile = credential ? await verifyGoogleCredential(credential).catch(() => null) : null;
      const same = profile?.googleId === proof.googleSub;
      google = { googleId: proof.googleSub, email: proof.email, name: same ? profile.name : '', picture: same ? profile.picture : '' };
    } else {
      if (!credential) return next(new ApiError(400, 'Link your Google account to create an account.'));
      google = await verifyGoogleCredential(credential);
    }
  }

  const email = google ? google.email : String(req.body.email || '').trim().toLowerCase();
  if (!/^\S+@\S+\.\S+$/.test(email)) return next(new ApiError(400, 'Valid email required.'));

  const existing = await User.findOne({
    $or: [
      { email: { $in: emailCandidates(email) } },
      { username: username.toLowerCase() },
      ...(google ? [{ googleId: google.googleId }] : []),
    ],
  });
  if (existing) {
    const message = existing.username === username.toLowerCase()
      ? 'That username is taken.'
      : 'An account already uses this email. Log in or reset your password instead.';
    return next(new ApiError(409, message));
  }

  const age = ageFromBirthday(birthday);
  if (age < MIN_AGE || age > 120) return next(new ApiError(400, `You must be at least ${MIN_AGE} years old to join.`));

  const user = await User.create({
    username: username.toLowerCase(),
    email,
    password,
    displayName: displayName || google?.name?.slice(0, 50) || username,
    birthday: new Date(birthday),
    gender,
    nationality: String(nationality || '').trim(),
    ...(google
      ? {
          googleId: google.googleId,
          googleEmail: google.email,
          isEmailVerified: true,
          profilePicture: { url: google.picture, publicId: '' },
        }
      : {}),
  });

  if (proof) await codes.spendProof(proof);
  // This browser just proved the Google account, so it needs no code next time.
  await issueSession(user, req, res, 201, google ? { trustedDevice: await trust(user, req) } : {});
});

// ---------------- LOGIN ----------------
exports.login = catchAsync(async (req, res, next) => {
  const identifier = String(req.body.identifier).trim().toLowerCase();
  const { password, trustedDevices } = req.body;

  const user = await User.findOne({
    $or: [{ email: { $in: emailCandidates(identifier) } }, { username: identifier }],
  }).select(SESSION_FIELDS);

  if (!user) return next(new ApiError(401, 'Invalid credentials.'));

  if (user.isLocked()) {
    return next(new ApiError(423, 'Account temporarily locked due to too many failed attempts. Try again later.'));
  }

  if (user.isBanned) return next(new ApiError(403, 'This account has been banned.'));

  const isMatch = await user.comparePassword(password);
  if (!isMatch) {
    const attempts = (user.loginAttempts || 0) + 1;
    await User.updateOne(
      { _id: user._id },
      { $set: { loginAttempts: attempts, ...(attempts >= MAX_LOGIN_ATTEMPTS ? { lockUntil: new Date(Date.now() + LOCK_TIME) } : {}) } }
    );
    return next(new ApiError(401, 'Invalid credentials.'));
  }

  // A linked account on a browser it hasn't used before confirms with a code.
  if (user.googleId && emailAvailable() && !(await codes.isTrustedDevice(user._id, trustedDevices))) {
    await User.updateOne({ _id: user._id }, { $set: { loginAttempts: 0 }, $unset: { lockUntil: 1 } });
    const challenge = await codes.sendCode({ purpose: 'login', userId: user._id, email: user.googleEmail || user.email });
    return res.status(200).json({ success: true, ...challenge });
  }

  await issueSession(user, req, res, 200);
});

exports.verifyLoginCode = catchAsync(async (req, res, next) => {
  const doc = await codes.checkCode({ challengeId: req.body.challengeId, code: req.body.code, purpose: 'login' });
  const user = await User.findById(doc.userId).select(SESSION_FIELDS);
  if (!user) return next(new ApiError(401, 'Invalid credentials.'));
  if (user.isBanned) return next(new ApiError(403, 'This account has been banned.'));
  await issueSession(user, req, res, 200, { trustedDevice: await trust(user, req) });
});

// ---------------- CONTINUE WITH GOOGLE ----------------
exports.googleLogin = catchAsync(async (req, res, next) => {
  const google = await verifyGoogleCredential(req.body.credential);

  const user = await User.findOne({ googleId: google.googleId }).select(SESSION_FIELDS);
  if (!user) {
    if (await User.exists({ email: { $in: emailCandidates(google.email) } })) {
      return next(new ApiError(409, 'An account uses this email but is not linked to Google yet. Log in with your password and link it in Settings, or use "Forgot password".'));
    }
    return res.status(200).json({ success: true, needsSignup: true, profile: { email: google.email, name: google.name } });
  }
  if (user.isBanned) return next(new ApiError(403, 'This account has been banned.'));
  if (user.googleEmail !== google.email) {
    await User.updateOne({ _id: user._id }, { $set: { googleEmail: google.email } });
  }

  // Every Google sign-in is confirmed with a code, also on a remembered browser.
  if (emailAvailable()) {
    const challenge = await codes.sendCode({ purpose: 'login', userId: user._id, email: google.email });
    return res.status(200).json({ success: true, ...challenge });
  }
  await issueSession(user, req, res, 200);
});

// Sends another code for a request made while signed out.
exports.resendCode = catchAsync(async (req, res) => {
  const { challengeId, purpose } = req.body;
  try {
    const challenge = await codes.resendCode({ challengeId, purpose });
    return res.status(200).json({ success: true, ...(purpose === 'password_reset' ? {} : challenge) });
  } catch (err) {
    // Unknown reset requests answer like real ones, so addresses can't be probed.
    if (purpose !== 'password_reset' || err.statusCode !== 400) throw err;
    return res.status(200).json({ success: true });
  }
});

exports.resendMyCode = catchAsync(async (req, res) => {
  const { challengeId, purpose } = req.body;
  const challenge = await codes.resendCode({ challengeId, purpose, userId: req.user._id });
  res.status(200).json({ success: true, ...challenge });
});

// ---------------- LINK / UNLINK GOOGLE ----------------
async function checkLinkable(user, googleId) {
  const account = await User.findById(user._id).select('+googleId');
  if (account.googleId && account.googleId !== googleId) throw new ApiError(409, 'Unlink your current Google account first.');
  if (await User.exists({ googleId, _id: { $ne: user._id } })) {
    throw new ApiError(409, 'That Google account is already linked to another nearbi account.');
  }
}

async function saveLink(user, googleId, googleEmail) {
  const sameMailbox = emailCandidates(googleEmail).includes(user.email);
  await User.updateOne(
    { _id: user._id },
    { $set: { googleId, googleEmail, ...(sameMailbox ? { isEmailVerified: true } : {}) } }
  );
}

exports.linkGoogle = catchAsync(async (req, res) => {
  const google = await verifyGoogleCredential(req.body.credential);
  await checkLinkable(req.user, google.googleId);

  if (emailAvailable()) {
    const challenge = await codes.sendCode({ purpose: 'google_link', userId: req.user._id, email: google.email, googleSub: google.googleId });
    return res.status(200).json({ success: true, ...challenge });
  }
  await saveLink(req.user, google.googleId, google.email);
  res.status(200).json({ success: true, message: 'Google account linked.', user: await toAuthenticatedUser(req.user) });
});

exports.verifyLinkGoogle = catchAsync(async (req, res) => {
  const doc = await codes.checkCode({ challengeId: req.body.challengeId, code: req.body.code, purpose: 'google_link', userId: req.user._id });
  await checkLinkable(req.user, doc.googleSub);
  await saveLink(req.user, doc.googleSub, doc.email);
  res.status(200).json({
    success: true,
    message: 'Google account linked.',
    user: await toAuthenticatedUser(req.user),
    trustedDevice: await trust(req.user, req),
  });
});

exports.unlinkGoogle = catchAsync(async (req, res, next) => {
  const user = await User.findById(req.user._id).select('+password +googleEmail');
  if (!(await user.comparePassword(String(req.body.password || '')))) {
    return next(new ApiError(400, 'Password is incorrect.'));
  }
  await User.updateOne({ _id: user._id }, { $unset: { googleId: 1, googleEmail: 1 } });
  await codes.forgetDevices(user._id);

  // Tell the old address, in case this wasn't the owner.
  if (user.googleEmail) {
    const text = `This Google account was unlinked from the nearbi account @${user.username}. If you didn't do this, change your password.`;
    sendEmail({ to: user.googleEmail, subject: 'Google account unlinked from nearbi', text, html: layout({ heading: 'Google account unlinked', intro: text }) })
      .catch((err) => console.warn('Unlink notice not sent:', err.message));
  }
  res.status(200).json({ success: true, message: 'Google account unlinked.', user: await toAuthenticatedUser(user) });
});

// ---------------- LOGOUT ----------------
exports.logout = catchAsync(async (req, res) => {
  const refreshToken = req.cookies?.refreshToken || req.body.refreshToken;
  await User.updateOne(
    { _id: req.user._id },
    {
      $set: { isOnline: false, lastActive: new Date() },
      ...(refreshToken ? { $pull: { refreshTokens: { token: refreshToken } } } : {}),
    }
  );
  clearAuthCookies(res);
  res.status(200).json({ success: true, message: 'Logged out successfully.' });
});

// ---------------- REFRESH TOKEN ----------------
exports.refresh = catchAsync(async (req, res, next) => {
  const refreshToken = req.cookies?.refreshToken || req.body.refreshToken;
  if (!refreshToken) return next(new ApiError(401, 'No refresh token provided.'));

  let decoded;
  try {
    decoded = verifyRefreshToken(refreshToken);
  } catch (err) {
    return next(new ApiError(401, 'Invalid or expired refresh token. Please log in again.'));
  }

  const user = await User.findById(decoded.id).select(SESSION_FIELDS);
  if (!user) return next(new ApiError(401, 'User no longer exists.'));

  // Rotate: remove the old token atomically, then issue a new one.
  const removed = await User.updateOne(
    { _id: user._id, 'refreshTokens.token': refreshToken },
    { $pull: { refreshTokens: { token: refreshToken } } }
  );
  if (!removed.modifiedCount) {
    // Possible token reuse/theft - invalidate all sessions as a precaution.
    await User.updateOne({ _id: user._id }, { $set: { refreshTokens: [] } });
    return next(new ApiError(401, 'Refresh token not recognized. Please log in again.'));
  }

  await issueSession(user, req, res, 200);
});

// ---------------- FORGOT PASSWORD: a code to the linked Gmail ----------------
exports.forgotPassword = catchAsync(async (req, res, next) => {
  if (!emailAvailable()) return next(new ApiError(503, 'Password recovery needs email, which is not set up yet.'));
  const email = String(req.body.email).trim().toLowerCase();

  const user = (await User.findOne({ googleEmail: email }))
    // Older accounts that never linked Google: a code to their own mailbox is proof.
    || (await User.findOne({ email: { $in: emailCandidates(email) }, googleId: { $exists: false } }));

  // The same answer either way, so this can't be used to find who has an account.
  if (!user || user.isBanned) {
    return res.status(200).json({
      success: true,
      verificationRequired: true,
      challengeId: crypto.randomBytes(32).toString('base64url'),
      email: codes.maskEmail(email),
    });
  }
  const challenge = await codes.sendCode({ purpose: 'password_reset', userId: user._id, email });
  res.status(200).json({ success: true, ...challenge });
});

exports.forgotPasswordVerify = catchAsync(async (req, res, next) => {
  const doc = await codes.checkCode({ challengeId: req.body.challengeId, code: req.body.code, purpose: 'password_reset', generic: true });
  const user = await User.findById(doc.userId);
  if (!user) return next(new ApiError(400, 'That code is incorrect or has expired.'));

  const resetToken = user.createPasswordResetToken();
  await user.save({ validateBeforeSave: false });
  res.status(200).json({
    success: true,
    resetToken,
    account: { username: user.username, displayName: user.displayName, profilePicture: user.profilePicture?.url || '' },
  });
});

// ---------------- RESET PASSWORD ----------------
exports.resetPassword = catchAsync(async (req, res, next) => {
  const { token, newPassword } = req.body;
  const hashedToken = crypto.createHash('sha256').update(String(token)).digest('hex');

  const user = await User.findOne({
    passwordResetToken: hashedToken,
    passwordResetExpires: { $gt: Date.now() },
  }).select('+password');

  if (!user) return next(new ApiError(400, 'This reset session has expired. Start again.'));

  user.password = newPassword;
  user.passwordResetToken = undefined;
  user.passwordResetExpires = undefined;
  user.lockUntil = undefined;
  user.loginAttempts = 0;
  await user.save({ validateBeforeSave: false });
  await User.updateOne({ _id: user._id }, { $set: { refreshTokens: [] } }); // sign out everywhere
  await codes.forgetDevices(user._id);

  res.status(200).json({ success: true, message: 'Password reset successfully. Please log in again.' });
});

// ---------------- CHANGE PASSWORD (logged in) ----------------
exports.changePassword = catchAsync(async (req, res, next) => {
  const { currentPassword, newPassword, challengeId, code } = req.body;
  const user = await User.findById(req.user._id).select('+password +googleId +googleEmail');

  const isMatch = await user.comparePassword(currentPassword);
  if (!isMatch) return next(new ApiError(400, 'Current password is incorrect.'));

  if (user.googleId && emailAvailable()) {
    if (!challengeId) {
      const challenge = await codes.sendCode({ purpose: 'password_change', userId: user._id, email: user.googleEmail || user.email });
      return res.status(200).json({ success: true, ...challenge });
    }
    await codes.checkCode({ challengeId, code, purpose: 'password_change', userId: user._id });
  }

  user.password = newPassword;
  await user.save({ validateBeforeSave: false });
  await User.updateOne({ _id: user._id }, { $set: { refreshTokens: [] } }); // force re-login on all devices
  await codes.forgetDevices(user._id);

  clearAuthCookies(res);
  res.status(200).json({ success: true, message: 'Password changed. Please log in again.' });
});

// ---------------- VERIFY EMAIL ----------------
exports.verifyEmail = catchAsync(async (req, res, next) => {
  const { token } = req.body;
  const hashedToken = crypto.createHash('sha256').update(String(token)).digest('hex');

  const user = await User.findOne({
    emailVerificationToken: hashedToken,
    emailVerificationExpires: { $gt: Date.now() },
  });

  if (!user) return next(new ApiError(400, 'Verification token is invalid or has expired.'));

  user.isEmailVerified = true;
  user.emailVerificationToken = undefined;
  user.emailVerificationExpires = undefined;
  await user.save({ validateBeforeSave: false });

  res.status(200).json({ success: true, message: 'Email verified successfully.' });
});

exports.resendVerification = catchAsync(async (req, res, next) => {
  const user = await User.findById(req.user._id).select('+emailVerificationToken +emailVerificationExpires');
  if (user.isEmailVerified) {
    return res.status(200).json({ success: true, message: 'Email already verified.' });
  }

  const previousToken = user.emailVerificationToken;
  const previousExpiry = user.emailVerificationExpires;
  const verifyToken = user.createEmailVerificationToken();
  await user.save({ validateBeforeSave: false });

  try {
    await sendVerificationEmail(user.email, verifyToken);
  } catch (err) {
    user.emailVerificationToken = previousToken;
    user.emailVerificationExpires = previousExpiry;
    await user.save({ validateBeforeSave: false });
    console.error('Failed to resend verification email:', err.message);
    return next(new ApiError(500, 'Could not send verification email. Please try again later.'));
  }

  res.status(200).json({ success: true, message: 'Verification email sent.' });
});

// ---------------- ME ----------------
exports.getMe = catchAsync(async (req, res) => {
  res.status(200).json({ success: true, user: await toAuthenticatedUser(req.user) });
});

exports.toAuthenticatedUser = toAuthenticatedUser;
