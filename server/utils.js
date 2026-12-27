const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const multer = require('multer');

const UPLOADS_DIR = path.join(__dirname, '..', 'uploads');

if (!fs.existsSync(UPLOADS_DIR)) {
  fs.mkdirSync(UPLOADS_DIR, { recursive: true });
}

const ALLOWED_MIME = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
  'image/gif': '.gif',
};

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    cb(null, UPLOADS_DIR);
  },
  filename: (_req, file, cb) => {
    const ext = ALLOWED_MIME[file.mimetype] || '.jpg';
    const name = `${Date.now()}-${crypto.randomBytes(6).toString('hex')}${ext}`;
    cb(null, name);
  },
});

const upload = multer({
  storage,
  limits: {
    fileSize: 5 * 1024 * 1024, // 5 MB
  },
  fileFilter: (_req, file, cb) => {
    if (!ALLOWED_MIME[file.mimetype]) {
      return cb(new Error('Only JPG, PNG, WebP, and GIF images are allowed.'));
    }
    cb(null, true);
  },
});

function toIsoUtc(sqliteTimestamp) {
  if (!sqliteTimestamp) return null;
  if (sqliteTimestamp.includes('T')) return sqliteTimestamp;
  return `${sqliteTimestamp.replace(' ', 'T')}Z`;
}

function sanitizeUrl(url) {
  if (!url) return '';
  const trimmed = String(url).trim();
  if (!trimmed) return '';
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  if (/^[a-zA-Z0-9-]+(\.[a-zA-Z0-9-]+)+/.test(trimmed)) return `https://${trimmed}`;
  return '';
}

function formatUserPublic(row) {
  if (!row) return null;
  return {
    id: Number(row.id),
    username: row.username,
    display_name: row.display_name,
    bio: row.bio || '',
    location: row.location || '',
    website: row.website || '',
    avatar_url: row.avatar_url || '',
    avatar_color: row.avatar_color || '#4f46e5',
    cover_theme: row.cover_theme || 'aurora',
    is_verified: Boolean(row.is_verified),
    created_at: toIsoUtc(row.created_at),
    posts_count: row.posts_count !== undefined ? Number(row.posts_count) : undefined,
    followers_count: row.followers_count !== undefined ? Number(row.followers_count) : undefined,
    following_count: row.following_count !== undefined ? Number(row.following_count) : undefined,
    is_following: row.is_following !== undefined ? Boolean(row.is_following) : undefined,
  };
}

function getPostSelectQuery(viewerId) {
  return `
    SELECT
      p.id,
      p.user_id,
      p.content,
      p.image_url,
      p.topic,
      p.created_at,
      p.updated_at,
      u.username AS author_username,
      u.display_name AS author_display_name,
      u.avatar_url AS author_avatar_url,
      u.avatar_color AS author_avatar_color,
      u.is_verified AS author_is_verified,
      (SELECT COUNT(*) FROM likes l WHERE l.post_id = p.id) AS likes_count,
      (SELECT COUNT(*) FROM comments c WHERE c.post_id = p.id) AS comments_count,
      ${viewerId ? `EXISTS(SELECT 1 FROM likes l WHERE l.post_id = p.id AND l.user_id = ${Number(viewerId)})` : '0'} AS is_liked,
      ${viewerId ? `EXISTS(SELECT 1 FROM bookmarks b WHERE b.post_id = p.id AND b.user_id = ${Number(viewerId)})` : '0'} AS is_bookmarked,
      ${viewerId ? `EXISTS(SELECT 1 FROM follows f WHERE f.follower_id = ${Number(viewerId)} AND f.following_id = p.user_id)` : '0'} AS author_is_following
    FROM posts p
    JOIN users u ON u.id = p.user_id
  `;
}

function formatPost(row) {
  if (!row) return null;
  return {
    id: Number(row.id),
    content: row.content,
    image_url: row.image_url || '',
    topic: row.topic || '',
    created_at: toIsoUtc(row.created_at),
    updated_at: toIsoUtc(row.updated_at),
    likes_count: Number(row.likes_count || 0),
    comments_count: Number(row.comments_count || 0),
    is_liked: Boolean(row.is_liked),
    is_bookmarked: Boolean(row.is_bookmarked),
    author: {
      id: Number(row.user_id),
      username: row.author_username,
      display_name: row.author_display_name,
      avatar_url: row.author_avatar_url || '',
      avatar_color: row.author_avatar_color || '#4f46e5',
      is_verified: Boolean(row.author_is_verified),
      is_following: Boolean(row.author_is_following),
    },
  };
}

function safeRemoveUpload(fileUrl) {
  if (!fileUrl || !fileUrl.startsWith('/uploads/')) return;
  const filename = path.basename(fileUrl);
  const fullPath = path.join(UPLOADS_DIR, filename);
  if (fs.existsSync(fullPath)) {
    try {
      fs.unlinkSync(fullPath);
    } catch {
      // Ignore cleanup errors
    }
  }
}

module.exports = {
  UPLOADS_DIR,
  upload,
  toIsoUtc,
  sanitizeUrl,
  formatUserPublic,
  getPostSelectQuery,
  formatPost,
  safeRemoveUpload,
};
