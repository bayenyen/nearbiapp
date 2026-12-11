import api from './client';

export const authApi = {
  register: (payload) => api.post('/auth/register', payload),
  signupCode: (credential) => api.post('/auth/register/code', { credential }),
  signupVerify: (challengeId, code) => api.post('/auth/register/verify', { challengeId, code }),
  login: (payload) => api.post('/auth/login', payload),
  verifyLogin: (payload) => api.post('/auth/login/verify', payload),
  google: (credential) => api.post('/auth/google', { credential }),
  resendCode: (challengeId, purpose) => api.post('/auth/code/resend', { challengeId, purpose }),
  resendMyCode: (challengeId, purpose) => api.post('/auth/my-code/resend', { challengeId, purpose }),
  linkGoogle: (credential) => api.post('/auth/google/link', { credential }),
  verifyLinkGoogle: (challengeId, code) => api.post('/auth/google/link/verify', { challengeId, code }),
  unlinkGoogle: (password) => api.post('/auth/google/unlink', { password }),
  logout: () => api.post('/auth/logout'),
  refresh: () => api.post('/auth/refresh'),
  me: () => api.get('/auth/me'),
  forgotPassword: (email) => api.post('/auth/forgot-password', { email }),
  forgotPasswordVerify: (challengeId, code) => api.post('/auth/forgot-password/verify', { challengeId, code }),
  resetPassword: (token, newPassword) => api.post('/auth/reset-password', { token, newPassword }),
  changePassword: (payload) => api.post('/auth/change-password', payload),
  verifyEmail: (token) => api.post('/auth/verify-email', { token }),
  resendVerification: () => api.post('/auth/resend-verification'),
};
