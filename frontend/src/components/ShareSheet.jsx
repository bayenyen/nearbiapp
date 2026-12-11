import React, { useEffect, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { CheckCircle2, Link2, Repeat2, Search, Share2 } from 'lucide-react';
import Avatar from './Avatar';
import { Modal, Spinner } from './ui';
import { messagesApi, usersApi } from '../api/resources';
import { pushToast } from '../features/ui/uiSlice';
import { errorMessage, sameId, userId } from '../utils/format';

export default function ShareSheet({ post, onClose, onRepost }) {
  const dispatch = useDispatch();
  const me = useSelector((s) => s.auth.user);
  const [query, setQuery] = useState('');
  const [friends, setFriends] = useState(null);
  const [results, setResults] = useState([]);
  const [selected, setSelected] = useState([]);
  const [message, setMessage] = useState('');
  const [sending, setSending] = useState(false);
  const url = `${window.location.origin}/post/${post._id}`;
  const own = sameId(post.author?._id, userId(me));

  useEffect(() => {
    messagesApi.getConversations()
      .then(({ data }) => setFriends((data.following || []).map((u) => ({ ...u, _id: u.id }))))
      .catch(() => setFriends([]));
  }, []);

  useEffect(() => {
    if (!query.trim()) return setResults([]);
    const timer = setTimeout(() => {
      usersApi.search(query)
        .then(({ data }) => setResults(data.users.filter((u) => !sameId(u._id, userId(me)))))
        .catch(() => setResults([]));
    }, 250);
    return () => clearTimeout(timer);
  }, [query, me]);

  const list = query.trim() ? results : friends || [];
  const toggle = (id) => setSelected((ids) => (ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id]));

  const send = async () => {
    setSending(true);
    try {
      await Promise.all(selected.map((id) => {
        const form = new FormData();
        form.append('postId', post._id);
        if (message.trim()) form.append('text', message.trim());
        return messagesApi.sendMessage(id, form);
      }));
      dispatch(pushToast('Sent', 'success'));
      onClose();
    } catch (err) {
      dispatch(pushToast(errorMessage(err, 'Could not send.'), 'error'));
      setSending(false);
    }
  };

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      dispatch(pushToast('Link copied', 'success'));
    } catch {
      dispatch(pushToast(url));
    }
    onClose();
  };

  const footer = selected.length > 0 ? (
    <div className="space-y-2 p-3">
      <input value={message} onChange={(e) => setMessage(e.target.value)} maxLength={500} placeholder="Write a message…" className="field !py-2" />
      <button type="button" onClick={send} disabled={sending} className="btn-primary w-full">{sending ? 'Sending…' : 'Send'}</button>
    </div>
  ) : (
    <div className="flex justify-around p-3 text-xs">
      <Action icon={Link2} label="Copy link" onClick={copy} />
      {navigator.share && <Action icon={Share2} label="Share to…" onClick={() => navigator.share({ url, title: 'nearbi' }).catch(() => {})} />}
      {!own && <Action icon={Repeat2} label={post._reposted ? 'Undo repost' : 'Repost'} onClick={() => { onRepost(); onClose(); }} />}
    </div>
  );

  return (
    <Modal title="Share" onClose={onClose} footer={footer} className="h-[75dvh] sm:max-w-md">
      <div className="sticky top-0 z-10 bg-ink p-3">
        <div className="relative">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-mute" />
          <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search" className="field !py-2 !pl-9" />
        </div>
      </div>
      {friends === null ? (
        <div className="flex justify-center py-8"><Spinner /></div>
      ) : list.length === 0 ? (
        <p className="px-6 py-8 text-center text-sm text-slate-faint">{query ? 'No one found.' : 'Follow people to send them posts.'}</p>
      ) : (
        <div className="grid grid-cols-3 gap-y-4 px-2 pb-4 sm:grid-cols-4">
          {list.map((user) => {
            const active = selected.includes(user._id);
            return (
              <button key={user._id} type="button" onClick={() => toggle(user._id)} className="flex min-w-0 flex-col items-center gap-1.5" aria-pressed={active}>
                <span className="relative">
                  <Avatar src={user.profilePicture?.url} alt={user.username} size="lg" />
                  {active && <CheckCircle2 size={22} className="absolute -bottom-0.5 -right-0.5 rounded-full bg-ink fill-sky-500 text-white" />}
                </span>
                <span className="w-full truncate px-1 text-center text-xs">{user.username}</span>
              </button>
            );
          })}
        </div>
      )}
    </Modal>
  );
}

function Action({ icon: Icon, label, onClick }) {
  return (
    <button type="button" onClick={onClick} className="flex flex-col items-center gap-1.5">
      <span className="flex h-12 w-12 items-center justify-center rounded-full bg-ink-soft ring-1 ring-ink-line"><Icon size={20} /></span>
      {label}
    </button>
  );
}
