const path = require('path');
const express = require('express');
const { initDatabase, DB_PATH } = require('./db');
const { createAuthMiddleware } = require('./auth');
const { UPLOADS_DIR } = require('./utils');
const { createAuthRouter } = require('./routes/auth');
const { createUsersRouter } = require('./routes/users');
const { createPostsRouter } = require('./routes/posts');
const { createCommentsRouter } = require('./routes/comments');

const PORT = parseInt(process.env.PORT, 10) || 3001;
const PUBLIC_DIR = path.join(__dirname, '..', 'public');

const db = initDatabase();
const { attachUser, requireAuth } = createAuthMiddleware(db);

const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true }));
app.use(attachUser);

// Security headers
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});

// Static assets
app.use('/uploads', express.static(UPLOADS_DIR));
app.use(express.static(PUBLIC_DIR));

// API routes
app.use('/api/auth', createAuthRouter(db));
app.use('/api/users', createUsersRouter(db, requireAuth));
app.use('/api/posts', createPostsRouter(db, requireAuth));
app.use('/api/posts/:postId/comments', createCommentsRouter(db, requireAuth));

app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', database: 'sqlite', path: path.basename(DB_PATH) });
});

// API 404 handler
app.use('/api', (_req, res) => {
  res.status(404).json({ error: 'API endpoint not found.' });
});

// SPA fallback
app.get('*', (_req, res) => {
  res.sendFile(path.join(PUBLIC_DIR, 'index.html'));
});

// Error handler
app.use((err, _req, res, _next) => {
  console.error('Server error:', err);
  res.status(err.status || 500).json({
    error: err.message || 'An unexpected server error occurred.',
  });
});

app.listen(PORT, () => {
  console.log(`\n  ✨ Orbit Social Platform running at http://localhost:${PORT}`);
  console.log(`  📦 SQLite database ready at ${DB_PATH}\n`);
});
