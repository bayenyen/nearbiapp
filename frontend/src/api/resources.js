import api from './client';

const multipart = { headers: { 'Content-Type': 'multipart/form-data' }, timeout: 0 };

export const postsApi = {
  getFeed: (params) => api.get('/posts/feed', { params }),
  getReels: (page) => api.get('/posts/reels', { params: { page } }),
  getTrending: () => api.get('/posts/trending'),
  getByTag: (tag) => api.get(`/posts/tag/${encodeURIComponent(tag)}`),
  getPost: (postId) => api.get(`/posts/${postId}`),
  createPost: (formData) => api.post('/posts', formData, multipart),
  updatePost: (postId, payload) => api.patch(`/posts/${postId}`, payload),
  deletePost: (postId) => api.delete(`/posts/${postId}`),
  archivePost: (postId) => api.patch(`/posts/${postId}/archive`),
  pinPost: (postId) => api.patch(`/posts/${postId}/pin`),
  getLikes: (postId) => api.get(`/posts/${postId}/likes`),
  toggleLike: (postId) => api.post(`/posts/${postId}/like`),
  toggleSave: (postId) => api.post(`/posts/${postId}/save`),
  repost: (postId) => api.post(`/posts/${postId}/share`),
  hidePost: (postId) => api.post(`/posts/${postId}/hide`),
  unhidePost: (postId) => api.post(`/posts/${postId}/unhide`),
  notInterested: (postId) => api.post(`/posts/${postId}/not-interested`),
  interested: (postId) => api.post(`/posts/${postId}/interested`),
  addComment: (postId, text) => api.post(`/posts/${postId}/comments`, { text }),
  addReply: (postId, commentId, text) => api.post(`/posts/${postId}/comments/${commentId}/replies`, { text }),
  likeComment: (postId, commentId, replyId) =>
    api.post(`/posts/${postId}/comments/${commentId}${replyId ? `/replies/${replyId}` : ''}/like`),
  deleteComment: (postId, commentId, replyId) =>
    api.delete(`/posts/${postId}/comments/${commentId}${replyId ? `/replies/${replyId}` : ''}`),
  reportPost: (postId, reason, details) => api.post(`/posts/${postId}/report`, { reason, details }),
  getSaved: () => api.get('/posts/saved'),
  getArchived: () => api.get('/posts/archived'),
  getUserPosts: (username) => api.get(`/posts/user/${username}`),
  getUserReposts: (username) => api.get(`/posts/user/${username}/reposts`),
  getUserTagged: (username) => api.get(`/posts/user/${username}/tagged`),
};

export const usersApi = {
  getProfile: (username) => api.get(`/users/${username}`),
  updateProfile: (payload) => api.patch('/users/me', payload),
  updatePresence: () => api.patch('/users/me/presence'),
  updateNote: (payload) => api.patch('/users/me/note', payload),
  updatePrivacy: (payload) => api.patch('/users/me/privacy', payload),
  getPrivacy: () => api.get('/users/me/privacy'),
  updateLocation: (position) => api.patch('/users/me/location', position),
  uploadAvatar: (formData) => api.post('/users/me/avatar', formData, multipart),
  follow: (id) => api.post(`/users/${id}/follow`),
  unfollow: (id) => api.delete(`/users/${id}/follow`),
  removeFollower: (id) => api.delete(`/users/me/followers/${id}`),
  getFollowRequests: () => api.get('/users/me/follow-requests'),
  acceptFollow: (id) => api.post(`/users/me/follow-requests/${id}`),
  declineFollow: (id) => api.delete(`/users/me/follow-requests/${id}`),
  getFollowers: (username) => api.get(`/users/${username}/followers`),
  getFollowing: (username) => api.get(`/users/${username}/following`),
  getSuggestions: () => api.get('/users/suggestions'),
  search: (q) => api.get('/users/search', { params: { q } }),
  getMentionSuggestions: (q) => api.get('/users/mentions', { params: { q } }),
  getNearby: (radiusKm) => api.get('/users/nearby', { params: { radiusKm } }),
};

export const messagesApi = {
  getConversations: () => api.get('/messages/conversations'),
  getConversation: (id) => api.get(`/messages/${id}`),
  sendMessage: (id, formData) => api.post(`/messages/${id}`, formData, multipart),
  toggleLike: (messageId) => api.post(`/messages/item/${messageId}/like`),
  unsend: (messageId) => api.delete(`/messages/item/${messageId}`),
  updateSettings: (id, payload) => api.patch(`/messages/${id}/settings`, payload),
  reportConversation: (id) => api.post(`/messages/${id}/report`),
};

export const storiesApi = {
  getAll: () => api.get('/stories'),
  create: (formData) => api.post('/stories', formData, multipart),
  view: (storyId) => api.get(`/stories/${storyId}`),
  viewers: (storyId) => api.get(`/stories/${storyId}/viewers`),
  toggleLike: (storyId) => api.post(`/stories/${storyId}/like`),
  remove: (storyId) => api.delete(`/stories/${storyId}`),
};

export const notificationsApi = {
  getNotifications: () => api.get('/notifications'),
  markRead: (id) => api.patch(`/notifications/${id}/read`),
  markAllRead: () => api.patch('/notifications/read'),
  subscribe: (subscription) => api.post('/notifications/subscribe', subscription),
  unsubscribe: (endpoint) => api.post('/notifications/unsubscribe', { endpoint }),
  test: () => api.post('/notifications/test'),
};
