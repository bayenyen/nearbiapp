import { createSlice } from '@reduxjs/toolkit';

let toastId = 0;

const uiSlice = createSlice({
  name: 'ui',
  initialState: {
    createMode: null, // null | 'menu' | 'post' | 'story'
    storiesVersion: 0,
    toasts: [],
  },
  reducers: {
    openCreate(state, action) {
      state.createMode = action.payload || 'menu';
    },
    closeCreate(state) {
      state.createMode = null;
    },
    storyAdded(state) {
      state.storiesVersion += 1;
    },
    pushToast: {
      reducer(state, action) {
        state.toasts.push(action.payload);
      },
      prepare(message, tone = 'default', action = null) {
        return { payload: { id: ++toastId, message, tone, action } };
      },
    },
    dismissToast(state, action) {
      state.toasts = state.toasts.filter((t) => t.id !== action.payload);
    },
  },
});

export const { openCreate, closeCreate, storyAdded, pushToast, dismissToast } = uiSlice.actions;
export default uiSlice.reducer;
