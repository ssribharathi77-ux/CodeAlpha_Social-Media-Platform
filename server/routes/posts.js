const express = require('express');
const {
  upload,
  getPostSelectQuery,
  formatPost,
  safeRemoveUpload,
} = require('../utils');

function createPostsRouter(db, requireAuth) {
  const router = express.Router();

  // Trending topics & hashtag breakdown
  router.get('/topics', (_req, res) => {
    const rows = db
      .prepare(
        `SELECT topic, COUNT(*) AS count
         FROM posts
         WHERE topic != ''
         GROUP BY topic
         ORDER BY count DESC, topic ASC
         LIMIT 8`
      )
      .all();

    res.json({
      topics: rows.map((r) => ({
        topic: r.topic,
        count: Number(r.count),
      })),
    });
  });

  // List posts with filters
  router.get('/', (req, res) => {
    const viewerId = req.user ? req.user.id : null;
    const feed = String(req.query.feed || 'forYou');
    const topic = String(req.query.topic || '').trim();
    const q = String(req.query.q || '').trim();
    const author = String(req.query.author || '').trim().replace(/^@/, '');
    const tab = String(req.query.tab || 'posts');
    const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 20, 1), 50);
    const offset = Math.max(parseInt(req.query.offset, 10) || 0, 0);

    const conditions = [];
    const params = [];

    if (author) {
      if (tab === 'likes') {
        conditions.push(
          'EXISTS (SELECT 1 FROM likes l2 JOIN users lu ON lu.id = l2.user_id WHERE l2.post_id = p.id AND lu.username = ?)'
        );
        params.push(author);
      } else if (tab === 'media') {
        conditions.push('u.username = ? AND p.image_url != \'\'');
        params.push(author);
      } else if (tab === 'bookmarks') {
        if (!req.user || req.user.username.toLowerCase() !== author.toLowerCase()) {
          return res.json({ posts: [] });
        }
        conditions.push(
          'EXISTS (SELECT 1 FROM bookmarks b2 WHERE b2.post_id = p.id AND b2.user_id = ?)'
        );
        params.push(req.user.id);
      } else {
        conditions.push('u.username = ?');
        params.push(author);
      }
    } else if (feed === 'following') {
      if (!viewerId) {
        return res.json({ posts: [] });
      }
      conditions.push(
        '(p.user_id = ? OR EXISTS (SELECT 1 FROM follows f WHERE f.follower_id = ? AND f.following_id = p.user_id))'
      );
      params.push(viewerId, viewerId);
    } else if (feed === 'bookmarks') {
      if (!viewerId) {
        return res.status(401).json({ error: 'Please sign in to view saved posts.' });
      }
      conditions.push(
        'EXISTS (SELECT 1 FROM bookmarks b2 WHERE b2.post_id = p.id AND b2.user_id = ?)'
      );
      params.push(viewerId);
    }

    if (topic) {
      conditions.push('LOWER(p.topic) = LOWER(?)');
      params.push(topic);
    }

    if (q) {
      const pattern = `%${q}%`;
      conditions.push(
        '(p.content LIKE ? OR p.topic LIKE ? OR u.username LIKE ? OR u.display_name LIKE ?)'
      );
      params.push(pattern, pattern, pattern, pattern);
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const orderClause =
      feed === 'explore' && !q && !topic
        ? 'ORDER BY (likes_count * 2 + comments_count * 3) DESC, p.created_at DESC'
        : 'ORDER BY p.created_at DESC, p.id DESC';

    const sql = `${getPostSelectQuery(viewerId)} ${whereClause} ${orderClause} LIMIT ? OFFSET ?`;
    const rows = db.prepare(sql).all(...params, limit, offset);

    res.json({ posts: rows.map(formatPost) });
  });

  // Single post
  router.get('/:id', (req, res) => {
    const postId = parseInt(req.params.id, 10);
    if (!postId) return res.status(400).json({ error: 'Invalid post ID.' });
    const viewerId = req.user ? req.user.id : null;
    const row = db
      .prepare(`${getPostSelectQuery(viewerId)} WHERE p.id = ?`)
      .get(postId);
    if (!row) return res.status(404).json({ error: 'Post not found.' });
    res.json({ post: formatPost(row) });
  });

  // Create post
  router.post(
    '/',
    requireAuth,
    (req, res, next) => {
      const contentType = req.headers['content-type'] || '';
      if (contentType.includes('multipart/form-data')) {
        return upload.single('image')(req, res, (err) => {
          if (err) return res.status(400).json({ error: err.message });
          next();
        });
      }
      next();
    },
    (req, res) => {
      const content = String(req.body.content || '').trim();
      const topic = String(req.body.topic || '').trim().slice(0, 30);
      const imageUrl = req.file ? `/uploads/${req.file.filename}` : '';

      if (!content && !imageUrl) {
        return res.status(400).json({ error: 'Please write something or attach an image.' });
      }
      if (content.length > 500) {
        safeRemoveUpload(imageUrl);
        return res.status(400).json({ error: 'Post cannot exceed 500 characters.' });
      }

      const result = db
        .prepare('INSERT INTO posts (user_id, content, image_url, topic) VALUES (?, ?, ?, ?)')
        .run(req.user.id, content, imageUrl, topic);

      const postId = Number(result.lastInsertRowid);
      const created = db
        .prepare(`${getPostSelectQuery(req.user.id)} WHERE p.id = ?`)
        .get(postId);

      res.status(201).json({ post: formatPost(created) });
    }
  );

  // Edit post
  router.put('/:id', requireAuth, (req, res) => {
    const postId = parseInt(req.params.id, 10);
    if (!postId) return res.status(400).json({ error: 'Invalid post ID.' });

    const existing = db.prepare('SELECT id, user_id, image_url FROM posts WHERE id = ?').get(postId);
    if (!existing) return res.status(404).json({ error: 'Post not found.' });
    if (Number(existing.user_id) !== req.user.id) {
      return res.status(403).json({ error: 'You can only edit your own posts.' });
    }

    const content = String(req.body.content || '').trim();
    const topic = String(req.body.topic || '').trim().slice(0, 30);

    if (!content && !existing.image_url) {
      return res.status(400).json({ error: 'Post content cannot be empty.' });
    }
    if (content.length > 500) {
      return res.status(400).json({ error: 'Post cannot exceed 500 characters.' });
    }

    db.prepare(
      `UPDATE posts SET content = ?, topic = ?, updated_at = datetime('now') WHERE id = ?`
    ).run(content, topic, postId);

    const updated = db
      .prepare(`${getPostSelectQuery(req.user.id)} WHERE p.id = ?`)
      .get(postId);

    res.json({ post: formatPost(updated) });
  });

  // Delete post
  router.delete('/:id', requireAuth, (req, res) => {
    const postId = parseInt(req.params.id, 10);
    if (!postId) return res.status(400).json({ error: 'Invalid post ID.' });

    const existing = db.prepare('SELECT id, user_id, image_url FROM posts WHERE id = ?').get(postId);
    if (!existing) return res.status(404).json({ error: 'Post not found.' });
    if (Number(existing.user_id) !== req.user.id) {
      return res.status(403).json({ error: 'You can only delete your own posts.' });
    }

    safeRemoveUpload(existing.image_url);
    db.prepare('DELETE FROM posts WHERE id = ?').run(postId);
    res.json({ ok: true });
  });

  // Toggle like
  router.post('/:id/like', requireAuth, (req, res) => {
    const postId = parseInt(req.params.id, 10);
    if (!postId) return res.status(400).json({ error: 'Invalid post ID.' });

    const post = db.prepare('SELECT id, user_id FROM posts WHERE id = ?').get(postId);
    if (!post) return res.status(404).json({ error: 'Post not found.' });

    const existing = db
      .prepare('SELECT 1 FROM likes WHERE user_id = ? AND post_id = ?')
      .get(req.user.id, postId);

    let isLiked;
    if (existing) {
      db.prepare('DELETE FROM likes WHERE user_id = ? AND post_id = ?').run(req.user.id, postId);
      isLiked = false;
    } else {
      db.prepare('INSERT INTO likes (user_id, post_id) VALUES (?, ?)').run(req.user.id, postId);
      isLiked = true;

      const ownerId = Number(post.user_id);
      if (ownerId !== req.user.id) {
        const dup = db
          .prepare(
            `SELECT id FROM notifications
             WHERE recipient_id = ? AND actor_id = ? AND type = 'like' AND post_id = ?`
          )
          .get(ownerId, req.user.id, postId);
        if (!dup) {
          db.prepare(
            `INSERT INTO notifications (recipient_id, actor_id, type, post_id)
             VALUES (?, ?, 'like', ?)`
          ).run(ownerId, req.user.id, postId);
        }
      }
    }

    const countRow = db
      .prepare('SELECT COUNT(*) AS count FROM likes WHERE post_id = ?')
      .get(postId);

    res.json({
      is_liked: isLiked,
      likes_count: Number(countRow.count),
    });
  });

  // Toggle bookmark
  router.post('/:id/bookmark', requireAuth, (req, res) => {
    const postId = parseInt(req.params.id, 10);
    if (!postId) return res.status(400).json({ error: 'Invalid post ID.' });

    const post = db.prepare('SELECT id FROM posts WHERE id = ?').get(postId);
    if (!post) return res.status(404).json({ error: 'Post not found.' });

    const existing = db
      .prepare('SELECT 1 FROM bookmarks WHERE user_id = ? AND post_id = ?')
      .get(req.user.id, postId);

    let isBookmarked;
    if (existing) {
      db.prepare('DELETE FROM bookmarks WHERE user_id = ? AND post_id = ?').run(
        req.user.id,
        postId
      );
      isBookmarked = false;
    } else {
      db.prepare('INSERT INTO bookmarks (user_id, post_id) VALUES (?, ?)').run(
        req.user.id,
        postId
      );
      isBookmarked = true;
    }

    res.json({ is_bookmarked: isBookmarked });
  });

  return router;
}

module.exports = { createPostsRouter };
