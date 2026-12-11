import React, { useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { useNavigate } from 'react-router-dom';
import { Modal } from './ui';
import { postsApi } from '../api/resources';
import { removePost } from '../features/posts/postsSlice';
import { pushToast } from '../features/ui/uiSlice';
import { confirmAction } from '../utils/confirm';
import { errorMessage, sameId, userId } from '../utils/format';

const REPORT_REASONS = [
  ['spam', 'Spam'],
  ['nudity', 'Nudity or sexual content'],
  ['violence', 'Violence'],
  ['hate_speech', 'Hate speech'],
  ['misinformation', 'False information'],
  ['other', 'Something else'],
];

export default function PostMenu({ post, onClose, onChange, onRemoved }) {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const me = useSelector((s) => s.auth.user);
  const own = sameId(post.author?._id, userId(me));
  const [view, setView] = useState('menu'); // menu | report | edit
  const [caption, setCaption] = useState(post.caption || '');
  const toast = (message, tone = 'success', action = null) => dispatch(pushToast(message, tone, action));

  const run = async (task) => {
    try {
      await task();
      onClose();
    } catch (err) {
      toast(errorMessage(err, 'This action could not be completed.'), 'error');
    }
  };

  const gone = () => {
    dispatch(removePost(post._id));
    onRemoved?.(post._id);
  };

  const remove = () => run(async () => {
    if (!(await confirmAction({ title: 'Delete post?', message: 'This can’t be undone.', confirmLabel: 'Delete', danger: true }))) return;
    await postsApi.deletePost(post._id);
    gone();
    toast('Post deleted');
  });

  const archive = () => run(async () => {
    const { data } = await postsApi.archivePost(post._id);
    toast(data.isArchived ? 'Moved to your archive' : 'Restored to your profile');
    gone();
  });

  const pin = () => run(async () => {
    const { data } = await postsApi.pinPost(post._id);
    onChange({ isPinned: data.isPinned });
    toast(data.isPinned ? 'Pinned to your profile' : 'Unpinned');
  });

  const saveCaption = () => run(async () => {
    const { data } = await postsApi.updatePost(post._id, { caption });
    onChange({ caption: data.post.caption, mentions: data.post.mentions, isEdited: true });
    toast('Caption updated');
  });

  const hide = (type) => run(async () => {
    await (type === 'hide' ? postsApi.hidePost(post._id) : postsApi.notInterested(post._id));
    gone();
    toast(type === 'hide' ? 'Post hidden' : 'We’ll show fewer posts like this', 'default', { type, post });
  });

  const report = (reason) => run(async () => {
    await postsApi.reportPost(post._id, reason, 'Reported from post menu.');
    toast('Thanks for letting us know');
  });

  const item = (label, onClick, danger) => (
    <button type="button" key={label} onClick={onClick} className={`w-full border-b border-ink-line py-3.5 text-sm last:border-0 hover:bg-ink-soft ${danger ? 'font-bold text-coral' : ''}`}>
      {label}
    </button>
  );

  return (
    <Modal onClose={onClose} title={view === 'report' ? 'Why are you reporting this?' : view === 'edit' ? 'Edit caption' : undefined} className="sm:max-w-sm">
      {view === 'menu' && (
        <div className="safe-bottom">
          {own ? (
            <>
              {item('Delete', remove, true)}
              {item('Edit caption', () => setView('edit'))}
              {item(post.isPinned ? 'Unpin from profile' : 'Pin to profile', pin)}
              {item(post.isArchived ? 'Show on profile' : 'Archive', archive)}
            </>
          ) : (
            <>
              {item('Report', () => setView('report'), true)}
              {item('Not interested', () => hide('notInterested'))}
              {item('Hide post', () => hide('hide'))}
            </>
          )}
          {item('Go to post', () => { onClose(); navigate(`/post/${post._id}`); })}
          {item('Cancel', onClose)}
        </div>
      )}
      {view === 'report' && <div className="safe-bottom">{REPORT_REASONS.map(([value, label]) => item(label, () => report(value)))}</div>}
      {view === 'edit' && (
        <div className="safe-bottom space-y-3 p-4">
          <textarea value={caption} onChange={(e) => setCaption(e.target.value)} rows={6} maxLength={2200} className="field resize-none" autoFocus />
          <button type="button" onClick={saveCaption} className="btn-primary w-full">Done</button>
        </div>
      )}
    </Modal>
  );
}
