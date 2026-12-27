/* Lightweight Fetch API Client */
const API = {
  async request(url, options = {}) {
    const config = {
      credentials: 'same-origin',
      headers: {},
      ...options,
    };

    if (config.body && !(config.body instanceof FormData)) {
      config.headers['Content-Type'] = 'application/json';
      config.body = JSON.stringify(config.body);
    }

    const res = await fetch(url, config);
    const isJson = (res.headers.get('content-type') || '').includes('application/json');
    const data = isJson ? await res.json() : null;

    if (!res.ok) {
      const err = new Error((data && data.error) || `Request failed (${res.status})`);
      err.status = res.status;
      throw err;
    }
    return data;
  },

  // Auth
  me() {
    return this.request('/api/auth/me');
  },
  demoAccounts() {
    return this.request('/api/auth/demo-accounts');
  },
  login(identifier, password) {
    return this.request('/api/auth/login', {
      method: 'POST',
      body: { identifier, password },
    });
  },
  register(payload) {
    return this.request('/api/auth/register', {
      method: 'POST',
      body: payload,
    });
  },
  logout() {
    return this.request('/api/auth/logout', { method: 'POST' });
  },

  // Users
  getSuggestions() {
    return this.request('/api/users/suggestions');
  },
  searchUsers(q) {
    return this.request(`/api/users/search?q=${encodeURIComponent(q)}`);
  },
  getProfile(username) {
    return this.request(`/api/users/${encodeURIComponent(username)}`);
  },
  updateProfile(formData) {
    return this.request('/api/users/me', {
      method: 'PUT',
      body: formData,
    });
  },
  toggleFollow(username) {
    return this.request(`/api/users/${encodeURIComponent(username)}/follow`, {
      method: 'POST',
    });
  },
  getFollowers(username) {
    return this.request(`/api/users/${encodeURIComponent(username)}/followers`);
  },
  getFollowing(username) {
    return this.request(`/api/users/${encodeURIComponent(username)}/following`);
  },
  getNotifications() {
    return this.request('/api/users/notifications');
  },
  markNotificationsRead() {
    return this.request('/api/users/notifications/read', { method: 'POST' });
  },

  // Posts
  getTopics() {
    return this.request('/api/posts/topics');
  },
  getPosts(params = {}) {
    const query = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== null && v !== '') query.set(k, v);
    });
    return this.request(`/api/posts?${query.toString()}`);
  },
  createPost(formData) {
    return this.request('/api/posts', {
      method: 'POST',
      body: formData,
    });
  },
  updatePost(postId, payload) {
    return this.request(`/api/posts/${postId}`, {
      method: 'PUT',
      body: payload,
    });
  },
  deletePost(postId) {
    return this.request(`/api/posts/${postId}`, { method: 'DELETE' });
  },
  toggleLike(postId) {
    return this.request(`/api/posts/${postId}/like`, { method: 'POST' });
  },
  toggleBookmark(postId) {
    return this.request(`/api/posts/${postId}/bookmark`, { method: 'POST' });
  },

  // Comments
  getComments(postId) {
    return this.request(`/api/posts/${postId}/comments`);
  },
  addComment(postId, content) {
    return this.request(`/api/posts/${postId}/comments`, {
      method: 'POST',
      body: { content },
    });
  },
  deleteComment(postId, commentId) {
    return this.request(`/api/posts/${postId}/comments/${commentId}`, {
      method: 'DELETE',
    });
  },
};
