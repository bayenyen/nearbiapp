import React, { useEffect, useRef } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { CircleAlert, CircleCheck } from 'lucide-react';
import { dismissToast } from '../features/ui/uiSlice';
import { postsApi } from '../api/resources';
import { restorePost } from '../features/posts/postsSlice';

export default function ToastStack() {
  const toasts = useSelector((s) => s.ui.toasts);

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-[calc(var(--mobile-nav-height)+0.75rem)] z-[1300] flex flex-col items-center gap-2 px-4 md:bottom-6" aria-live="polite">
      {toasts.map((toast) => <ToastItem key={toast.id} toast={toast} />)}
    </div>
  );
}

function ToastItem({ toast }) {
  const dispatch = useDispatch();
  const dismiss = useRef(() => dispatch(dismissToast(toast.id))).current;

  useEffect(() => {
    const timer = setTimeout(dismiss, toast.action ? 5000 : 3200);
    return () => clearTimeout(timer);
  }, [dismiss, toast.action]);

  const handleUndo = async () => {
    try {
      if (toast.action.type === 'notInterested') await postsApi.interested(toast.action.post._id);
      if (toast.action.type === 'hide') await postsApi.unhidePost(toast.action.post._id);
      dispatch(restorePost(toast.action.post));
    } finally {
      dismiss();
    }
  };

  const Icon = toast.tone === 'error' ? CircleAlert : CircleCheck;
  return (
    <div className="pointer-events-auto flex w-full max-w-sm animate-sheet items-center gap-2.5 rounded-xl bg-neutral-900 px-4 py-3 text-sm font-medium text-white shadow-xl ring-1 ring-white/10">
      <Icon size={18} className={toast.tone === 'error' ? 'text-rose-400' : 'text-emerald-400'} />
      <span className="min-w-0 flex-1">{toast.message}</span>
      {toast.action && <button type="button" onClick={handleUndo} className="font-bold text-sky-400">Undo</button>}
    </div>
  );
}
