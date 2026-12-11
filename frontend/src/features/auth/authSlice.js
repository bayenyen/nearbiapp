import { createSlice, createAsyncThunk } from '@reduxjs/toolkit';
import { authApi } from '../../api/auth';
import { setAccessToken } from '../../api/client';
import { errorMessage } from '../../utils/format';
import { disablePushForThisDevice } from '../../utils/push';
import { rememberDevice } from '../../utils/trustedDevices';

function sessionThunk(name, request, fallback) {
  return createAsyncThunk(name, async (payload, { rejectWithValue }) => {
    try {
      const { data } = await request(payload);
      if (data.accessToken) setAccessToken(data.accessToken);
      rememberDevice(data.trustedDevice);
      return data;
    } catch (err) {
      return rejectWithValue(errorMessage(err, fallback));
    }
  });
}

export const registerUser = sessionThunk('auth/register', authApi.register, 'Registration failed');
export const loginUser = sessionThunk('auth/login', authApi.login, 'Login failed');
export const googleLogin = sessionThunk('auth/google', authApi.google, 'Google sign-in failed');
export const verifyLogin = sessionThunk('auth/verify-login', authApi.verifyLogin, 'That code did not work');

export const fetchMe = createAsyncThunk('auth/me', async (_, { rejectWithValue }) => {
  try {
    // The API client refreshes an expired session on its own.
    const { data } = await authApi.me();
    return data.user;
  } catch {
    return rejectWithValue(null);
  }
});

export const logoutUser = createAsyncThunk('auth/logout', async () => {
  try {
    await disablePushForThisDevice().catch(() => {});
    await authApi.logout();
  } finally {
    setAccessToken(null);
  }
  return true;
});

const authSlice = createSlice({
  name: 'auth',
  initialState: {
    user: null,
    status: 'idle', // idle | loading | succeeded | failed
    checkingSession: true,
    error: null,
  },
  reducers: {
    clearAuthError(state) {
      state.error = null;
    },
    forceLogout(state) {
      state.user = null;
    },
    setUser(state, action) {
      state.user = action.payload;
    },
  },
  extraReducers: (builder) => {
    [registerUser, loginUser, googleLogin, verifyLogin].forEach((thunk) => {
      builder
        .addCase(thunk.pending, (state) => {
          state.status = 'loading';
          state.error = null;
        })
        .addCase(thunk.fulfilled, (state, action) => {
          state.status = 'succeeded';
          if (action.payload.user) state.user = action.payload.user;
        })
        .addCase(thunk.rejected, (state, action) => {
          state.status = 'failed';
          state.error = action.payload;
        });
    });
    builder
      .addCase(fetchMe.fulfilled, (state, action) => {
        state.user = action.payload;
        state.checkingSession = false;
      })
      .addCase(fetchMe.rejected, (state) => {
        state.user = null;
        state.checkingSession = false;
      })
      .addCase(logoutUser.fulfilled, (state) => {
        state.user = null;
      })
      .addCase(logoutUser.rejected, (state) => {
        state.user = null;
      });
  },
});

export const { clearAuthError, forceLogout, setUser } = authSlice.actions;
export default authSlice.reducer;
