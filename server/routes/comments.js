const express = require('express');
const { toIsoUtc } = require('../utils');

function createCommentsRouter(db, requireAuth) {
  const router = express.Router({ mergeParams: true });

  function formatComment(row) {
    return {
      id: Number(row.id),
      post_id: Number(row.post_id),
      content: row.content,
      created_at: toIsoUtc(row.created_at),
      author: {
        id: Number(row.user_id),
        username: row.username,
        display_name: row.display_name,
        avatar_url: row.avatar_url || '',
        avatar_color: row.avatar_color || '#4f46e5',
        is_verified: Boolean(row.is_verified),
      },
    };
  }

  // List comments for a post
  router.get('/', (req, res) => {
    const postId = parseInt(req.params.postId, 10);
    if (!postId) return res.status(400).json({ error: 'Invalid post ID.' });

    const post = db.prepare('SELECT id FROM posts WHERE id = ?').get(postId);
    if (!post) return res.status(404).json({ error: 'Post not found.' });

    const rows = db
      .prepare(
        `SELECT c.id, c.post_id, c.user_id, c.content, c.created_at,
                u.username, u.display_name, u.avatar_url, u.avatar_color, u.is_verified
         FROM comments c
         JOIN users u ON u.id = c.user_id
         WHERE c.post_id = ?
         ORDER BY c.created_at ASC, c.id ASC`
      )
      .all(postId);

    res.json({ comments: rows.map(formatComment) });
  });

  // Add comment
  router.post('/', requireAuth, (req, res) => {
    const postId = parseInt(req.params.postId, 10);
    if (!postId) return res.status(400).json({ error: 'Invalid post ID.' });

    const post = db.prepare('SELECT id, user_id FROM posts WHERE id = ?').get(postId);
    if (!post) return res.status(404).json({ error: 'Post not found.' });

    const content = String(req.body.content || '').trim();
    if (!content) {
      return res.status(400).json({ error: 'Comment cannot be empty.' });
    }
    if (content.length > 350) {
      return res.status(400).json({ error: 'Comment cannot exceed 350 characters.' });
    }

    const result = db
      .prepare('INSERT INTO comments (post_id, user_id, content) VALUES (?, ?, ?)')
      .run(postId, req.user.id, content);

    const commentId = Number(result.lastInsertRowid);
    const ownerId = Number(post.user_id);
    if (ownerId !== req.user.id) {
      db.prepare(
        `INSERT INTO notifications (recipient_id, actor_id, type, post_id)
         VALUES (?, ?, 'comment', ?)`
      ).run(ownerId, req.user.id, postId);
    }

    const created = db
      .prepare(
        `SELECT c.id, c.post_id, c.user_id, c.content, c.created_at,
                u.username, u.display_name, u.avatar_url, u.avatar_color, u.is_verified
         FROM comments c
         JOIN users u ON u.id = c.user_id
         WHERE c.id = ?`
      )
      .get(commentId);

    const countRow = db
      .prepare('SELECT COUNT(*) AS count FROM comments WHERE post_id = ?')
      .get(postId);

    res.status(201).json({
      comment: formatComment(created),
      comments_count: Number(countRow.count),
    });
  });

  // Delete comment (author or post owner)
  router.delete('/:commentId', requireAuth, (req, res) => {
    const postId = parseInt(req.params.postId, 10);
    const commentId = parseInt(req.params.commentId, 10);
    if (!postId || !commentId) {
      return res.status(400).json({ error: 'Invalid post or comment ID.' });
    }

    const comment = db
      .prepare(
        `SELECT c.id, c.user_id, p.user_id AS post_owner_id
         FROM comments c
         JOIN posts p ON p.id = c.post_id
         WHERE c.id = ? AND c.post_id = ?`
      )
      .get(commentId, postId);

    if (!comment) {
      return res.status(404).json({ error: 'Comment not found.' });
    }
    if (Number(comment.user_id) !== req.user.id && Number(comment.post_owner_id) !== req.user.id) {
      return res.status(403).json({ error: 'You cannot delete this comment.' });
    }

    db.prepare('DELETE FROM comments WHERE id = ?').run(commentId);
    const countRow = db
      .prepare('SELECT COUNT(*) AS count FROM comments WHERE post_id = ?')
      .get(postId);

    res.json({
      ok: true,
      comments_count: Number(countRow.count),
    });
  });

  return router;
}

module.exports = { createCommentsRouter };
