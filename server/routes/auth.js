const express = require('express');
const {
  hashPassword,
  verifyPassword,
  createToken,
  setSessionCookie,
  clearSessionCookie,
} = require('../auth');
const { formatUserPublic } = require('../utils');

const AVATAR_COLORS = ['#4f46e5', '#0d9488', '#ea580c', '#db2777', '#2563eb', '#7c3aed', '#059669'];
const COVER_THEMES = ['aurora', 'ocean', 'sunset', 'berry', 'slate'];

function createAuthRouter(db) {
  const router = express.Router();

  function getUnreadCount(userId) {
    if (!userId) return 0;
    const row = db
      .prepare('SELECT COUNT(*) AS count FROM notifications WHERE recipient_id = ? AND is_read = 0')
      .get(userId);
    return Number(row ? row.count : 0);
  }

  function getUserWithStats(userId) {
    const row = db
      .prepare(
        `SELECT u.id, u.username, u.email, u.display_name, u.bio, u.location, u.website,
                u.avatar_url, u.avatar_color, u.cover_theme, u.is_verified, u.created_at,
                (SELECT COUNT(*) FROM posts p WHERE p.user_id = u.id) AS posts_count,
                (SELECT COUNT(*) FROM follows f WHERE f.following_id = u.id) AS followers_count,
                (SELECT COUNT(*) FROM follows f WHERE f.follower_id = u.id) AS following_count
         FROM users u WHERE u.id = ?`
      )
      .get(userId);
    if (!row) return null;
    return {
      ...formatUserPublic(row),
      email: row.email,
    };
  }

  router.get('/me', (req, res) => {
    if (!req.user) {
      return res.json({ user: null, unread_notifications: 0 });
    }
    res.json({
      user: getUserWithStats(req.user.id),
      unread_notifications: getUnreadCount(req.user.id),
    });
  });

  router.get('/demo-accounts', (_req, res) => {
    const rows = db
      .prepare(
        `SELECT id, username, display_name, avatar_color, is_verified,
                (SELECT COUNT(*) FROM posts p WHERE p.user_id = u.id) AS posts_count
         FROM users u
         WHERE username IN ('maya', 'arjun', 'sofia')
         ORDER BY id ASC`
      )
      .all();
    res.json({
      accounts: rows.map((r) => ({
        username: r.username,
        display_name: r.display_name,
        avatar_color: r.avatar_color,
        is_verified: Boolean(r.is_verified),
        posts_count: Number(r.posts_count),
      })),
    });
  });

  router.post('/register', (req, res) => {
    const rawUsername = String(req.body.username || '').trim().toLowerCase().replace(/^@/, '');
    const email = String(req.body.email || '').trim().toLowerCase();
    const displayName = String(req.body.display_name || '').trim();
    const password = String(req.body.password || '');

    if (!/^[a-z0-9_]{3,24}$/.test(rawUsername)) {
      return res.status(400).json({
        error: 'Username must be 3–24 characters using lowercase letters, numbers, or underscores.',
      });
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return res.status(400).json({ error: 'Please enter a valid email address.' });
    }
    if (displayName.length < 2 || displayName.length > 40) {
      return res.status(400).json({ error: 'Display name must be between 2 and 40 characters.' });
    }
    if (password.length < 6) {
      return res.status(400).json({ error: 'Password must be at least 6 characters long.' });
    }

    const existing = db
      .prepare('SELECT username, email FROM users WHERE username = ? OR email = ?')
      .get(rawUsername, email);
    if (existing) {
      if (existing.username.toLowerCase() === rawUsername) {
        return res.status(409).json({ error: 'That username is already taken.' });
      }
      return res.status(409).json({ error: 'An account with that email already exists.' });
    }

    const passwordHash = hashPassword(password);
    const color = AVATAR_COLORS[Math.floor(Math.random() * AVATAR_COLORS.length)];
    const theme = COVER_THEMES[Math.floor(Math.random() * COVER_THEMES.length)];

    const result = db
      .prepare(
        `INSERT INTO users (username, email, password_hash, display_name, bio, avatar_color, cover_theme)
         VALUES (?, ?, ?, ?, ?, ?, ?)`
      )
      .run(rawUsername, email, passwordHash, displayName, 'New to Orbit. Say hello!', color, theme);

    const userId = Number(result.lastInsertRowid);
    const token = createToken(userId);
    setSessionCookie(res, token);

    res.status(201).json({
      user: getUserWithStats(userId),
      unread_notifications: 0,
    });
  });

  router.post('/login', (req, res) => {
    const identifier = String(req.body.identifier || req.body.email || req.body.username || '')
      .trim()
      .toLowerCase()
      .replace(/^@/, '');
    const password = String(req.body.password || '');

    if (!identifier || !password) {
      return res.status(400).json({ error: 'Please enter your username/email and password.' });
    }

    const user = db
      .prepare('SELECT id, password_hash FROM users WHERE username = ? OR email = ?')
      .get(identifier, identifier);

    if (!user || !verifyPassword(password, user.password_hash)) {
      return res.status(401).json({ error: 'Invalid credentials. Please try again.' });
    }

    const userId = Number(user.id);
    const token = createToken(userId);
    setSessionCookie(res, token);

    res.json({
      user: getUserWithStats(userId),
      unread_notifications: getUnreadCount(userId),
    });
  });

  router.post('/logout', (_req, res) => {
    clearSessionCookie(res);
    res.json({ ok: true });
  });

  return router;
}

module.exports = { createAuthRouter };
