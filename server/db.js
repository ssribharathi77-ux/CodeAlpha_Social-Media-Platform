const fs = require('fs');
const path = require('path');
const { DatabaseSync } = require('node:sqlite');
const { hashPassword } = require('./auth');

const DATA_DIR = path.join(__dirname, '..', 'data');
const DB_PATH = path.join(DATA_DIR, 'social.db');

function initDatabase() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }

  const db = new DatabaseSync(DB_PATH);
  db.exec('PRAGMA foreign_keys = ON;');
  db.exec('PRAGMA journal_mode = WAL;');

  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT NOT NULL UNIQUE COLLATE NOCASE,
      email TEXT NOT NULL UNIQUE COLLATE NOCASE,
      password_hash TEXT NOT NULL,
      display_name TEXT NOT NULL,
      bio TEXT NOT NULL DEFAULT '',
      location TEXT NOT NULL DEFAULT '',
      website TEXT NOT NULL DEFAULT '',
      avatar_url TEXT NOT NULL DEFAULT '',
      avatar_color TEXT NOT NULL DEFAULT '#4f46e5',
      cover_theme TEXT NOT NULL DEFAULT 'aurora',
      is_verified INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS posts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      content TEXT NOT NULL,
      image_url TEXT NOT NULL DEFAULT '',
      topic TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS comments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      post_id INTEGER NOT NULL,
      user_id INTEGER NOT NULL,
      content TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (post_id) REFERENCES posts(id) ON DELETE CASCADE,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS likes (
      user_id INTEGER NOT NULL,
      post_id INTEGER NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      PRIMARY KEY (user_id, post_id),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY (post_id) REFERENCES posts(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS bookmarks (
      user_id INTEGER NOT NULL,
      post_id INTEGER NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      PRIMARY KEY (user_id, post_id),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY (post_id) REFERENCES posts(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS follows (
      follower_id INTEGER NOT NULL,
      following_id INTEGER NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      PRIMARY KEY (follower_id, following_id),
      CHECK (follower_id != following_id),
      FOREIGN KEY (follower_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY (following_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS notifications (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      recipient_id INTEGER NOT NULL,
      actor_id INTEGER NOT NULL,
      type TEXT NOT NULL CHECK (type IN ('like', 'comment', 'follow')),
      post_id INTEGER,
      is_read INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (recipient_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY (actor_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY (post_id) REFERENCES posts(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_posts_user ON posts(user_id);
    CREATE INDEX IF NOT EXISTS idx_posts_created ON posts(created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_comments_post ON comments(post_id, created_at ASC);
    CREATE INDEX IF NOT EXISTS idx_likes_post ON likes(post_id);
    CREATE INDEX IF NOT EXISTS idx_follows_follower ON follows(follower_id);
    CREATE INDEX IF NOT EXISTS idx_follows_following ON follows(following_id);
    CREATE INDEX IF NOT EXISTS idx_notifications_recipient ON notifications(recipient_id, created_at DESC);
  `);

  seedIfEmpty(db);
  return db;
}

function minutesAgo(mins) {
  return new Date(Date.now() - mins * 60 * 1000)
    .toISOString()
    .slice(0, 19)
    .replace('T', ' ');
}

function seedIfEmpty(db) {
  const row = db.prepare('SELECT COUNT(*) AS count FROM users').get();
  if (row.count > 0) return;

  const insertUser = db.prepare(`
    INSERT INTO users (username, email, password_hash, display_name, bio, location, website, avatar_color, cover_theme, is_verified, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const demoPasswordHash = hashPassword('orbit123');

  const users = [
    [
      'maya',
      'maya@orbit.app',
      demoPasswordHash,
      'Maya Lin',
      'Product designer obsessed with clean typography, micro-interactions, and pour-over coffee.',
      'San Francisco, CA',
      'https://mayalin.design',
      '#4f46e5',
      'aurora',
      1,
      minutesAgo(60 * 24 * 120),
    ],
    [
      'arjun',
      'arjun@orbit.app',
      demoPasswordHash,
      'Arjun Mehta',
      'Full-stack developer building fast web apps & developer tools. Sharing daily engineering notes.',
      'Bengaluru, IN',
      'https://arjunmehta.dev',
      '#0d9488',
      'ocean',
      1,
      minutesAgo(60 * 24 * 95),
    ],
    [
      'sofia',
      'sofia@orbit.app',
      demoPasswordHash,
      'Sofia Alvarez',
      'Landscape photographer & weekend trail runner. Chasing golden hour across mountain ridges.',
      'Denver, CO',
      'https://sofiaframes.photo',
      '#ea580c',
      'sunset',
      0,
      minutesAgo(60 * 24 * 72),
    ],
    [
      'noah',
      'noah@orbit.app',
      demoPasswordHash,
      'Noah Brooks',
      'Creative technologist & indie maker. Experimenting with generative art, audio synthesis, and CSS.',
      'Brooklyn, NY',
      'https://noahbrooks.studio',
      '#db2777',
      'berry',
      1,
      minutesAgo(60 * 24 * 50),
    ],
    [
      'elena',
      'elena@orbit.app',
      demoPasswordHash,
      'Elena Rostova',
      'Science writer & minimalist desk curator. Turning complex systems into calm visual stories.',
      'Berlin, DE',
      'https://elenarostova.org',
      '#2563eb',
      'slate',
      0,
      minutesAgo(60 * 24 * 30),
    ],
  ];

  const userIds = {};
  for (const u of users) {
    const res = insertUser.run(...u);
    userIds[u[0]] = Number(res.lastInsertRowid);
  }

  const insertPost = db.prepare(`
    INSERT INTO posts (user_id, content, image_url, topic, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?)
  `);

  const posts = [
    {
      author: 'maya',
      content: 'Just finished iterating on a calm three-column layout for our latest web app. Removing unnecessary borders and letting subtle surface elevation do the heavy lifting makes everything feel twice as breathable. #design #ui',
      image_url: '/assets/scene-studio.svg',
      topic: 'Design',
      minsAgo: 38,
    },
    {
      author: 'sofia',
      content: 'Woke up at 4:45 AM for this ridge view above the clouds. Ten minutes after sunrise the whole valley turned warm amber and peach. Worth every freezing step! #photography #nature',
      image_url: '/assets/scene-sunrise.svg',
      topic: 'Photography',
      minsAgo: 115,
    },
    {
      author: 'arjun',
      content: 'Hot take: SQLite + server-side parameterized queries handles way more real-world traffic than most side projects will ever need. Zero container juggling, instant backups, and sub-millisecond reads. #webdev #engineering',
      image_url: '',
      topic: 'Engineering',
      minsAgo: 210,
    },
    {
      author: 'noah',
      content: 'Spent the afternoon sketching geometric gradients and orbital symmetry compositions. There is something deeply satisfying about simple shapes layered with thoughtful spacing. #creative #art',
      image_url: '/assets/scene-orbit.svg',
      topic: 'Creative',
      minsAgo: 340,
    },
    {
      author: 'elena',
      content: 'Weekly reading tip: whenever you build a feature, try writing the empty state first. It forces you to design the onboarding moment with real empathy instead of leaving an awkward blank box. #product #design',
      image_url: '',
      topic: 'Design',
      minsAgo: 620,
    },
    {
      author: 'arjun',
      content: 'Shipped keyboard shortcuts and dark mode persistence to my weekend app today. Small quality-of-life touches like respecting prefers-color-scheme immediately make a project feel finished. #webdev #javascript',
      image_url: '',
      topic: 'Engineering',
      minsAgo: 1120,
    },
    {
      author: 'maya',
      content: 'Morning reminder: drink some water, stretch your shoulders, and close the 37 browser tabs you promised to read last Tuesday. @elena would approve of this minimalism.',
      image_url: '',
      topic: 'Lifestyle',
      minsAgo: 1580,
    },
  ];

  const postIds = [];
  for (const p of posts) {
    const ts = minutesAgo(p.minsAgo);
    const res = insertPost.run(userIds[p.author], p.content, p.image_url, p.topic, ts, ts);
    postIds.push(Number(res.lastInsertRowid));
  }

  // Follow graph
  const insertFollow = db.prepare(`
    INSERT OR IGNORE INTO follows (follower_id, following_id, created_at) VALUES (?, ?, ?)
  `);
  const follows = [
    ['maya', 'arjun'],
    ['maya', 'sofia'],
    ['maya', 'noah'],
    ['arjun', 'maya'],
    ['arjun', 'elena'],
    ['sofia', 'maya'],
    ['sofia', 'noah'],
    ['noah', 'maya'],
    ['noah', 'arjun'],
    ['noah', 'sofia'],
    ['elena', 'maya'],
    ['elena', 'arjun'],
  ];
  for (const [f1, f2] of follows) {
    insertFollow.run(userIds[f1], userIds[f2], minutesAgo(1800));
  }

  // Likes
  const insertLike = db.prepare(`
    INSERT OR IGNORE INTO likes (user_id, post_id, created_at) VALUES (?, ?, ?)
  `);
  const likePairs = [
    ['arjun', 0], ['sofia', 0], ['noah', 0], ['elena', 0],
    ['maya', 1], ['arjun', 1], ['noah', 1],
    ['maya', 2], ['elena', 2], ['noah', 2],
    ['maya', 3], ['sofia', 3], ['elena', 3],
    ['maya', 4], ['arjun', 4],
    ['maya', 5], ['noah', 5],
    ['sofia', 6], ['elena', 6],
  ];
  for (const [u, postIdx] of likePairs) {
    insertLike.run(userIds[u], postIds[postIdx], minutesAgo(30));
  }

  // Comments
  const insertComment = db.prepare(`
    INSERT INTO comments (post_id, user_id, content, created_at) VALUES (?, ?, ?, ?)
  `);
  const comments = [
    [0, 'arjun', 'Love how calm this feels! Elevation beats heavy borders every single time.', 25],
    [0, 'noah', 'The spacing rhythm is spot on. Are you using CSS custom properties for the surface tokens?', 14],
    [1, 'maya', 'Those warm tones across the clouds are unreal! Incredible frame, Sofia.', 92],
    [1, 'elena', 'Instant desktop wallpaper energy right here.', 74],
    [2, 'maya', '100% agree. Local SQLite makes development velocity feel magical.', 165],
    [2, 'noah', 'And with Node 24 having node:sqlite built in, there is not even a compile step anymore.', 120],
    [3, 'sofia', 'The subtle glow behind the orbital rings looks awesome.', 290],
    [4, 'arjun', 'Stealing that empty-state-first tip for my next sprint!', 510],
    [6, 'elena', 'Feeling personally called out about those 37 tabs, haha.', 1400],
  ];
  for (const [postIdx, author, content, mins] of comments) {
    insertComment.run(postIds[postIdx], userIds[author], content, minutesAgo(mins));
  }

  // Notifications for Maya so the badge feels alive on first demo login
  const insertNotif = db.prepare(`
    INSERT INTO notifications (recipient_id, actor_id, type, post_id, is_read, created_at)
    VALUES (?, ?, ?, ?, ?, ?)
  `);
  insertNotif.run(userIds.maya, userIds.arjun, 'comment', postIds[0], 0, minutesAgo(25));
  insertNotif.run(userIds.maya, userIds.noah, 'comment', postIds[0], 0, minutesAgo(14));
  insertNotif.run(userIds.maya, userIds.sofia, 'like', postIds[0], 0, minutesAgo(30));
  insertNotif.run(userIds.maya, userIds.elena, 'follow', null, 1, minutesAgo(1800));
}

module.exports = { initDatabase, DB_PATH };
