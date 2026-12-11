import React, { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useDispatch, useSelector } from 'react-redux';
import { Heart, MessageCircle, Send } from 'lucide-react';
import Avatar from './Avatar';
import RichText from './RichText';
import { EmptyState, Modal, Verified } from './ui';
import { postsApi } from '../api/resources';
import { pushToast } from '../features/ui/uiSlice';
import { confirmAction } from '../utils/confirm';
import { errorMessage, sameId, timeAgo, userId } from '../utils/format';

const EMOJIS = ['❤️', '🙌', '🔥', '👏', '😢', '😍', '😮', '😂'];

export default function CommentsSheet({ post, onClose, onChange }) {
  const dispatch = useDispatch();
  const me = useSelector((s) => s.auth.user);
  const [text, setText] = useState('');
  const [replyTo, setReplyTo] = useState(null); // { commentId, username }
  const [busy, setBusy] = useState(false);
  const input = useRef(null);
  const comments = post.comments || [];

  // Every comment call returns the updated post.
  const run = async (request, fallback) => {
    try {
      const { data } = await request();
      onChange({ comments: data.post.comments, commentsCount: data.post.commentsCount });
      return true;
    } catch (err) {
      dispatch(pushToast(errorMessage(err, fallback), 'error'));
      return false;
    }
  };

  const submit = async (event) => {
    event.preventDefault();
    const value = text.trim();
    if (!value || busy) return;
    setBusy(true);
    const ok = await run(
      () => (replyTo ? postsApi.addReply(post._id, replyTo.commentId, value) : postsApi.addComment(post._id, value)),
      'Could not post your comment.'
    );
    if (ok) {
      setText('');
      setReplyTo(null);
    }
    setBusy(false);
  };

  const startReply = (commentId, username) => {
    setReplyTo({ commentId, username });
    setText(`@${username} `);
    input.current?.focus();
  };

  const remove = async (commentId, replyId) => {
    if (!(await confirmAction({ title: 'Delete this comment?', confirmLabel: 'Delete', danger: true }))) return;
    await run(() => postsApi.deleteComment(post._id, commentId, replyId), 'Could not delete the comment.');
  };

  const rowProps = (item) => ({
    item,
    canDelete: sameId(item.user?._id, userId(me)) || sameId(post.author?._id, userId(me)),
    onClose,
  });

  const footer = (
    <div className="px-3 py-2">
      {replyTo && (
        <p className="flex items-center justify-between pb-2 text-xs text-slate-faint">
          Replying to @{replyTo.username}
          <button type="button" onClick={() => { setReplyTo(null); setText(''); }} className="font-bold">Cancel</button>
        </p>
      )}
      <div className="no-scrollbar flex justify-between overflow-x-auto pb-2 text-xl">
        {EMOJIS.map((emoji) => (
          <button key={emoji} type="button" onClick={() => setText((v) => `${v}${emoji}`)} className="px-1">{emoji}</button>
        ))}
      </div>
      <form onSubmit={submit} className="flex items-center gap-2">
        <Avatar src={me?.profilePicture?.url} alt={me?.username} size="sm" />
        <input ref={input} value={text} onChange={(e) => setText(e.target.value)} maxLength={500} placeholder="Add a comment…" className="field !rounded-full !py-2" />
        <button type="submit" disabled={!text.trim() || busy} className="icon-btn text-sky-500 disabled:opacity-40" aria-label="Post comment"><Send size={20} /></button>
      </form>
    </div>
  );

  return (
    <Modal title="Comments" onClose={onClose} footer={footer} className="h-[80dvh] sm:max-w-lg">
      {comments.length === 0 ? (
        <EmptyState icon={MessageCircle} title="No comments yet">Start the conversation.</EmptyState>
      ) : (
        <ul className="space-y-4 p-4">
          {comments.map((comment) => (
            <li key={comment._id}>
              <CommentRow
                {...rowProps(comment)}
                onLike={() => run(() => postsApi.likeComment(post._id, comment._id), 'Could not like the comment.')}
                onReply={() => startReply(comment._id, comment.user?.username)}
                onDelete={() => remove(comment._id)}
              />
              <Replies comment={comment} renderRow={(reply) => (
                <CommentRow
                  key={reply._id}
                  small
                  {...rowProps(reply)}
                  onLike={() => run(() => postsApi.likeComment(post._id, comment._id, reply._id), 'Could not like the reply.')}
                  onReply={() => startReply(comment._id, reply.user?.username)}
                  onDelete={() => remove(comment._id, reply._id)}
                />
              )} />
            </li>
          ))}
        </ul>
      )}
    </Modal>
  );
}

function Replies({ comment, renderRow }) {
  const [open, setOpen] = useState(false);
  const count = comment.replies?.length || 0;
  if (!count) return null;
  return (
    <div className="ml-11 mt-2 space-y-3">
      <button type="button" onClick={() => setOpen((v) => !v)} className="flex items-center gap-3 text-xs font-semibold text-slate-faint">
        <span className="h-px w-6 bg-ink-line" />{open ? 'Hide replies' : `View replies (${count})`}
      </button>
      {open && comment.replies.map(renderRow)}
    </div>
  );
}

function CommentRow({ item, small, canDelete, onLike, onReply, onDelete, onClose }) {
  const username = item.user?.username || 'unknown';
  return (
    <div className="flex items-start gap-3">
      <Link to={`/profile/${username}`} onClick={onClose}>
        <Avatar src={item.user?.profilePicture?.url} alt={username} size={small ? 'xs' : 'sm'} />
      </Link>
      <div className="min-w-0 flex-1">
        <p className="break-words text-sm">
          <Link to={`/profile/${username}`} onClick={onClose} className="mr-1.5 font-semibold">{username}</Link>
          <Verified show={item.user?.isVerified} size={12} />
          <span onClick={(e) => e.target.tagName === 'A' && onClose()}><RichText text={item.text} /></span>
        </p>
        <div className="mt-1 flex items-center gap-4 text-xs font-semibold text-slate-faint">
          <span className="font-normal">{timeAgo(item.createdAt)}</span>
          {item.likesCount > 0 && <span>{item.likesCount} {item.likesCount === 1 ? 'like' : 'likes'}</span>}
          <button type="button" onClick={onReply}>Reply</button>
          {canDelete && <button type="button" onClick={onDelete}>Delete</button>}
        </div>
      </div>
      <button type="button" onClick={onLike} className="p-1" aria-label="Like comment" aria-pressed={item._liked}>
        <Heart size={14} className={item._liked ? 'fill-coral text-coral' : 'text-slate-faint'} />
      </button>
    </div>
  );
}
