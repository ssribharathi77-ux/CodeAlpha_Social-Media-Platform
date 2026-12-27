const express = require('express');
const {
  upload,
  toIsoUtc,
  sanitizeUrl,
  formatUserPublic,
  safeRemoveUpload,
} = require('../utils');

const ALLOWED_THEMES = new Set(['aurora', 'ocean', 'sunset', 'berry', 'slate']);

function createUsersRouter(db, requireAuth) {
  const router = express.Router();

  // Suggested accounts to follow
  router.get('/suggestions', (req, res) => {
    const viewerId = req.user ? req.user.id : null;
    let rows;
    if (viewerId) {
      rows = db
        .prepare(
          `SELECT u.id, u.username, u.display_name, u.bio, u.avatar_url, u.avatar_color,
                  u.cover_theme, u.is_verified, u.created_at,
                  (SELECT COUNT(*) FROM follows f WHERE f.following_id = u.id) AS followers_count,
                  (SELECT COUNT(*) FROM posts p WHERE p.user_id = u.id) AS posts_count,
                  EXISTS(SELECT 1 FROM follows f WHERE f.follower_id = ? AND f.following_id = u.id) AS is_following
           FROM users u
           WHERE u.id != ?
             AND NOT EXISTS (SELECT 1 FROM follows f WHERE f.follower_id = ? AND f.following_id = u.id)
           ORDER BY followers_count DESC, u.id ASC
           LIMIT 5`
        )
        .all(viewerId, viewerId, viewerId);

      // If already following everyone, return top profiles anyway
      if (rows.length === 0) {
        rows = db
          .prepare(
            `SELECT u.id, u.username, u.display_name, u.bio, u.avatar_url, u.avatar_color,
                    u.cover_theme, u.is_verified, u.created_at,
                    (SELECT COUNT(*) FROM follows f WHERE f.following_id = u.id) AS followers_count,
                    (SELECT COUNT(*) FROM posts p WHERE p.user_id = u.id) AS posts_count,
                    1 AS is_following
             FROM users u
             WHERE u.id != ?
             ORDER BY followers_count DESC, u.id ASC
             LIMIT 4`
          )
          .all(viewerId);
      }
    } else {
      rows = db
        .prepare(
          `SELECT u.id, u.username, u.display_name, u.bio, u.avatar_url, u.avatar_color,
                  u.cover_theme, u.is_verified, u.created_at,
                  (SELECT COUNT(*) FROM follows f WHERE f.following_id = u.id) AS followers_count,
                  (SELECT COUNT(*) FROM posts p WHERE p.user_id = u.id) AS posts_count,
                  0 AS is_following
           FROM users u
           ORDER BY followers_count DESC, u.id ASC
           LIMIT 4`
        )
        .all();
    }

    res.json({ users: rows.map(formatUserPublic) });
  });

  // Search users
  router.get('/search', (req, res) => {
    const q = String(req.query.q || '').trim().replace(/^@/, '');
    const viewerId = req.user ? req.user.id : 0;
    if (!q) {
      return res.json({ users: [] });
    }
    const pattern = `%${q}%`;
    const rows = db
      .prepare(
        `SELECT u.id, u.username, u.display_name, u.bio, u.avatar_url, u.avatar_color,
                u.cover_theme, u.is_verified, u.created_at,
                (SELECT COUNT(*) FROM follows f WHERE f.following_id = u.id) AS followers_count,
                (SELECT COUNT(*) FROM posts p WHERE p.user_id = u.id) AS posts_count,
                EXISTS(SELECT 1 FROM follows f WHERE f.follower_id = ? AND f.following_id = u.id) AS is_following
         FROM users u
         WHERE u.username LIKE ? OR u.display_name LIKE ? OR u.bio LIKE ?
         ORDER BY followers_count DESC
         LIMIT 15`
      )
      .all(viewerId, pattern, pattern, pattern);

    res.json({ users: rows.map(formatUserPublic) });
  });

  // Notifications
  router.get('/notifications', requireAuth, (req, res) => {
    const rows = db
      .prepare(
        `SELECT n.id, n.type, n.post_id, n.is_read, n.created_at,
                u.id AS actor_id, u.username AS actor_username,
                u.display_name AS actor_display_name, u.avatar_url AS actor_avatar_url,
                u.avatar_color AS actor_avatar_color, u.is_verified AS actor_is_verified,
                p.content AS post_excerpt
         FROM notifications n
         JOIN users u ON u.id = n.actor_id
         LEFT JOIN posts p ON p.id = n.post_id
         WHERE n.recipient_id = ?
         ORDER BY n.created_at DESC, n.id DESC
         LIMIT 40`
      )
      .all(req.user.id);

    const unreadCount = rows.filter((r) => !r.is_read).length;

    res.json({
      unread_count: unreadCount,
      notifications: rows.map((r) => ({
        id: Number(r.id),
        type: r.type,
        post_id: r.post_id ? Number(r.post_id) : null,
        post_excerpt: r.post_excerpt ? r.post_excerpt.slice(0, 90) : '',
        is_read: Boolean(r.is_read),
        created_at: toIsoUtc(r.created_at),
        actor: {
          id: Number(r.actor_id),
          username: r.actor_username,
          display_name: r.actor_display_name,
          avatar_url: r.actor_avatar_url || '',
          avatar_color: r.actor_avatar_color || '#4f46e5',
          is_verified: Boolean(r.actor_is_verified),
        },
      })),
    });
  });

  router.post('/notifications/read', requireAuth, (req, res) => {
    db.prepare('UPDATE notifications SET is_read = 1 WHERE recipient_id = ?').run(req.user.id);
    res.json({ ok: true, unread_count: 0 });
  });

  // Update own profile
  router.put('/me', requireAuth, (req, res, next) => {
    const contentType = req.headers['content-type'] || '';
    if (contentType.includes('multipart/form-data')) {
      return upload.single('avatar')(req, res, (err) => {
        if (err) return res.status(400).json({ error: err.message });
        next();
      });
    }
    next();
  }, (req, res) => {
    const displayName = String(req.body.display_name || '').trim();
    const bio = String(req.body.bio || '').trim().slice(0, 220);
    const location = String(req.body.location || '').trim().slice(0, 60);
    const website = sanitizeUrl(req.body.website);
    const coverTheme = ALLOWED_THEMES.has(req.body.cover_theme)
      ? req.body.cover_theme
      : req.user.cover_theme;
    const avatarColor = /^#[0-9a-fA-F]{6}$/.test(String(req.body.avatar_color || ''))
      ? req.body.avatar_color
      : req.user.avatar_color;

    if (displayName.length < 2 || displayName.length > 40) {
      return res.status(400).json({ error: 'Display name must be between 2 and 40 characters.' });
    }

    let avatarUrl = req.user.avatar_url || '';
    if (req.body.remove_avatar === 'true' || req.body.remove_avatar === true) {
      safeRemoveUpload(avatarUrl);
      avatarUrl = '';
    }
    if (req.file) {
      safeRemoveUpload(avatarUrl);
      avatarUrl = `/uploads/${req.file.filename}`;
    }

    db.prepare(
      `UPDATE users
       SET display_name = ?, bio = ?, location = ?, website = ?,
           cover_theme = ?, avatar_color = ?, avatar_url = ?
       WHERE id = ?`
    ).run(displayName, bio, location, website, coverTheme, avatarColor, avatarUrl, req.user.id);

    const updated = db
      .prepare(
        `SELECT u.id, u.username, u.email, u.display_name, u.bio, u.location, u.website,
                u.avatar_url, u.avatar_color, u.cover_theme, u.is_verified, u.created_at,
                (SELECT COUNT(*) FROM posts p WHERE p.user_id = u.id) AS posts_count,
                (SELECT COUNT(*) FROM follows f WHERE f.following_id = u.id) AS followers_count,
                (SELECT COUNT(*) FROM follows f WHERE f.follower_id = u.id) AS following_count
         FROM users u WHERE u.id = ?`
      )
      .get(req.user.id);

    res.json({
      user: {
        ...formatUserPublic(updated),
        email: updated.email,
      },
    });
  });

  // Get user profile by username
  router.get('/:username', (req, res) => {
    const username = String(req.params.username || '').trim().replace(/^@/, '');
    const viewerId = req.user ? req.user.id : 0;

    const row = db
      .prepare(
        `SELECT u.id, u.username, u.display_name, u.bio, u.location, u.website,
                u.avatar_url, u.avatar_color, u.cover_theme, u.is_verified, u.created_at,
                (SELECT COUNT(*) FROM posts p WHERE p.user_id = u.id) AS posts_count,
                (SELECT COUNT(*) FROM follows f WHERE f.following_id = u.id) AS followers_count,
                (SELECT COUNT(*) FROM follows f WHERE f.follower_id = u.id) AS following_count,
                EXISTS(SELECT 1 FROM follows f WHERE f.follower_id = ? AND f.following_id = u.id) AS is_following
         FROM users u
         WHERE u.username = ?`
      )
      .get(viewerId, username);

    if (!row) {
      return res.status(404).json({ error: 'User not found.' });
    }

    res.json({ user: formatUserPublic(row) });
  });

  // Toggle follow/unfollow
  router.post('/:username/follow', requireAuth, (req, res) => {
    const username = String(req.params.username || '').trim().replace(/^@/, '');
    const target = db.prepare('SELECT id, username FROM users WHERE username = ?').get(username);
    if (!target) {
      return res.status(404).json({ error: 'User not found.' });
    }
    const targetId = Number(target.id);
    if (targetId === req.user.id) {
      return res.status(400).json({ error: 'You cannot follow yourself.' });
    }

    const existing = db
      .prepare('SELECT 1 FROM follows WHERE follower_id = ? AND following_id = ?')
      .get(req.user.id, targetId);

    let isFollowing;
    if (existing) {
      db.prepare('DELETE FROM follows WHERE follower_id = ? AND following_id = ?').run(
        req.user.id,
        targetId
      );
      isFollowing = false;
    } else {
      db.prepare('INSERT INTO follows (follower_id, following_id) VALUES (?, ?)').run(
        req.user.id,
        targetId
      );
      isFollowing = true;

      // Avoid duplicate unread follow notification
      const dupNotif = db
        .prepare(
          `SELECT id FROM notifications
           WHERE recipient_id = ? AND actor_id = ? AND type = 'follow' AND is_read = 0`
        )
        .get(targetId, req.user.id);
      if (!dupNotif) {
        db.prepare(
          `INSERT INTO notifications (recipient_id, actor_id, type, post_id)
           VALUES (?, ?, 'follow', NULL)`
        ).run(targetId, req.user.id);
      }
    }

    const countRow = db
      .prepare('SELECT COUNT(*) AS count FROM follows WHERE following_id = ?')
      .get(targetId);

    res.json({
      is_following: isFollowing,
      followers_count: Number(countRow.count),
    });
  });

  // Followers list
  router.get('/:username/followers', (req, res) => {
    const username = String(req.params.username || '').trim().replace(/^@/, '');
    const viewerId = req.user ? req.user.id : 0;
    const target = db.prepare('SELECT id FROM users WHERE username = ?').get(username);
    if (!target) {
      return res.status(404).json({ error: 'User not found.' });
    }

    const rows = db
      .prepare(
        `SELECT u.id, u.username, u.display_name, u.bio, u.avatar_url, u.avatar_color,
                u.cover_theme, u.is_verified, u.created_at,
                (SELECT COUNT(*) FROM follows f2 WHERE f2.following_id = u.id) AS followers_count,
                EXISTS(SELECT 1 FROM follows f3 WHERE f3.follower_id = ? AND f3.following_id = u.id) AS is_following
         FROM follows f
         JOIN users u ON u.id = f.follower_id
         WHERE f.following_id = ?
         ORDER BY f.created_at DESC`
      )
      .all(viewerId, Number(target.id));

    res.json({ users: rows.map(formatUserPublic) });
  });

  // Following list
  router.get('/:username/following', (req, res) => {
    const username = String(req.params.username || '').trim().replace(/^@/, '');
    const viewerId = req.user ? req.user.id : 0;
    const target = db.prepare('SELECT id FROM users WHERE username = ?').get(username);
    if (!target) {
      return res.status(404).json({ error: 'User not found.' });
    }

    const rows = db
      .prepare(
        `SELECT u.id, u.username, u.display_name, u.bio, u.avatar_url, u.avatar_color,
                u.cover_theme, u.is_verified, u.created_at,
                (SELECT COUNT(*) FROM follows f2 WHERE f2.following_id = u.id) AS followers_count,
                EXISTS(SELECT 1 FROM follows f3 WHERE f3.follower_id = ? AND f3.following_id = u.id) AS is_following
         FROM follows f
         JOIN users u ON u.id = f.following_id
         WHERE f.follower_id = ?
         ORDER BY f.created_at DESC`
      )
      .all(viewerId, Number(target.id));

    res.json({ users: rows.map(formatUserPublic) });
  });

  return router;
}

module.exports = { createUsersRouter };
