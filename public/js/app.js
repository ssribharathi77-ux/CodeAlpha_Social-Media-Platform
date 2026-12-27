/* Orbit Social Platform — Frontend Application Controller */
(function () {
  const TOPICS = ['Design', 'Engineering', 'Photography', 'Creative', 'Lifestyle', 'News'];
  const AVATAR_COLORS = ['#4f46e5', '#0d9488', '#ea580c', '#db2777', '#2563eb', '#7c3aed', '#059669'];
  const COVER_THEMES = ['aurora', 'ocean', 'sunset', 'berry', 'slate'];

  const state = {
    user: null,
    unreadNotifications: 0,
    view: 'home',
    homeTab: 'forYou',
    profileUsername: null,
    profileData: null,
    profileTab: 'posts',
    exploreQuery: '',
    exploreTopic: '',
    exploreUsers: [],
    posts: [],
    openComments: new Map(), // postId -> comment[]
    loadingComments: new Set(),
    suggestions: [],
    topics: [],
    notifications: [],
    composerFile: null,
    composerPreviewUrl: '',
    modalComposerFile: null,
    modalComposerPreviewUrl: '',
    renderSeq: 0,
  };

  /* --------------------------------------------------------------------------
     Theme Management
     -------------------------------------------------------------------------- */
  function isDark() {
    return document.documentElement.getAttribute('data-theme') === 'dark';
  }

  function updateThemeUI() {
    const dark = isDark();
    const themeIcon = document.getElementById('themeIcon');
    const themeLabel = document.getElementById('themeLabel');
    const mobileThemeBtn = document.getElementById('mobileThemeBtn');
    if (themeIcon) themeIcon.innerHTML = dark ? Icons.sun : Icons.moon;
    if (themeLabel) themeLabel.textContent = dark ? 'Light mode' : 'Dark mode';
    if (mobileThemeBtn) mobileThemeBtn.innerHTML = dark ? Icons.sun : Icons.moon;
  }

  function toggleTheme() {
    if (isDark()) {
      document.documentElement.removeAttribute('data-theme');
      localStorage.setItem('orbit_theme', 'light');
    } else {
      document.documentElement.setAttribute('data-theme', 'dark');
      localStorage.setItem('orbit_theme', 'dark');
    }
    updateThemeUI();
  }

  /* --------------------------------------------------------------------------
     Navigation & Hash Routing
     -------------------------------------------------------------------------- */
  function parseHash() {
    const raw = window.location.hash.replace(/^#/, '') || 'home';
    if (raw.startsWith('profile/')) {
      const username = decodeURIComponent(raw.slice('profile/'.length)).replace(/^@/, '');
      return { view: 'profile', username: username || (state.user ? state.user.username : 'maya') };
    }
    if (['home', 'explore', 'notifications', 'bookmarks'].includes(raw)) {
      return { view: raw, username: null };
    }
    return { view: 'home', username: null };
  }

  function navigate(view, opts = {}) {
    if (opts.topic !== undefined) state.exploreTopic = opts.topic;
    if (opts.q !== undefined) state.exploreQuery = opts.q;

    if ((view === 'notifications' || view === 'bookmarks') && !state.user) {
      openAuthModal('login');
      return;
    }

    let hash = `#${view}`;
    if (view === 'profile') {
      const username = opts.username || (state.user && state.user.username) || 'maya';
      state.profileUsername = username;
      state.profileTab = 'posts';
      hash = `#profile/${encodeURIComponent(username)}`;
    }

    if (window.location.hash !== hash) {
      window.location.hash = hash;
    } else {
      applyRoute(view, opts.username || state.profileUsername);
    }
  }

  function applyRoute(view, username) {
    state.view = view;
    if (view === 'profile') {
      state.profileUsername = username || (state.user && state.user.username) || 'maya';
    }
    renderNav();
    renderMain();
    window.scrollTo({ top: 0, behavior: 'instant' });
  }

  /* --------------------------------------------------------------------------
     Shell Chrome Rendering (Nav, Account Card, Right Sidebar)
     -------------------------------------------------------------------------- */
  function renderNav() {
    const desktopNav = document.getElementById('desktopNav');
    const mobileNav = document.getElementById('mobileNav');
    const railAccountSlot = document.getElementById('railAccountSlot');
    const mobileAuthSlot = document.getElementById('mobileAuthSlot');
    const railComposeBtn = document.getElementById('railComposeBtn');
    const railComposeIcon = document.getElementById('railComposeIcon');
    const sidebarSearchIcon = document.getElementById('sidebarSearchIcon');

    if (railComposeIcon) railComposeIcon.innerHTML = Icons.plus;
    if (sidebarSearchIcon) sidebarSearchIcon.innerHTML = Icons.search;
    if (railComposeBtn) {
      railComposeBtn.style.display = state.user ? 'inline-flex' : 'none';
    }

    const badgeHtml =
      state.unreadNotifications > 0
        ? `<span class="nav-badge">${state.unreadNotifications > 9 ? '9+' : state.unreadNotifications}</span>`
        : '';

    const isOwnProfile =
      state.view === 'profile' &&
      state.user &&
      state.profileUsername &&
      state.profileUsername.toLowerCase() === state.user.username.toLowerCase();

    const items = [
      { id: 'home', label: 'Home', icon: Icons.home },
      { id: 'explore', label: 'Explore', icon: Icons.explore },
      { id: 'notifications', label: 'Activity', icon: Icons.bell, badge: badgeHtml },
      { id: 'bookmarks', label: 'Saved', icon: Icons.bookmark },
      ...(state.user
        ? [{ id: 'profile', label: 'Profile', icon: Icons.user, active: isOwnProfile }]
        : []),
    ];

    desktopNav.innerHTML = items
      .map((item) => {
        const active = item.active !== undefined ? item.active : state.view === item.id;
        return `
        <button class="nav-item ${active ? 'active' : ''}" data-nav="${item.id}" type="button">
          <span class="nav-icon">${item.icon}${item.badge || ''}</span>
          <span class="nav-label">${item.label}</span>
        </button>`;
      })
      .join('');

    mobileNav.innerHTML = `
      <button class="mobile-nav-btn ${state.view === 'home' ? 'active' : ''}" data-nav="home" type="button">
        <span class="nav-icon">${Icons.home}</span><span>Home</span>
      </button>
      <button class="mobile-nav-btn ${state.view === 'explore' ? 'active' : ''}" data-nav="explore" type="button">
        <span class="nav-icon">${Icons.explore}</span><span>Explore</span>
      </button>
      ${
        state.user
          ? `<button class="mobile-nav-btn" id="mobileComposeBtn" type="button" aria-label="New post">
              <span class="brand-mark" style="width:36px;height:36px;border-radius:50%;box-shadow:none">${Icons.plus}</span>
            </button>`
          : ''
      }
      <button class="mobile-nav-btn ${state.view === 'notifications' ? 'active' : ''}" data-nav="notifications" type="button">
        <span class="nav-icon">${Icons.bell}${badgeHtml}</span><span>Activity</span>
      </button>
      <button class="mobile-nav-btn ${isOwnProfile ? 'active' : ''}" data-nav="${state.user ? 'profile' : 'login'}" type="button">
        <span class="nav-icon">${Icons.user}</span><span>${state.user ? 'Profile' : 'Sign in'}</span>
      </button>
    `;

    const mobileComposeBtn = document.getElementById('mobileComposeBtn');
    if (mobileComposeBtn) {
      mobileComposeBtn.addEventListener('click', () => openComposeModal());
    }

    if (state.user) {
      railAccountSlot.innerHTML = `
        <div class="rail-user-card">
          <a href="#profile/${UI.escape(state.user.username)}" data-profile="${UI.escape(state.user.username)}" style="display:flex;align-items:center;gap:10px;min-width:0;flex:1;">
            ${UI.avatar(state.user, 'avatar-sm')}
            <div class="rail-user-info">
              <div class="rail-user-name">${UI.escape(state.user.display_name)} ${UI.verifiedBadge(state.user.is_verified)}</div>
              <div class="rail-user-handle">@${UI.escape(state.user.username)}</div>
            </div>
          </a>
          <button class="icon-btn" id="logoutBtn" title="Sign out" aria-label="Sign out">${Icons.logout}</button>
        </div>
      `;
      mobileAuthSlot.innerHTML = `
        <button class="icon-btn" data-profile="${UI.escape(state.user.username)}" aria-label="My profile" style="padding:0">
          ${UI.avatar(state.user, 'avatar-xs')}
        </button>
      `;
    } else {
      railAccountSlot.innerHTML = `
        <button class="btn btn-primary btn-block" id="railLoginBtn" type="button">Sign in</button>
      `;
      mobileAuthSlot.innerHTML = `
        <button class="btn btn-primary btn-sm" id="mobileLoginBtn" type="button">Sign in</button>
      `;
    }

    const logoutBtn = document.getElementById('logoutBtn');
    if (logoutBtn) logoutBtn.addEventListener('click', handleLogout);
    const railLoginBtn = document.getElementById('railLoginBtn');
    if (railLoginBtn) railLoginBtn.addEventListener('click', () => openAuthModal('login'));
    const mobileLoginBtn = document.getElementById('mobileLoginBtn');
    if (mobileLoginBtn) mobileLoginBtn.addEventListener('click', () => openAuthModal('login'));
  }

  async function refreshSidebar() {
    try {
      const [topicsRes, suggRes] = await Promise.all([API.getTopics(), API.getSuggestions()]);
      state.topics = topicsRes.topics || [];
      state.suggestions = suggRes.users || [];
      renderSidebar();
    } catch {
      // Keep existing sidebar quietly on network blip
    }
  }

  function renderSidebar() {
    const topicsEl = document.getElementById('trendingTopics');
    const suggEl = document.getElementById('suggestionsList');

    if (topicsEl) {
      if (state.topics.length === 0) {
        topicsEl.innerHTML = `<p style="font-size:0.84rem;color:var(--text-muted);margin:0">No topics yet.</p>`;
      } else {
        topicsEl.innerHTML = state.topics
          .map(
            (t) => `
          <button class="topic-row ${state.view === 'explore' && state.exploreTopic.toLowerCase() === t.topic.toLowerCase() ? 'active' : ''}"
                  data-topic="${UI.escape(t.topic)}" type="button">
            <span class="topic-row-name">#${UI.escape(t.topic)}</span>
            <span class="topic-row-count">${t.count} ${t.count === 1 ? 'post' : 'posts'}</span>
          </button>`
          )
          .join('');
      }
    }

    if (suggEl) {
      if (state.suggestions.length === 0) {
        suggEl.innerHTML = `<p style="font-size:0.84rem;color:var(--text-muted);margin:0">You're all caught up!</p>`;
      } else {
        suggEl.innerHTML = state.suggestions
          .map((u) => {
            const isMe = state.user && state.user.id === u.id;
            return `
            <div class="user-row">
              <div data-profile="${UI.escape(u.username)}" style="cursor:pointer">${UI.avatar(u, 'avatar-sm')}</div>
              <div class="user-row-info" data-profile="${UI.escape(u.username)}">
                <div class="user-row-name">${UI.escape(u.display_name)} ${UI.verifiedBadge(u.is_verified)}</div>
                <div class="user-row-handle">@${UI.escape(u.username)}</div>
              </div>
              ${
                isMe
                  ? ''
                  : `<button class="btn btn-sm btn-follow ${u.is_following ? 'following' : 'btn-primary'}"
                             data-follow-user="${UI.escape(u.username)}" type="button">
                      ${u.is_following ? 'Following' : 'Follow'}
                    </button>`
              }
            </div>`;
          })
          .join('');
      }
    }
  }

  /* --------------------------------------------------------------------------
     Main Content Views
     -------------------------------------------------------------------------- */
  async function renderMain() {
    const seq = ++state.renderSeq;
    const container = document.getElementById('mainContent');

    if (state.view === 'home') {
      await renderHomeView(container, seq);
    } else if (state.view === 'explore') {
      await renderExploreView(container, seq);
    } else if (state.view === 'notifications') {
      await renderNotificationsView(container, seq);
    } else if (state.view === 'bookmarks') {
      await renderBookmarksView(container, seq);
    } else if (state.view === 'profile') {
      await renderProfileView(container, seq);
    }
  }

  async function renderHomeView(container, seq) {
    const welcomeHtml = state.user
      ? ''
      : `
      <div class="welcome-banner">
        <div>
          <h2>Welcome to Orbit</h2>
          <p>Share ideas, follow creators you admire, and join calm, thoughtful conversations.</p>
        </div>
        <div class="welcome-actions">
          <button class="btn btn-white" id="bannerSignupBtn" type="button">Create account</button>
          <button class="btn btn-white-ghost" id="bannerLoginBtn" type="button">Sign in</button>
        </div>
      </div>`;

    const composerHtml = state.user ? renderInlineComposer() : '';

    container.innerHTML = `
      <div class="feed-header">
        <div class="feed-header-card">
          <div class="feed-title-row">
            <div>
              <h1>Home</h1>
              <div class="feed-subtitle">${state.homeTab === 'following' ? 'Posts from people you follow' : 'Latest stories across Orbit'}</div>
            </div>
          </div>
          <div class="tabs-bar">
            <button class="tab-btn ${state.homeTab === 'forYou' ? 'active' : ''}" data-home-tab="forYou" type="button">For you</button>
            <button class="tab-btn ${state.homeTab === 'following' ? 'active' : ''}" data-home-tab="following" type="button">Following</button>
          </div>
        </div>
      </div>
      ${welcomeHtml}
      ${composerHtml}
      <div id="feedPostsSlot">${UI.renderSkeletons(3)}</div>
    `;

    const bannerSignup = document.getElementById('bannerSignupBtn');
    const bannerLogin = document.getElementById('bannerLoginBtn');
    if (bannerSignup) bannerSignup.addEventListener('click', () => openAuthModal('register'));
    if (bannerLogin) bannerLogin.addEventListener('click', () => openAuthModal('login'));
    if (state.user) wireInlineComposer();

    if (state.homeTab === 'following' && !state.user) {
      document.getElementById('feedPostsSlot').innerHTML = renderEmptyState(
        Icons.userPlus,
        'Sign in to see your Following feed',
        'Follow creators across Orbit to curate your own personal stream of updates.',
        `<button class="btn btn-primary" id="emptySignInBtn" type="button">Sign in</button>`
      );
      const btn = document.getElementById('emptySignInBtn');
      if (btn) btn.addEventListener('click', () => openAuthModal('login'));
      return;
    }

    try {
      const res = await API.getPosts({ feed: state.homeTab });
      if (seq !== state.renderSeq) return;
      state.posts = res.posts || [];
      renderPostsList(
        document.getElementById('feedPostsSlot'),
        state.posts,
        state.homeTab === 'following'
          ? {
              icon: Icons.userPlus,
              title: 'Your Following feed is quiet',
              text: 'Follow a few people from the sidebar or Explore page to see their latest posts here.',
              action: `<button class="btn btn-primary" data-nav="explore" type="button">Explore people</button>`,
            }
          : {
              icon: Icons.sparkles,
              title: 'No posts yet',
              text: 'Be the first to share a thought, photo, or idea with the community.',
            }
      );
    } catch (err) {
      if (seq !== state.renderSeq) return;
      UI.toast(err.message, 'error');
    }
  }

  async function renderExploreView(container, seq) {
    const pills = ['', ...TOPICS];
    container.innerHTML = `
      <div class="feed-header">
        <div class="feed-header-card" style="padding:14px 18px">
          <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:12px">
            <div>
              <h1 style="margin:0;font-size:1.2rem;font-weight:800">Explore</h1>
              <div class="feed-subtitle">Discover trending conversations and creators</div>
            </div>
            ${
              state.exploreQuery || state.exploreTopic
                ? `<button class="btn btn-secondary btn-sm" id="clearExploreBtn" type="button">Clear</button>`
                : ''
            }
          </div>
          <div class="search-box">
            <span class="search-icon">${Icons.search}</span>
            <input type="search" id="exploreSearchInput" value="${UI.escape(state.exploreQuery)}"
                   placeholder="Search posts, people, or #tags..." autocomplete="off" />
          </div>
        </div>
      </div>
      <div class="filter-pills">
        ${pills
          .map(
            (t) => `
          <button class="pill-btn ${state.exploreTopic.toLowerCase() === t.toLowerCase() ? 'active' : ''}"
                  data-explore-topic="${UI.escape(t)}" type="button">
            ${t ? `#${UI.escape(t)}` : 'All topics'}
          </button>`
          )
          .join('')}
      </div>
      <div id="explorePeopleSlot"></div>
      <div id="explorePostsSlot">${UI.renderSkeletons(3)}</div>
    `;

    const clearBtn = document.getElementById('clearExploreBtn');
    if (clearBtn) {
      clearBtn.addEventListener('click', () => {
        state.exploreQuery = '';
        state.exploreTopic = '';
        const s = document.getElementById('sidebarSearchInput');
        if (s) s.value = '';
        renderMain();
        renderSidebar();
      });
    }

    const input = document.getElementById('exploreSearchInput');
    let debounce;
    input.addEventListener('input', () => {
      clearTimeout(debounce);
      debounce = setTimeout(() => {
        state.exploreQuery = input.value.trim();
        const s = document.getElementById('sidebarSearchInput');
        if (s) s.value = state.exploreQuery;
        loadExploreResults(state.renderSeq);
      }, 260);
    });

    await loadExploreResults(seq);
  }

  async function loadExploreResults(seq) {
    const peopleSlot = document.getElementById('explorePeopleSlot');
    const postsSlot = document.getElementById('explorePostsSlot');
    if (!postsSlot) return;

    try {
      const promises = [
        API.getPosts({
          feed: 'explore',
          q: state.exploreQuery,
          topic: state.exploreTopic,
        }),
      ];
      if (state.exploreQuery) {
        promises.push(API.searchUsers(state.exploreQuery));
      }

      const [postsRes, usersRes] = await Promise.all(promises);
      if (seq !== state.renderSeq) return;

      state.posts = postsRes.posts || [];
      state.exploreUsers = usersRes ? usersRes.users || [] : [];

      if (peopleSlot) {
        if (state.exploreQuery && state.exploreUsers.length > 0) {
          peopleSlot.innerHTML = `
            <div class="sidebar-card" style="margin-bottom:14px">
              <div class="sidebar-card-head"><h3>People matching “${UI.escape(state.exploreQuery)}”</h3></div>
              <div class="suggestions-list">
                ${state.exploreUsers.map((u) => renderUserRow(u, true)).join('')}
              </div>
            </div>
          `;
        } else {
          peopleSlot.innerHTML = '';
        }
      }

      renderPostsList(postsSlot, state.posts, {
        icon: Icons.search,
        title: 'No matching posts found',
        text: 'Try a different keyword or browse another topic filter.',
      });
    } catch (err) {
      if (seq !== state.renderSeq) return;
      UI.toast(err.message, 'error');
    }
  }

  async function renderNotificationsView(container, seq) {
    container.innerHTML = `
      <div class="feed-header">
        <div class="feed-header-card">
          <div class="feed-title-row">
            <div>
              <h1>Activity</h1>
              <div class="feed-subtitle">Likes, comments, and new followers</div>
            </div>
            <button class="btn btn-secondary btn-sm" id="markAllReadBtn" type="button">Mark all read</button>
          </div>
        </div>
      </div>
      <div id="notifSlot">${UI.renderSkeletons(2)}</div>
    `;

    try {
      const res = await API.getNotifications();
      if (seq !== state.renderSeq) return;
      state.notifications = res.notifications || [];
      state.unreadNotifications = res.unread_count || 0;
      renderNav();

      const slot = document.getElementById('notifSlot');
      if (state.notifications.length === 0) {
        slot.innerHTML = renderEmptyState(
          Icons.bell,
          'No activity yet',
          'When someone likes your post, leaves a comment, or follows you, it will appear right here.'
        );
      } else {
        slot.innerHTML = `
          <div class="notif-list">
            ${state.notifications
              .map((n) => {
                const iconMap = {
                  like: Icons.heartFill,
                  comment: Icons.comment,
                  follow: Icons.userPlus,
                };
                const verbMap = {
                  like: 'liked your post',
                  comment: 'commented on your post',
                  follow: 'started following you',
                };
                return `
                <div class="notif-item ${n.is_read ? '' : 'unread'}" data-profile="${UI.escape(n.actor.username)}">
                  <span class="notif-type-badge ${UI.escape(n.type)}">${iconMap[n.type] || Icons.bell}</span>
                  ${UI.avatar(n.actor, 'avatar-sm')}
                  <div class="notif-body">
                    <div>
                      <strong>${UI.escape(n.actor.display_name)}</strong>
                      ${UI.verifiedBadge(n.actor.is_verified)}
                      <span> ${verbMap[n.type] || 'interacted with you'}</span>
                    </div>
                    ${n.post_excerpt ? `<div class="notif-excerpt">“${UI.escape(n.post_excerpt)}”</div>` : ''}
                    <div class="notif-time">${UI.timeAgo(n.created_at)}</div>
                  </div>
                </div>`;
              })
              .join('')}
          </div>
        `;
      }

      const markBtn = document.getElementById('markAllReadBtn');
      if (markBtn) {
        markBtn.addEventListener('click', async () => {
          await API.markNotificationsRead();
          state.unreadNotifications = 0;
          state.notifications.forEach((n) => (n.is_read = true));
          renderNav();
          document.querySelectorAll('.notif-item.unread').forEach((el) => el.classList.remove('unread'));
          UI.toast('All notifications marked as read.');
        });
      }
    } catch (err) {
      if (seq !== state.renderSeq) return;
      UI.toast(err.message, 'error');
    }
  }

  async function renderBookmarksView(container, seq) {
    container.innerHTML = `
      <div class="feed-header">
        <div class="feed-header-card">
          <div class="feed-title-row">
            <div>
              <h1>Saved posts</h1>
              <div class="feed-subtitle">Your private collection of bookmarked reads</div>
            </div>
          </div>
        </div>
      </div>
      <div id="bookmarksSlot">${UI.renderSkeletons(2)}</div>
    `;

    try {
      const res = await API.getPosts({ feed: 'bookmarks' });
      if (seq !== state.renderSeq) return;
      state.posts = res.posts || [];
      renderPostsList(document.getElementById('bookmarksSlot'), state.posts, {
        icon: Icons.bookmark,
        title: 'Nothing saved yet',
        text: 'Tap the bookmark icon on any post to save it here for later reading.',
        action: `<button class="btn btn-primary" data-nav="home" type="button">Browse feed</button>`,
      });
    } catch (err) {
      if (seq !== state.renderSeq) return;
      UI.toast(err.message, 'error');
    }
  }

  async function renderProfileView(container, seq) {
    container.innerHTML = `<div id="profileHeaderSlot">${UI.renderSkeletons(1)}</div><div id="profilePostsSlot">${UI.renderSkeletons(2)}</div>`;

    try {
      const res = await API.getProfile(state.profileUsername);
      if (seq !== state.renderSeq) return;
      const p = res.user;
      state.profileData = p;

      const isMe = state.user && state.user.id === p.id;
      const actionBtn = isMe
        ? `<button class="btn btn-secondary" id="editProfileBtn" type="button">${Icons.edit}<span>Edit profile</span></button>`
        : `<button class="btn btn-follow ${p.is_following ? 'following' : 'btn-primary'}" data-follow-user="${UI.escape(p.username)}" type="button">
            ${p.is_following ? 'Following' : 'Follow'}
          </button>`;

      document.getElementById('profileHeaderSlot').innerHTML = `
        <div class="profile-card">
          <div class="profile-cover cover-${UI.escape(p.cover_theme || 'aurora')}">
            <button class="profile-cover-back" id="profileBackBtn" aria-label="Go back" type="button">${Icons.back}</button>
          </div>
          <div class="profile-body">
            <div class="profile-avatar-row">
              ${UI.avatar(p, 'avatar-lg')}
              <div>${actionBtn}</div>
            </div>
            <div class="profile-identity">
              <h2>${UI.escape(p.display_name)} ${UI.verifiedBadge(p.is_verified)}</h2>
              <div class="profile-handle">@${UI.escape(p.username)}</div>
            </div>
            ${p.bio ? `<p class="profile-bio">${UI.formatRichText(p.bio)}</p>` : ''}
            <div class="profile-meta-row">
              ${p.location ? `<span class="profile-meta-item">${Icons.mapPin}<span>${UI.escape(p.location)}</span></span>` : ''}
              ${p.website ? `<span class="profile-meta-item">${Icons.link}<a href="${UI.escape(p.website)}" target="_blank" rel="noopener noreferrer">${UI.escape(UI.cleanWebsiteLabel(p.website))}</a></span>` : ''}
              <span class="profile-meta-item">${Icons.calendar}<span>Joined ${UI.joinedDate(p.created_at)}</span></span>
            </div>
            <div class="profile-stats-row">
              <div class="stat-btn" style="cursor:default"><strong id="profilePostsCount">${p.posts_count}</strong><span>Posts</span></div>
              <button class="stat-btn" id="openFollowersBtn" type="button"><strong id="profileFollowersCount">${p.followers_count}</strong><span>Followers</span></button>
              <button class="stat-btn" id="openFollowingBtn" type="button"><strong>${p.following_count}</strong><span>Following</span></button>
            </div>
          </div>
          <div class="tabs-bar">
            <button class="tab-btn ${state.profileTab === 'posts' ? 'active' : ''}" data-profile-tab="posts" type="button">Posts</button>
            <button class="tab-btn ${state.profileTab === 'media' ? 'active' : ''}" data-profile-tab="media" type="button">Media</button>
            <button class="tab-btn ${state.profileTab === 'likes' ? 'active' : ''}" data-profile-tab="likes" type="button">Likes</button>
            ${isMe ? `<button class="tab-btn ${state.profileTab === 'bookmarks' ? 'active' : ''}" data-profile-tab="bookmarks" type="button">Saved</button>` : ''}
          </div>
        </div>
      `;

      document.getElementById('profileBackBtn').addEventListener('click', () => {
        if (window.history.length > 1) window.history.back();
        else navigate('home');
      });
      document.getElementById('openFollowersBtn').addEventListener('click', () => openConnectionsModal(p.username, 'followers'));
      document.getElementById('openFollowingBtn').addEventListener('click', () => openConnectionsModal(p.username, 'following'));
      const editBtn = document.getElementById('editProfileBtn');
      if (editBtn) editBtn.addEventListener('click', openEditProfileModal);

      await loadProfilePosts(seq);
    } catch (err) {
      if (seq !== state.renderSeq) return;
      container.innerHTML = renderEmptyState(
        Icons.user,
        'Profile not found',
        err.message || 'This user does not exist.',
        `<button class="btn btn-primary" data-nav="home" type="button">Back to Home</button>`
      );
    }
  }

  async function loadProfilePosts(seq) {
    const slot = document.getElementById('profilePostsSlot');
    if (!slot || !state.profileData) return;
    slot.innerHTML = UI.renderSkeletons(2);
    try {
      const res = await API.getPosts({
        author: state.profileData.username,
        tab: state.profileTab,
      });
      if (seq !== state.renderSeq) return;
      state.posts = res.posts || [];
      const emptyMessages = {
        posts: { icon: Icons.edit, title: 'No posts yet', text: 'When posts are published here, they will show up in this feed.' },
        media: { icon: Icons.image, title: 'No media posts', text: 'Photos and visual attachments will appear here.' },
        likes: { icon: Icons.heart, title: 'No liked posts', text: 'Posts liked by this profile will appear here.' },
        bookmarks: { icon: Icons.bookmark, title: 'No saved posts', text: 'Bookmarked posts are visible only to you.' },
      };
      renderPostsList(slot, state.posts, emptyMessages[state.profileTab] || emptyMessages.posts);
    } catch (err) {
      if (seq !== state.renderSeq) return;
      UI.toast(err.message, 'error');
    }
  }

  /* --------------------------------------------------------------------------
     Inline Composer
     -------------------------------------------------------------------------- */
  function renderInlineComposer() {
    return `
      <div class="composer-card" id="inlineComposerCard">
        ${UI.avatar(state.user)}
        <form class="composer-body" id="inlineComposerForm">
          <textarea
            class="composer-textarea"
            id="inlineComposerText"
            maxlength="500"
            placeholder="What's happening in your orbit, ${UI.escape(state.user.display_name.split(' ')[0])}?"
          ></textarea>
          <div class="composer-preview ${state.composerPreviewUrl ? '' : 'hidden'}" id="inlinePreviewBox">
            <img id="inlinePreviewImg" src="${UI.escape(state.composerPreviewUrl)}" alt="Upload preview" />
            <button class="composer-preview-remove" id="inlinePreviewRemove" type="button" aria-label="Remove image">&times;</button>
          </div>
          <div class="composer-toolbar">
            <div class="composer-tools">
              <label class="icon-btn" title="Attach image" style="cursor:pointer">
                ${Icons.image}
                <input type="file" id="inlineFileInput" accept="image/jpeg,image/png,image/webp,image/gif" hidden />
              </label>
              <select class="topic-select" id="inlineTopicSelect" aria-label="Topic">
                <option value="">No topic</option>
                ${TOPICS.map((t) => `<option value="${t}">#${t}</option>`).join('')}
              </select>
            </div>
            <div class="composer-right">
              <span class="char-counter" id="inlineCharCounter">0 / 500</span>
              <button class="btn btn-primary btn-sm" id="inlinePostSubmit" type="submit">Post</button>
            </div>
          </div>
        </form>
      </div>
    `;
  }

  function wireInlineComposer() {
    const card = document.getElementById('inlineComposerCard');
    const form = document.getElementById('inlineComposerForm');
    const text = document.getElementById('inlineComposerText');
    const counter = document.getElementById('inlineCharCounter');
    const fileInput = document.getElementById('inlineFileInput');
    const previewBox = document.getElementById('inlinePreviewBox');
    const previewImg = document.getElementById('inlinePreviewImg');
    const previewRemove = document.getElementById('inlinePreviewRemove');
    const topicSelect = document.getElementById('inlineTopicSelect');
    const submitBtn = document.getElementById('inlinePostSubmit');
    if (!form) return;

    function updateCounter() {
      const len = text.value.length;
      counter.textContent = `${len} / 500`;
      counter.classList.toggle('warn', len >= 420 && len < 490);
      counter.classList.toggle('danger', len >= 490);
    }

    function setFile(file) {
      if (!file) return;
      if (!['image/jpeg', 'image/png', 'image/webp', 'image/gif'].includes(file.type)) {
        UI.toast('Please choose a JPG, PNG, WebP, or GIF image.', 'error');
        return;
      }
      if (file.size > 5 * 1024 * 1024) {
        UI.toast('Image must be smaller than 5 MB.', 'error');
        return;
      }
      if (state.composerPreviewUrl) URL.revokeObjectURL(state.composerPreviewUrl);
      state.composerFile = file;
      state.composerPreviewUrl = URL.createObjectURL(file);
      previewImg.src = state.composerPreviewUrl;
      previewBox.classList.remove('hidden');
    }

    function clearFile() {
      if (state.composerPreviewUrl) URL.revokeObjectURL(state.composerPreviewUrl);
      state.composerFile = null;
      state.composerPreviewUrl = '';
      previewImg.src = '';
      previewBox.classList.add('hidden');
      fileInput.value = '';
    }

    text.addEventListener('input', () => {
      updateCounter();
      text.style.height = 'auto';
      text.style.height = Math.max(76, text.scrollHeight) + 'px';
    });

    fileInput.addEventListener('change', () => setFile(fileInput.files[0]));
    previewRemove.addEventListener('click', clearFile);

    // Drag & drop support
    ['dragenter', 'dragover'].forEach((evt) => {
      card.addEventListener(evt, (e) => {
        e.preventDefault();
        card.classList.add('drag-over');
      });
    });
    ['dragleave', 'drop'].forEach((evt) => {
      card.addEventListener(evt, (e) => {
        e.preventDefault();
        card.classList.remove('drag-over');
      });
    });
    card.addEventListener('drop', (e) => {
      const file = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
      if (file) setFile(file);
    });

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const content = text.value.trim();
      if (!content && !state.composerFile) {
        UI.toast('Write something or attach an image first.', 'error');
        return;
      }
      submitBtn.disabled = true;
      submitBtn.textContent = 'Posting...';
      try {
        const fd = new FormData();
        fd.append('content', content);
        fd.append('topic', topicSelect.value);
        if (state.composerFile) fd.append('image', state.composerFile);
        const res = await API.createPost(fd);
        state.posts.unshift(res.post);
        if (state.user) state.user.posts_count = (state.user.posts_count || 0) + 1;
        text.value = '';
        text.style.height = '76px';
        topicSelect.value = '';
        updateCounter();
        clearFile();
        renderPostsList(document.getElementById('feedPostsSlot'), state.posts);
        refreshSidebar();
        UI.toast('Post published!');
      } catch (err) {
        UI.toast(err.message, 'error');
      } finally {
        submitBtn.disabled = false;
        submitBtn.textContent = 'Post';
      }
    });
  }

  /* --------------------------------------------------------------------------
     Post Cards & Comments Rendering
     -------------------------------------------------------------------------- */
  function renderEmptyState(icon, title, text, actionHtml = '') {
    return `
      <div class="empty-state">
        <div class="empty-state-icon">${icon}</div>
        <h3>${UI.escape(title)}</h3>
        <p>${UI.escape(text)}</p>
        ${actionHtml}
      </div>
    `;
  }

  function renderUserRow(u, showBio = false) {
    const isMe = state.user && state.user.id === u.id;
    return `
      <div class="user-row">
        <div data-profile="${UI.escape(u.username)}" style="cursor:pointer">${UI.avatar(u)}</div>
        <div class="user-row-info" data-profile="${UI.escape(u.username)}">
          <div class="user-row-name">${UI.escape(u.display_name)} ${UI.verifiedBadge(u.is_verified)}</div>
          <div class="user-row-handle">@${UI.escape(u.username)}</div>
          ${showBio && u.bio ? `<div class="user-row-bio">${UI.escape(u.bio)}</div>` : ''}
        </div>
        ${
          isMe
            ? ''
            : `<button class="btn btn-sm btn-follow ${u.is_following ? 'following' : 'btn-primary'}"
                       data-follow-user="${UI.escape(u.username)}" type="button">
                ${u.is_following ? 'Following' : 'Follow'}
              </button>`
        }
      </div>
    `;
  }

  function renderPostsList(slot, posts, emptyOpts) {
    if (!slot) return;
    if (!posts || posts.length === 0) {
      slot.innerHTML = renderEmptyState(
        (emptyOpts && emptyOpts.icon) || Icons.sparkles,
        (emptyOpts && emptyOpts.title) || 'No posts to show',
        (emptyOpts && emptyOpts.text) || 'Try refreshing or creating a new post.',
        (emptyOpts && emptyOpts.action) || ''
      );
      return;
    }
    slot.innerHTML = `<div class="posts-list">${posts.map(renderPostCard).join('')}</div>`;
  }

  function renderPostCard(post) {
    const isOwner = state.user && state.user.id === post.author.id;
    const commentsOpen = state.openComments.has(post.id);
    const commentsList = state.openComments.get(post.id) || [];

    return `
      <article class="post-card" data-post-id="${post.id}">
        <div class="post-header">
          <div class="post-author">
            <div data-profile="${UI.escape(post.author.username)}" style="cursor:pointer">${UI.avatar(post.author)}</div>
            <div class="post-author-meta">
              <div class="post-author-name" data-profile="${UI.escape(post.author.username)}">
                ${UI.escape(post.author.display_name)}
                ${UI.verifiedBadge(post.author.is_verified)}
              </div>
              <div class="post-author-sub">
                <span>@${UI.escape(post.author.username)}</span>
                <span>&middot;</span>
                <span title="${UI.escape(post.created_at)}">${UI.timeAgo(post.created_at)}</span>
                ${
                  post.topic
                    ? `<button class="post-topic-pill" data-topic="${UI.escape(post.topic)}" type="button">#${UI.escape(post.topic)}</button>`
                    : ''
                }
              </div>
            </div>
          </div>
          <div class="post-menu">
            ${
              isOwner
                ? `<button class="icon-btn" data-edit-post="${post.id}" title="Edit post" aria-label="Edit post">${Icons.edit}</button>
                   <button class="icon-btn" data-delete-post="${post.id}" title="Delete post" aria-label="Delete post">${Icons.trash}</button>`
                : ''
            }
          </div>
        </div>

        ${post.content ? `<p class="post-content">${UI.formatRichText(post.content)}</p>` : ''}

        ${
          post.image_url
            ? `<div class="post-media" data-lightbox="${UI.escape(post.image_url)}">
                <img src="${UI.escape(post.image_url)}" alt="Post image by ${UI.escape(post.author.display_name)}" loading="lazy" />
              </div>`
            : ''
        }

        <div class="post-actions">
          <div class="post-actions-left">
            <button class="action-btn ${post.is_liked ? 'liked' : ''}" data-like-post="${post.id}" type="button" aria-label="Like post">
              ${post.is_liked ? Icons.heartFill : Icons.heart}
              <span>${post.likes_count}</span>
            </button>
            <button class="action-btn ${commentsOpen ? 'comment-open' : ''}" data-toggle-comments="${post.id}" type="button" aria-label="Comments">
              ${Icons.comment}
              <span>${post.comments_count}</span>
            </button>
            <button class="action-btn" data-share-post="${post.id}" type="button" aria-label="Copy link" title="Copy link">
              ${Icons.share}
            </button>
          </div>
          <button class="action-btn ${post.is_bookmarked ? 'bookmarked' : ''}" data-bookmark-post="${post.id}" type="button" aria-label="Save post" title="Save post">
            ${post.is_bookmarked ? Icons.bookmarkFill : Icons.bookmark}
          </button>
        </div>

        ${commentsOpen ? renderCommentsSection(post, commentsList) : ''}
      </article>
    `;
  }

  function renderCommentsSection(post, comments) {
    const isLoading = state.loadingComments.has(post.id);
    return `
      <div class="comments-section" data-comments-for="${post.id}">
        <div class="comments-list">
          ${
            isLoading
              ? `<div class="comments-empty">Loading comments...</div>`
              : comments.length === 0
              ? `<div class="comments-empty">No comments yet. Start the conversation!</div>`
              : comments
                  .map((c) => {
                    const canDelete =
                      state.user &&
                      (state.user.id === c.author.id || state.user.id === post.author.id);
                    return `
                    <div class="comment-item">
                      <div data-profile="${UI.escape(c.author.username)}" style="cursor:pointer">${UI.avatar(c.author, 'avatar-xs')}</div>
                      <div class="comment-bubble">
                        <div class="comment-head">
                          <div>
                            <a href="#profile/${UI.escape(c.author.username)}" class="comment-author" data-profile="${UI.escape(c.author.username)}">
                              ${UI.escape(c.author.display_name)} ${UI.verifiedBadge(c.author.is_verified)}
                            </a>
                            <span class="comment-time">&middot; ${UI.timeAgo(c.created_at)}</span>
                          </div>
                          ${
                            canDelete
                              ? `<button class="comment-delete" data-delete-comment="${c.id}" data-post-id="${post.id}" title="Delete comment" type="button">${Icons.trash}</button>`
                              : ''
                          }
                        </div>
                        <p class="comment-text">${UI.formatRichText(c.content)}</p>
                      </div>
                    </div>`;
                  })
                  .join('')
          }
        </div>
        ${
          state.user
            ? `<form class="comment-form" data-comment-form="${post.id}">
                ${UI.avatar(state.user, 'avatar-xs')}
                <input type="text" class="comment-input" name="content" maxlength="350" placeholder="Write a comment..." autocomplete="off" />
                <button class="btn btn-primary btn-sm" type="submit" aria-label="Send comment">${Icons.send}</button>
              </form>`
            : `<div class="comments-empty"><button class="btn btn-soft btn-sm" data-open-login="1" type="button">Sign in to comment</button></div>`
        }
      </div>
    `;
  }

  function replacePostCard(postId) {
    const post = state.posts.find((p) => p.id === postId);
    const card = document.querySelector(`.post-card[data-post-id="${postId}"]`);
    if (!post || !card) return;
    card.outerHTML = renderPostCard(post);
  }

  /* --------------------------------------------------------------------------
     Social Actions (Like, Bookmark, Follow, Comments)
     -------------------------------------------------------------------------- */
  async function handleLike(postId) {
    if (!state.user) return openAuthModal('login');
    const post = state.posts.find((p) => p.id === postId);
    if (!post) return;

    // Optimistic toggle
    const prevLiked = post.is_liked;
    const prevCount = post.likes_count;
    post.is_liked = !prevLiked;
    post.likes_count += post.is_liked ? 1 : -1;
    replacePostCard(postId);

    const newBtn = document.querySelector(`.post-card[data-post-id="${postId}"] [data-like-post="${postId}"]`);
    if (newBtn && post.is_liked) newBtn.classList.add('pop-anim');

    try {
      const res = await API.toggleLike(postId);
      post.is_liked = res.is_liked;
      post.likes_count = res.likes_count;
      replacePostCard(postId);
    } catch (err) {
      post.is_liked = prevLiked;
      post.likes_count = prevCount;
      replacePostCard(postId);
      UI.toast(err.message, 'error');
    }
  }

  async function handleBookmark(postId) {
    if (!state.user) return openAuthModal('login');
    const post = state.posts.find((p) => p.id === postId);
    if (!post) return;

    const prev = post.is_bookmarked;
    post.is_bookmarked = !prev;
    replacePostCard(postId);

    try {
      const res = await API.toggleBookmark(postId);
      post.is_bookmarked = res.is_bookmarked;
      UI.toast(res.is_bookmarked ? 'Saved to bookmarks.' : 'Removed from bookmarks.');
      if (
        (state.view === 'bookmarks' || (state.view === 'profile' && state.profileTab === 'bookmarks')) &&
        !res.is_bookmarked
      ) {
        state.posts = state.posts.filter((p) => p.id !== postId);
        renderPostsList(
          document.getElementById(state.view === 'bookmarks' ? 'bookmarksSlot' : 'profilePostsSlot'),
          state.posts
        );
      } else {
        replacePostCard(postId);
      }
    } catch (err) {
      post.is_bookmarked = prev;
      replacePostCard(postId);
      UI.toast(err.message, 'error');
    }
  }

  async function handleFollow(username) {
    if (!state.user) return openAuthModal('login');
    try {
      const res = await API.toggleFollow(username);

      // Update across all cached views
      if (state.profileData && state.profileData.username.toLowerCase() === username.toLowerCase()) {
        state.profileData.is_following = res.is_following;
        state.profileData.followers_count = res.followers_count;
        const countEl = document.getElementById('profileFollowersCount');
        if (countEl) countEl.textContent = res.followers_count;
      }

      [state.suggestions, state.exploreUsers].forEach((list) => {
        const u = list.find((item) => item.username.toLowerCase() === username.toLowerCase());
        if (u) {
          u.is_following = res.is_following;
          u.followers_count = res.followers_count;
        }
      });

      // Update all visible follow buttons for this username
      document.querySelectorAll(`[data-follow-user="${CSS.escape(username)}"]`).forEach((btn) => {
        btn.classList.toggle('following', res.is_following);
        btn.classList.toggle('btn-primary', !res.is_following);
        btn.textContent = res.is_following ? 'Following' : 'Follow';
      });

      UI.toast(res.is_following ? `Now following @${username}` : `Unfollowed @${username}`);
    } catch (err) {
      UI.toast(err.message, 'error');
    }
  }

  async function handleToggleComments(postId) {
    if (state.openComments.has(postId)) {
      state.openComments.delete(postId);
      replacePostCard(postId);
      return;
    }
    state.openComments.set(postId, []);
    state.loadingComments.add(postId);
    replacePostCard(postId);

    try {
      const res = await API.getComments(postId);
      state.openComments.set(postId, res.comments || []);
    } catch (err) {
      UI.toast(err.message, 'error');
    } finally {
      state.loadingComments.delete(postId);
      replacePostCard(postId);
      const input = document.querySelector(`.post-card[data-post-id="${postId}"] .comment-input`);
      if (input) input.focus();
    }
  }

  async function handleAddComment(postId, form) {
    if (!state.user) return openAuthModal('login');
    const input = form.querySelector('input[name="content"]');
    const content = input.value.trim();
    if (!content) return;

    const btn = form.querySelector('button[type="submit"]');
    btn.disabled = true;
    try {
      const res = await API.addComment(postId, content);
      const list = state.openComments.get(postId) || [];
      list.push(res.comment);
      state.openComments.set(postId, list);
      const post = state.posts.find((p) => p.id === postId);
      if (post) post.comments_count = res.comments_count;
      replacePostCard(postId);
    } catch (err) {
      UI.toast(err.message, 'error');
      btn.disabled = false;
    }
  }

  async function handleDeleteComment(postId, commentId) {
    try {
      const res = await API.deleteComment(postId, commentId);
      const list = (state.openComments.get(postId) || []).filter((c) => c.id !== commentId);
      state.openComments.set(postId, list);
      const post = state.posts.find((p) => p.id === postId);
      if (post) post.comments_count = res.comments_count;
      replacePostCard(postId);
      UI.toast('Comment deleted.');
    } catch (err) {
      UI.toast(err.message, 'error');
    }
  }

  /* --------------------------------------------------------------------------
     Modals
     -------------------------------------------------------------------------- */
  function openModal(html) {
    const backdrop = document.getElementById('modalBackdrop');
    const dialog = document.getElementById('modalDialog');
    dialog.innerHTML = html;
    backdrop.classList.remove('hidden');
    document.body.style.overflow = 'hidden';

    const closeBtn = dialog.querySelector('[data-close-modal]');
    if (closeBtn) closeBtn.addEventListener('click', closeModal);
  }

  function closeModal() {
    const backdrop = document.getElementById('modalBackdrop');
    backdrop.classList.add('hidden');
    document.getElementById('modalDialog').innerHTML = '';
    document.body.style.overflow = '';
    if (state.modalComposerPreviewUrl) {
      URL.revokeObjectURL(state.modalComposerPreviewUrl);
      state.modalComposerPreviewUrl = '';
      state.modalComposerFile = null;
    }
  }

  function openLightbox(url) {
    const lb = document.getElementById('lightboxBackdrop');
    const img = document.getElementById('lightboxImg');
    img.src = url;
    lb.classList.remove('hidden');
    document.body.style.overflow = 'hidden';
  }

  function closeLightbox() {
    document.getElementById('lightboxBackdrop').classList.add('hidden');
    document.getElementById('lightboxImg').src = '';
    document.body.style.overflow = '';
  }

  async function openAuthModal(mode = 'login') {
    const isLogin = mode === 'login';
    openModal(`
      <div class="modal-header">
        <h3>${isLogin ? 'Sign in to Orbit' : 'Create your Orbit account'}</h3>
        <button class="icon-btn" data-close-modal type="button" aria-label="Close">${Icons.close}</button>
      </div>
      <div class="modal-body">
        <div class="tabs-bar" style="border-top:none;border-bottom:1px solid var(--border);margin:-20px -20px 18px">
          <button class="tab-btn ${isLogin ? 'active' : ''}" id="switchToLogin" type="button">Sign in</button>
          <button class="tab-btn ${!isLogin ? 'active' : ''}" id="switchToRegister" type="button">Sign up</button>
        </div>
        <div class="form-error hidden" id="authError"></div>
        <form id="authForm">
          ${
            isLogin
              ? `
              <div class="form-group">
                <label class="form-label" for="authIdentifier">Username or Email</label>
                <input class="form-input" id="authIdentifier" type="text" placeholder="e.g. maya or maya@orbit.app" required />
              </div>
              <div class="form-group">
                <label class="form-label" for="authPassword">Password</label>
                <input class="form-input" id="authPassword" type="password" placeholder="Enter your password" required />
              </div>`
              : `
              <div class="form-group">
                <label class="form-label" for="authDisplayName">Display Name</label>
                <input class="form-input" id="authDisplayName" type="text" placeholder="Your name" maxlength="40" required />
              </div>
              <div class="form-group">
                <label class="form-label" for="authUsername">Username</label>
                <input class="form-input" id="authUsername" type="text" placeholder="lowercase_handle" maxlength="24" required />
              </div>
              <div class="form-group">
                <label class="form-label" for="authEmail">Email</label>
                <input class="form-input" id="authEmail" type="email" placeholder="you@example.com" required />
              </div>
              <div class="form-group">
                <label class="form-label" for="authPassword">Password</label>
                <input class="form-input" id="authPassword" type="password" placeholder="At least 6 characters" minlength="6" required />
              </div>`
          }
          <button class="btn btn-primary btn-block" type="submit" id="authSubmitBtn">
            ${isLogin ? 'Sign in' : 'Create account'}
          </button>
        </form>
        ${
          isLogin
            ? `<div class="demo-accounts-box">
                <div class="demo-accounts-title">Quick demo sign in (password: orbit123)</div>
                <div class="demo-grid" id="demoAccountsGrid"></div>
              </div>`
            : ''
        }
      </div>
    `);

    document.getElementById('switchToLogin').addEventListener('click', () => openAuthModal('login'));
    document.getElementById('switchToRegister').addEventListener('click', () => openAuthModal('register'));

    const errBox = document.getElementById('authError');
    const submitBtn = document.getElementById('authSubmitBtn');
    document.getElementById('authForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      errBox.classList.add('hidden');
      submitBtn.disabled = true;
      try {
        let res;
        if (isLogin) {
          res = await API.login(
            document.getElementById('authIdentifier').value,
            document.getElementById('authPassword').value
          );
        } else {
          res = await API.register({
            display_name: document.getElementById('authDisplayName').value,
            username: document.getElementById('authUsername').value,
            email: document.getElementById('authEmail').value,
            password: document.getElementById('authPassword').value,
          });
        }
        state.user = res.user;
        state.unreadNotifications = res.unread_notifications || 0;
        closeModal();
        renderNav();
        refreshSidebar();
        renderMain();
        UI.toast(`Welcome${isLogin ? ' back' : ''}, ${state.user.display_name}!`);
      } catch (err) {
        errBox.textContent = err.message;
        errBox.classList.remove('hidden');
        submitBtn.disabled = false;
      }
    });

    if (isLogin) {
      try {
        const demo = await API.demoAccounts();
        const grid = document.getElementById('demoAccountsGrid');
        if (!grid) return;
        grid.innerHTML = (demo.accounts || [])
          .map(
            (a) => `
          <button class="demo-chip" data-demo-user="${UI.escape(a.username)}" type="button">
            ${UI.avatar(a, 'avatar-sm')}
            <span>@${UI.escape(a.username)}</span>
          </button>`
          )
          .join('');
        grid.querySelectorAll('[data-demo-user]').forEach((chip) => {
          chip.addEventListener('click', async () => {
            document.getElementById('authIdentifier').value = chip.dataset.demoUser;
            document.getElementById('authPassword').value = 'orbit123';
            document.getElementById('authForm').requestSubmit();
          });
        });
      } catch {
        // Ignore
      }
    }
  }

  async function handleLogout() {
    try {
      await API.logout();
    } catch {
      // Ignore
    }
    state.user = null;
    state.unreadNotifications = 0;
    state.openComments.clear();
    renderNav();
    refreshSidebar();
    navigate('home');
    UI.toast('Signed out.');
  }

  function openComposeModal() {
    if (!state.user) return openAuthModal('login');
    openModal(`
      <div class="modal-header">
        <h3>Create a post</h3>
        <button class="icon-btn" data-close-modal type="button" aria-label="Close">${Icons.close}</button>
      </div>
      <form id="modalComposeForm">
        <div class="modal-body">
          <div style="display:flex;gap:12px">
            ${UI.avatar(state.user)}
            <div style="flex:1;min-width:0">
              <textarea class="composer-textarea" id="modalComposeText" maxlength="500"
                        placeholder="Share something thoughtful, ask a question, or tag a #topic..." style="min-height:110px"></textarea>
              <div class="composer-preview hidden" id="modalPreviewBox">
                <img id="modalPreviewImg" src="" alt="Preview" />
                <button class="composer-preview-remove" id="modalPreviewRemove" type="button">&times;</button>
              </div>
            </div>
          </div>
          <div class="composer-toolbar">
            <div class="composer-tools">
              <label class="icon-btn" title="Attach image" style="cursor:pointer">
                ${Icons.image}
                <input type="file" id="modalFileInput" accept="image/jpeg,image/png,image/webp,image/gif" hidden />
              </label>
              <select class="topic-select" id="modalTopicSelect">
                <option value="">No topic</option>
                ${TOPICS.map((t) => `<option value="${t}">#${t}</option>`).join('')}
              </select>
            </div>
            <span class="char-counter" id="modalCharCounter">0 / 500</span>
          </div>
        </div>
        <div class="modal-footer">
          <button class="btn btn-secondary" data-close-modal type="button">Cancel</button>
          <button class="btn btn-primary" id="modalComposeSubmit" type="submit">Publish post</button>
        </div>
      </form>
    `);

    const text = document.getElementById('modalComposeText');
    const counter = document.getElementById('modalCharCounter');
    const fileInput = document.getElementById('modalFileInput');
    const previewBox = document.getElementById('modalPreviewBox');
    const previewImg = document.getElementById('modalPreviewImg');
    const removeBtn = document.getElementById('modalPreviewRemove');
    text.focus();

    text.addEventListener('input', () => {
      counter.textContent = `${text.value.length} / 500`;
    });

    fileInput.addEventListener('change', () => {
      const file = fileInput.files[0];
      if (!file) return;
      if (state.modalComposerPreviewUrl) URL.revokeObjectURL(state.modalComposerPreviewUrl);
      state.modalComposerFile = file;
      state.modalComposerPreviewUrl = URL.createObjectURL(file);
      previewImg.src = state.modalComposerPreviewUrl;
      previewBox.classList.remove('hidden');
    });

    removeBtn.addEventListener('click', () => {
      if (state.modalComposerPreviewUrl) URL.revokeObjectURL(state.modalComposerPreviewUrl);
      state.modalComposerFile = null;
      state.modalComposerPreviewUrl = '';
      previewImg.src = '';
      previewBox.classList.add('hidden');
      fileInput.value = '';
    });

    document.getElementById('modalComposeForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const content = text.value.trim();
      if (!content && !state.modalComposerFile) {
        UI.toast('Please write something or attach an image.', 'error');
        return;
      }
      const btn = document.getElementById('modalComposeSubmit');
      btn.disabled = true;
      btn.textContent = 'Publishing...';
      try {
        const fd = new FormData();
        fd.append('content', content);
        fd.append('topic', document.getElementById('modalTopicSelect').value);
        if (state.modalComposerFile) fd.append('image', state.modalComposerFile);
        await API.createPost(fd);
        if (state.user) state.user.posts_count = (state.user.posts_count || 0) + 1;
        closeModal();
        refreshSidebar();
        if (state.view === 'home' || state.view === 'profile' || state.view === 'explore') {
          renderMain();
        } else {
          navigate('home');
        }
        UI.toast('Post published!');
      } catch (err) {
        UI.toast(err.message, 'error');
        btn.disabled = false;
        btn.textContent = 'Publish post';
      }
    });
  }

  function openEditPostModal(postId) {
    const post = state.posts.find((p) => p.id === postId);
    if (!post) return;
    openModal(`
      <div class="modal-header">
        <h3>Edit post</h3>
        <button class="icon-btn" data-close-modal type="button" aria-label="Close">${Icons.close}</button>
      </div>
      <form id="editPostForm">
        <div class="modal-body">
          <div class="form-group">
            <label class="form-label" for="editPostText">Content</label>
            <textarea class="form-textarea" id="editPostText" maxlength="500" style="min-height:110px">${UI.escape(post.content)}</textarea>
          </div>
          <div class="form-group">
            <label class="form-label" for="editPostTopic">Topic</label>
            <select class="form-input" id="editPostTopic">
              <option value="">No topic</option>
              ${TOPICS.map((t) => `<option value="${t}" ${post.topic === t ? 'selected' : ''}>#${t}</option>`).join('')}
            </select>
          </div>
        </div>
        <div class="modal-footer">
          <button class="btn btn-secondary" data-close-modal type="button">Cancel</button>
          <button class="btn btn-primary" type="submit">Save changes</button>
        </div>
      </form>
    `);

    document.getElementById('editPostForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      try {
        const res = await API.updatePost(postId, {
          content: document.getElementById('editPostText').value,
          topic: document.getElementById('editPostTopic').value,
        });
        const idx = state.posts.findIndex((p) => p.id === postId);
        if (idx !== -1) state.posts[idx] = res.post;
        replacePostCard(postId);
        refreshSidebar();
        closeModal();
        UI.toast('Post updated.');
      } catch (err) {
        UI.toast(err.message, 'error');
      }
    });
  }

  function openDeletePostModal(postId) {
    openModal(`
      <div class="modal-header">
        <h3>Delete post?</h3>
        <button class="icon-btn" data-close-modal type="button" aria-label="Close">${Icons.close}</button>
      </div>
      <div class="modal-body">
        <p style="margin:0;color:var(--text-secondary)">This will permanently remove the post and all of its comments and likes. This action cannot be undone.</p>
      </div>
      <div class="modal-footer">
        <button class="btn btn-secondary" data-close-modal type="button">Cancel</button>
        <button class="btn btn-danger" id="confirmDeletePostBtn" type="button">Delete post</button>
      </div>
    `);

    document.getElementById('confirmDeletePostBtn').addEventListener('click', async () => {
      try {
        await API.deletePost(postId);
        state.posts = state.posts.filter((p) => p.id !== postId);
        state.openComments.delete(postId);
        const card = document.querySelector(`.post-card[data-post-id="${postId}"]`);
        if (card) card.remove();
        if (state.posts.length === 0) {
          renderMain();
        }
        if (state.profileData && state.user && state.profileData.id === state.user.id) {
          state.profileData.posts_count = Math.max(0, state.profileData.posts_count - 1);
          const countEl = document.getElementById('profilePostsCount');
          if (countEl) countEl.textContent = state.profileData.posts_count;
        }
        refreshSidebar();
        closeModal();
        UI.toast('Post deleted.');
      } catch (err) {
        UI.toast(err.message, 'error');
      }
    });
  }

  function openEditProfileModal() {
    if (!state.user) return;
    const u = state.user;
    let selectedColor = u.avatar_color || '#4f46e5';
    let selectedTheme = u.cover_theme || 'aurora';
    let avatarFile = null;
    let removeAvatar = false;

    openModal(`
      <div class="modal-header">
        <h3>Edit profile</h3>
        <button class="icon-btn" data-close-modal type="button" aria-label="Close">${Icons.close}</button>
      </div>
      <form id="editProfileForm">
        <div class="modal-body">
          <div class="form-error hidden" id="editProfileErr"></div>
          <div class="form-group" style="display:flex;align-items:center;gap:14px">
            <div id="editAvatarPreview">${UI.avatar(u, 'avatar-lg')}</div>
            <div style="display:flex;flex-direction:column;gap:6px">
              <label class="btn btn-secondary btn-sm" style="cursor:pointer">
                Upload photo
                <input type="file" id="editAvatarInput" accept="image/jpeg,image/png,image/webp,image/gif" hidden />
              </label>
              ${u.avatar_url ? `<button class="btn btn-danger btn-sm" id="removeAvatarBtn" type="button">Remove photo</button>` : ''}
            </div>
          </div>
          <div class="form-group">
            <label class="form-label" for="editDisplayName">Display name</label>
            <input class="form-input" id="editDisplayName" value="${UI.escape(u.display_name)}" maxlength="40" required />
          </div>
          <div class="form-group">
            <label class="form-label" for="editBio">Bio</label>
            <textarea class="form-textarea" id="editBio" maxlength="220" placeholder="Tell people a bit about yourself">${UI.escape(u.bio)}</textarea>
          </div>
          <div class="form-group">
            <label class="form-label" for="editLocation">Location</label>
            <input class="form-input" id="editLocation" value="${UI.escape(u.location)}" maxlength="60" placeholder="City, Country" />
          </div>
          <div class="form-group">
            <label class="form-label" for="editWebsite">Website</label>
            <input class="form-input" id="editWebsite" value="${UI.escape(u.website)}" placeholder="https://yoursite.com" />
          </div>
          <div class="form-group">
            <label class="form-label">Avatar color</label>
            <div class="swatch-row">
              ${AVATAR_COLORS.map((c) => `<button type="button" class="swatch-btn ${selectedColor === c ? 'active' : ''}" data-color="${c}" style="background:${c}"></button>`).join('')}
            </div>
          </div>
          <div class="form-group">
            <label class="form-label">Cover banner theme</label>
            <div class="swatch-row">
              ${COVER_THEMES.map((t) => `<button type="button" class="theme-swatch-btn cover-${t} ${selectedTheme === t ? 'active' : ''}" data-cover="${t}" aria-label="${t} theme"></button>`).join('')}
            </div>
          </div>
        </div>
        <div class="modal-footer">
          <button class="btn btn-secondary" data-close-modal type="button">Cancel</button>
          <button class="btn btn-primary" id="saveProfileBtn" type="submit">Save profile</button>
        </div>
      </form>
    `);

    const avatarInput = document.getElementById('editAvatarInput');
    const avatarPreview = document.getElementById('editAvatarPreview');
    const removeBtn = document.getElementById('removeAvatarBtn');

    avatarInput.addEventListener('change', () => {
      const f = avatarInput.files[0];
      if (!f) return;
      avatarFile = f;
      removeAvatar = false;
      const url = URL.createObjectURL(f);
      avatarPreview.innerHTML = `<span class="avatar avatar-lg" style="background:${selectedColor}"><img src="${url}" alt="Avatar preview" /></span>`;
    });

    if (removeBtn) {
      removeBtn.addEventListener('click', () => {
        avatarFile = null;
        removeAvatar = true;
        avatarPreview.innerHTML = UI.avatar({ ...u, avatar_url: '', avatar_color: selectedColor }, 'avatar-lg');
      });
    }

    document.querySelectorAll('[data-color]').forEach((btn) => {
      btn.addEventListener('click', () => {
        selectedColor = btn.dataset.color;
        document.querySelectorAll('[data-color]').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        if (!avatarFile && (removeAvatar || !u.avatar_url)) {
          avatarPreview.innerHTML = UI.avatar({ ...u, avatar_url: '', avatar_color: selectedColor }, 'avatar-lg');
        }
      });
    });

    document.querySelectorAll('[data-cover]').forEach((btn) => {
      btn.addEventListener('click', () => {
        selectedTheme = btn.dataset.cover;
        document.querySelectorAll('[data-cover]').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
      });
    });

    document.getElementById('editProfileForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const btn = document.getElementById('saveProfileBtn');
      const errBox = document.getElementById('editProfileErr');
      errBox.classList.add('hidden');
      btn.disabled = true;
      btn.textContent = 'Saving...';

      try {
        const fd = new FormData();
        fd.append('display_name', document.getElementById('editDisplayName').value);
        fd.append('bio', document.getElementById('editBio').value);
        fd.append('location', document.getElementById('editLocation').value);
        fd.append('website', document.getElementById('editWebsite').value);
        fd.append('avatar_color', selectedColor);
        fd.append('cover_theme', selectedTheme);
        if (removeAvatar) fd.append('remove_avatar', 'true');
        if (avatarFile) fd.append('avatar', avatarFile);

        const res = await API.updateProfile(fd);
        state.user = res.user;
        closeModal();
        renderNav();
        renderMain();
        UI.toast('Profile updated!');
      } catch (err) {
        errBox.textContent = err.message;
        errBox.classList.remove('hidden');
        btn.disabled = false;
        btn.textContent = 'Save profile';
      }
    });
  }

  async function openConnectionsModal(username, type) {
    openModal(`
      <div class="modal-header">
        <h3>${type === 'followers' ? 'Followers' : 'Following'} · @${UI.escape(username)}</h3>
        <button class="icon-btn" data-close-modal type="button" aria-label="Close">${Icons.close}</button>
      </div>
      <div class="modal-body" id="connectionsBody">
        <div class="comments-empty">Loading...</div>
      </div>
    `);

    try {
      const res =
        type === 'followers'
          ? await API.getFollowers(username)
          : await API.getFollowing(username);
      const list = res.users || [];
      const body = document.getElementById('connectionsBody');
      if (!body) return;
      if (list.length === 0) {
        body.innerHTML = `<div class="comments-empty">No ${type} yet.</div>`;
      } else {
        body.innerHTML = `<div class="suggestions-list">${list.map((u) => renderUserRow(u, true)).join('')}</div>`;
      }
    } catch (err) {
      UI.toast(err.message, 'error');
    }
  }

  /* --------------------------------------------------------------------------
     Global Event Delegation
     -------------------------------------------------------------------------- */
  function bindGlobalEvents() {
    document.getElementById('themeToggleBtn').addEventListener('click', toggleTheme);
    document.getElementById('mobileThemeBtn').addEventListener('click', toggleTheme);
    document.getElementById('railComposeBtn').addEventListener('click', openComposeModal);
    document.getElementById('lightboxClose').addEventListener('click', closeLightbox);
    document.getElementById('lightboxBackdrop').addEventListener('click', (e) => {
      if (e.target.id === 'lightboxBackdrop') closeLightbox();
    });
    document.getElementById('modalBackdrop').addEventListener('click', (e) => {
      if (e.target.id === 'modalBackdrop') closeModal();
    });

    // Keyboard shortcuts
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        closeLightbox();
        closeModal();
      }
    });

    // Sidebar search
    const sidebarSearch = document.getElementById('sidebarSearchInput');
    let searchTimer;
    sidebarSearch.addEventListener('input', () => {
      clearTimeout(searchTimer);
      searchTimer = setTimeout(() => {
        state.exploreQuery = sidebarSearch.value.trim();
        if (state.view !== 'explore') {
          navigate('explore');
        } else {
          const inner = document.getElementById('exploreSearchInput');
          if (inner) inner.value = state.exploreQuery;
          loadExploreResults(state.renderSeq);
        }
      }, 280);
    });

    // Click delegation across entire document
    document.addEventListener('click', (e) => {
      const target = e.target;

      const navBtn = target.closest('[data-nav]');
      if (navBtn) {
        e.preventDefault();
        const dest = navBtn.dataset.nav;
        if (dest === 'login') return openAuthModal('login');
        if (dest === 'profile') return navigate('profile', { username: state.user && state.user.username });
        return navigate(dest);
      }

      const openLogin = target.closest('[data-open-login]');
      if (openLogin) {
        e.preventDefault();
        return openAuthModal('login');
      }

      const profileEl = target.closest('[data-profile]');
      if (profileEl && !target.closest('[data-follow-user]')) {
        e.preventDefault();
        closeModal();
        return navigate('profile', { username: profileEl.dataset.profile });
      }

      const topicEl = target.closest('[data-topic]');
      if (topicEl) {
        e.preventDefault();
        state.exploreTopic = topicEl.dataset.topic;
        state.exploreQuery = '';
        navigate('explore');
        renderSidebar();
        return;
      }

      const hashtagEl = target.closest('[data-hashtag]');
      if (hashtagEl) {
        e.preventDefault();
        state.exploreQuery = `#${hashtagEl.dataset.hashtag}`;
        state.exploreTopic = '';
        navigate('explore');
        return;
      }

      const exploreTopicBtn = target.closest('[data-explore-topic]');
      if (exploreTopicBtn) {
        state.exploreTopic = exploreTopicBtn.dataset.exploreTopic;
        document.querySelectorAll('[data-explore-topic]').forEach((b) =>
          b.classList.toggle('active', b === exploreTopicBtn)
        );
        renderSidebar();
        loadExploreResults(state.renderSeq);
        return;
      }

      const homeTabBtn = target.closest('[data-home-tab]');
      if (homeTabBtn) {
        state.homeTab = homeTabBtn.dataset.homeTab;
        renderMain();
        return;
      }

      const profileTabBtn = target.closest('[data-profile-tab]');
      if (profileTabBtn) {
        state.profileTab = profileTabBtn.dataset.profileTab;
        document.querySelectorAll('[data-profile-tab]').forEach((b) =>
          b.classList.toggle('active', b === profileTabBtn)
        );
        loadProfilePosts(state.renderSeq);
        return;
      }

      const likeBtn = target.closest('[data-like-post]');
      if (likeBtn) return handleLike(Number(likeBtn.dataset.likePost));

      const bookmarkBtn = target.closest('[data-bookmark-post]');
      if (bookmarkBtn) return handleBookmark(Number(bookmarkBtn.dataset.bookmarkPost));

      const commentToggle = target.closest('[data-toggle-comments]');
      if (commentToggle) return handleToggleComments(Number(commentToggle.dataset.toggleComments));

      const deleteCommentBtn = target.closest('[data-delete-comment]');
      if (deleteCommentBtn) {
        return handleDeleteComment(
          Number(deleteCommentBtn.dataset.postId),
          Number(deleteCommentBtn.dataset.deleteComment)
        );
      }

      const shareBtn = target.closest('[data-share-post]');
      if (shareBtn) {
        const postId = shareBtn.dataset.sharePost;
        const post = state.posts.find((p) => p.id === Number(postId));
        const shareUrl = `${window.location.origin}/#profile/${post ? post.author.username : ''}`;
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(shareUrl).then(() => UI.toast('Link copied to clipboard!'));
        } else {
          UI.toast('Share link: ' + shareUrl);
        }
        return;
      }

      const editPostBtn = target.closest('[data-edit-post]');
      if (editPostBtn) return openEditPostModal(Number(editPostBtn.dataset.editPost));

      const deletePostBtn = target.closest('[data-delete-post]');
      if (deletePostBtn) return openDeletePostModal(Number(deletePostBtn.dataset.deletePost));

      const followBtn = target.closest('[data-follow-user]');
      if (followBtn) return handleFollow(followBtn.dataset.followUser);

      const lightboxTrigger = target.closest('[data-lightbox]');
      if (lightboxTrigger) return openLightbox(lightboxTrigger.dataset.lightbox);
    });

    // Submit delegation for inline comment forms
    document.addEventListener('submit', (e) => {
      const form = e.target.closest('[data-comment-form]');
      if (form) {
        e.preventDefault();
        handleAddComment(Number(form.dataset.commentForm), form);
      }
    });

    window.addEventListener('hashchange', () => {
      const route = parseHash();
      applyRoute(route.view, route.username);
    });
  }

  /* --------------------------------------------------------------------------
     App Bootstrap
     -------------------------------------------------------------------------- */
  async function init() {
    updateThemeUI();
    bindGlobalEvents();

    try {
      const me = await API.me();
      state.user = me.user || null;
      state.unreadNotifications = me.unread_notifications || 0;
    } catch {
      state.user = null;
    }

    const route = parseHash();
    state.view = route.view;
    state.profileUsername = route.username;

    renderNav();
    await Promise.all([refreshSidebar(), renderMain()]);
  }

  init();
})();
