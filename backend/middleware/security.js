const helmet = require('helmet');
const mongoSanitize = require('express-mongo-sanitize');
const xssClean = require('xss-clean');
const rateLimit = require('express-rate-limit');
const { verifyAccessToken } = require('../utils/tokens');

// Behind Vercel and Render, many visitors share a proxy address. Count signed-in
// people by account, and everyone else by the visitor IP the proxy passes on.
const visitorIp = (req) => req.get('x-real-ip') || req.ip;

function accountOrIp(req) {
  const token = req.cookies?.accessToken || req.headers.authorization?.replace(/^Bearer /, '');
  if (token) {
    try {
      return `user:${verifyAccessToken(token).id}`;
    } catch {
      // Expired or forged: fall back to the address.
    }
  }
  return visitorIp(req);
}

function applyHelmet(app) {
  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: 'cross-origin' },
    })
  );
}

function applySanitization(app) {
  app.use(mongoSanitize()); // strips $ and . from req.body/query/params (NoSQL injection)
  app.use(xssClean()); // strips malicious HTML/JS from input
}

// General API limiter
const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 3000,
  keyGenerator: accountOrIp,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, message: 'Too many requests, please try again later.' },
});

// Stricter limiter for auth endpoints (brute force protection)
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 40,
  skipSuccessfulRequests: true,
  keyGenerator: visitorIp,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, message: 'Too many auth attempts, please try again later.' },
});

// Endpoints that send email: every call counts, successful or not.
const emailLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 15,
  keyGenerator: visitorIp,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, message: 'Too many codes requested. Please wait a few minutes.' },
});

const uploadLimiter = rateLimit({
  keyGenerator: accountOrIp,
  windowMs: 60 * 60 * 1000,
  max: 100,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, message: 'Upload limit reached, please try again later.' },
});

module.exports = { applyHelmet, applySanitization, apiLimiter, authLimiter, emailLimiter, uploadLimiter };
