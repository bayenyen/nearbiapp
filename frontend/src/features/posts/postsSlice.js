import { createSlice, createAsyncThunk } from '@reduxjs/toolkit';
import { postsApi } from '../../api/resources';
import { errorMessage } from '../../utils/format';

export const fetchFeed = createAsyncThunk(
  'posts/fetchFeed',
  async ({ page = 1, scope = 'recent' } = {}, { rejectWithValue }) => {
    try {
      const { data } = await postsApi.getFeed({ page, scope });
      return { posts: data.posts, page, scope };
    } catch (err) {
      return rejectWithValue(errorMessage(err, 'Failed to load feed'));
    }
  }
);

const postsSlice = createSlice({
  name: 'posts',
  initialState: { items: [], status: 'idle', error: null, page: 1, hasMore: true, scope: 'recent' },
  reducers: {
    postCreated(state, action) {
      state.items.unshift(action.payload);
    },
    patchPost(state, action) {
      const post = state.items.find((p) => p._id === action.payload.id);
      if (post) Object.assign(post, action.payload.changes);
    },
    removePost(state, action) {
      state.items = state.items.filter((post) => post._id !== action.payload);
    },
    restorePost(state, action) {
      if (!state.items.some((post) => post._id === action.payload._id)) state.items.unshift(action.payload);
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(fetchFeed.pending, (state, action) => {
        const scope = action.meta.arg?.scope || 'recent';
        if (scope !== state.scope) {
          state.items = [];
          state.scope = scope;
          state.hasMore = true;
        }
        state.status = 'loading';
      })
      .addCase(fetchFeed.fulfilled, (state, action) => {
        const { posts, page, scope } = action.payload;
        if (scope !== state.scope) return;
        state.status = 'succeeded';
        state.hasMore = posts.length > 0;
        state.page = page;
        if (page === 1) {
          state.items = posts;
        } else {
          const existing = new Set(state.items.map((p) => p._id));
          state.items.push(...posts.filter((p) => !existing.has(p._id)));
        }
      })
      .addCase(fetchFeed.rejected, (state, action) => {
        state.status = 'failed';
        state.error = action.payload;
        state.hasMore = false;
      });
  },
});

export const { postCreated, patchPost, removePost, restorePost } = postsSlice.actions;
export default postsSlice.reducer;
