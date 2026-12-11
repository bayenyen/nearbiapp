const express = require('express');
const cors = require('cors');
const cookieParser = require('cookie-parser');
const morgan = require('morgan');
const compression = require('compression');
const path = require('path');

const { applyHelmet, applySanitization, apiLimiter } = require('./middleware/security');
const { errorHandler, notFound } = require('./middleware/errorHandler');
const ApiError = require('./utils/ApiError');

const authRoutes = require('./routes/authRoutes');
const userRoutes = require('./routes/userRoutes');
const postRoutes = require('./routes/postRoutes');
const messageRoutes = require('./routes/messageRoutes');
const notificationRoutes = require('./routes/notificationRoutes');
const storyRoutes = require('./routes/storyRoutes');

function createApp() {
  const app = express();

  app.set('trust proxy', 1);

  applyHelmet(app);

  const allowedOrigins = (process.env.CLIENT_URL || '')
    .split(',')
    .map((origin) => origin.trim().replace(/\/+$/, ''))
    .filter(Boolean);
  // Vercel creates a unique hostname for each preview deployment.  Permit
  // this application's Vercel domains in addition to the configured URL so
  // preview and production clients can both call the Render API.
  const isNearbiVercelOrigin = (origin) => /^https:\/\/nearbi(?:-[a-z0-9-]+)?\.vercel\.app$/i.test(origin);

  app.use(
    cors({
      origin: (origin, callback) => {
        if (!origin || allowedOrigins.includes(origin) || isNearbiVercelOrigin(origin)) {
          callback(null, true);
        } else {
          callback(new ApiError(403, 'This site is not allowed to use the API. Add its address to CLIENT_URL.'));
        }
      },
      credentials: true,
    })
  );

  app.use(express.json({ limit: '10mb' }));
  app.use(express.urlencoded({ extended: true, limit: '10mb' }));
  app.use(cookieParser(process.env.COOKIE_SECRET));
  app.use(compression());

  if (process.env.NODE_ENV !== 'test') {
    app.use(morgan(process.env.NODE_ENV === 'production' ? 'combined' : 'dev'));
  }

  applySanitization(app);

  // Responses are personal, so no proxy or CDN may cache them.
  app.use('/api', (req, res, next) => {
    res.set('Cache-Control', 'no-store');
    next();
  });
  app.use('/api', apiLimiter);

  // Local-disk fallback uploads are served statically only when Cloudinary
  // isn't configured (see utils/upload.js for the storage decision).
  app.use('/uploads', express.static(path.join(__dirname, 'uploads')));

  app.get('/api/health', (req, res) => {
    res.status(200).json({ success: true, message: 'API is running', timestamp: new Date().toISOString() });
  });

  app.use('/api/auth', authRoutes);
  app.use('/api/users', userRoutes);
  app.use('/api/posts', postRoutes);
  app.use('/api/messages', messageRoutes);
  app.use('/api/notifications', notificationRoutes);
  app.use('/api/stories', storyRoutes);

  app.use(notFound);
  app.use(errorHandler);

  return app;
}

module.exports = createApp;
