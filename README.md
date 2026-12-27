# Orbit — Mini Social Media Platform

A full-stack social media web application built with **HTML, CSS, JavaScript**, **Express.js**, and **SQLite** (`node:sqlite`).

## Features

- **User Profiles & Authentication**
  - Register, sign in, and sign out with salted `scrypt` password hashing and HMAC-SHA256 `HttpOnly` session cookies.
  - Customizable profiles with cover banner themes, avatar colors, image avatar uploads, bio, location, and website links.
  - Profile tabs for **Posts**, **Media**, **Likes**, and private **Saved** posts.
  - Quick demo sign-in chips on the login modal (`@maya`, `@arjun`, `@sofia` — password: `orbit123`).

- **Posts & Comments**
  - Create posts with text (live 500-character counter), topic tags, and optional image uploads (supports drag-and-drop, preview, and lightbox zoom).
  - Edit and delete your own posts.
  - Clickable `#hashtags` and `@mentions` parsed safely into links.
  - Inline expandable comment threads on every post with live comment creation and deletion (by comment author or post owner).

- **Like, Bookmark & Follow System**
  - Optimistic animated Like / Unlike toggle synced with the database.
  - Bookmark / Save posts into a private Saved view.
  - Follow / Unfollow users from profiles, Explore search results, follower/following modals, and the **Who to follow** sidebar.
  - Live **Followers** and **Following** modal lists.
  - **Activity (Notifications)** tab for likes, comments, and new followers with unread count badge.

- **Modern Responsive UI**
  - Clean 3-column desktop layout that adapts cleanly to tablet and mobile (with sticky bottom navigation).
  - Persistent **Light / Dark mode** toggle respecting system preference.
  - Real-time **Explore** page with search and topic filters.

## Project Structure

```text
CodeAlpha2/
├── package.json
├── data/                    # Auto-created SQLite database (social.db)
├── uploads/                 # Auto-created directory for uploaded images
├── server/
│   ├── server.js            # Express app entry point & static serving
│   ├── db.js                # SQLite schema initialization & sample seed data
│   ├── auth.js              # scrypt hashing & HMAC session cookie middleware
│   ├── utils.js             # Multer upload validation & query formatters
│   └── routes/
│       ├── auth.js          # /api/auth/*
│       ├── users.js         # /api/users/*
│       ├── posts.js         # /api/posts/*
│       └── comments.js      # /api/posts/:postId/comments/*
└── public/
    ├── index.html
    ├── css/styles.css
    ├── js/
    │   ├── api.js
    │   ├── ui.js
    │   └── app.js
    └── assets/              # Bundled SVG illustrations for seeded posts
```

## Database Schema

SQLite database (`data/social.db`) with foreign keys enabled and WAL journaling:
- `users` — accounts, profile metadata, avatar & cover theme
- `posts` — post content, optional image, topic tag, timestamps
- `comments` — post comments linked to `posts` and `users`
- `likes` — composite PK `(user_id, post_id)`
- `bookmarks` — composite PK `(user_id, post_id)`
- `follows` — composite PK `(follower_id, following_id)` with self-follow check
- `notifications` — likes, comments, and follow activity with read status

## Quick Start

**Requirements:** Node.js `>= 22.5.0` (tested on Node `v24.21.0`, which includes built-in `node:sqlite`).

```bash
npm install
npm start
```

Open **http://localhost:3001** in your browser.

To reset the database back to the initial seeded sample data:

```bash
npm run reset-db
npm start
```

### Demo Accounts

All seeded accounts share the password **`orbit123`**:
- `@maya` — Maya Lin (Product Designer)
- `@arjun` — Arjun Mehta (Full-stack Developer)
- `@sofia` — Sofia Alvarez (Photographer)
- `@noah` — Noah Brooks (Creative Technologist)
- `@elena` — Elena Rostova (Science Writer)

## API Overview

| Method | Endpoint | Description |
| --- | --- | --- |
| `POST` | `/api/auth/register` | Create account & start session |
| `POST` | `/api/auth/login` | Sign in with username/email & password |
| `POST` | `/api/auth/logout` | Clear session cookie |
| `GET` | `/api/auth/me` | Current authenticated user & unread count |
| `GET` | `/api/users/:username` | Public user profile & stats |
| `PUT` | `/api/users/me` | Update profile details or upload avatar |
| `POST` | `/api/users/:username/follow` | Follow / unfollow toggle |
| `GET` | `/api/users/:username/followers` | Followers list |
| `GET` | `/api/users/:username/following` | Following list |
| `GET` | `/api/users/suggestions` | Suggested accounts to follow |
| `GET` | `/api/users/notifications` | Activity notifications |
| `GET` | `/api/posts` | Feed (`forYou`, `following`, `explore`, `bookmarks`, search, topic, author tabs) |
| `POST` | `/api/posts` | Create post (with optional image) |
| `PUT` | `/api/posts/:id` | Edit own post |
| `DELETE` | `/api/posts/:id` | Delete own post |
| `POST` | `/api/posts/:id/like` | Like / unlike toggle |
| `POST` | `/api/posts/:id/bookmark` | Save / unsave toggle |
| `GET` | `/api/posts/:postId/comments` | List comments on a post |
| `POST` | `/api/posts/:postId/comments` | Add a comment |
| `DELETE` | `/api/posts/:postId/comments/:commentId` | Delete a comment |
