import React, { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useDispatch, useSelector } from 'react-redux';
import { ChevronLeft, MessageCircle, Plus, Send } from 'lucide-react';
import Avatar from '../components/Avatar';
import ChatThread from '../components/ChatThread';
import { EmptyState, Modal, PageLoader } from '../components/ui';
import { messagesApi, usersApi } from '../api/resources';
import { pushToast } from '../features/ui/uiSlice';
import { fetchMe } from '../features/auth/authSlice';
import { errorMessage, timeAgo } from '../utils/format';
import { formatPresenceBadge } from '../utils/presence';

const FOLDERS = [
  ['inbox', 'Messages', (c) => c.status === 'inbox' && !c.blocked],
  ['request', 'Requests', (c) => c.status === 'request' && !c.blocked],
  ['spam', 'Spam', (c) => c.status === 'spam' && !c.blocked],
  ['blocked', 'Blocked', (c) => c.blocked],
];

export default function MessagesPage() {
  const [params, setParams] = useSearchParams();
  const partnerId = params.get('user');
  const dispatch = useDispatch();
  const me = useSelector((s) => s.auth.user);
  const [data, setData] = useState(null);
  const [folder, setFolder] = useState('inbox');
  const [noteOpen, setNoteOpen] = useState(false);
  const [note, setNote] = useState('');

  const load = useCallback(async () => {
    const res = await messagesApi.getConversations();
    setData(res.data);
  }, []);
  const refresh = useCallback(() => { load().catch(() => {}); }, [load]);

  useEffect(() => {
    load().catch(() => {
      setData({ conversations: [], following: [] });
      dispatch(pushToast('Could not load messages.', 'error'));
    });
    const interval = setInterval(() => {
      if (document.visibilityState === 'visible') refresh();
    }, 5000);
    return () => clearInterval(interval);
  }, [load, refresh, dispatch]);

  const open = (id) => setParams({ user: id });
  const back = () => setParams({}, { replace: true });

  const saveNote = async (text) => {
    try {
      await usersApi.updateNote({ text });
      await dispatch(fetchMe());
      setNoteOpen(false);
      dispatch(pushToast(text ? 'Your note is up for 24 hours.' : 'Note removed.', 'success'));
    } catch (err) {
      dispatch(pushToast(errorMessage(err, 'Could not save your note.'), 'error'));
    }
  };

  const conversations = data?.conversations || [];
  const visible = conversations.filter(FOLDERS.find(([key]) => key === folder)[2]);
  const bubble = 'absolute -top-5 left-1/2 z-10 max-w-full -translate-x-1/2 truncate rounded-2xl border border-ink-line bg-ink-soft px-2.5 py-1 text-[11px] shadow';

  return (
    <div className="flex h-[calc(100dvh-var(--mobile-nav-height))] md:h-[100dvh]">
      <aside className="flex min-h-0 w-full flex-col border-ink-line md:w-[320px] md:shrink-0 md:border-r lg:w-[380px]">
        <div className="safe-top shrink-0">
          <div className="flex h-14 items-center gap-1 px-2">
            <Link to="/feed" className="icon-btn md:hidden" aria-label="Back"><ChevronLeft size={26} /></Link>
            <h1 className="truncate px-2 font-display text-xl font-extrabold">{me?.username}</h1>
          </div>
        </div>

        <div className="no-scrollbar flex shrink-0 gap-3 overflow-x-auto px-4 pb-3 pt-6">
          <button type="button" onClick={() => { setNote(me?.note || ''); setNoteOpen(true); }} className="relative w-[72px] shrink-0 text-center">
            <span className={bubble}>{me?.note || 'Note…'}</span>
            <Avatar src={me?.profilePicture?.url} alt={me?.username} size="lg" className="mx-auto" />
            <span className="absolute right-1 top-11 flex h-5 w-5 items-center justify-center rounded-full bg-ink-soft ring-2 ring-ink"><Plus size={13} /></span>
            <span className="mt-1 block truncate text-xs text-slate-faint">Your note</span>
          </button>
          {(data?.following || []).map((user) => (
            <button key={user.id} type="button" onClick={() => open(user.id)} className="relative w-[72px] shrink-0 text-center">
              {user.note && <span className={bubble}>{user.note}</span>}
              <Avatar src={user.profilePicture?.url} alt={user.username} size="lg" online={user.isOnline} className="mx-auto" />
              <span className="mt-1 block truncate text-xs text-slate-faint">{user.username}</span>
            </button>
          ))}
        </div>

        <div className="no-scrollbar flex shrink-0 gap-2 overflow-x-auto px-4 pb-2" role="tablist">
          {FOLDERS.map(([key, label, test]) => {
            const count = conversations.filter(test).length;
            return (
              <button key={key} type="button" role="tab" aria-selected={folder === key} onClick={() => setFolder(key)} className={`shrink-0 rounded-full px-3 py-1.5 text-xs font-bold ${folder === key ? 'bg-paper text-ink' : 'bg-ink-soft text-slate-faint'}`}>
                {label}{key !== 'inbox' && count > 0 ? ` ${count}` : ''}
              </button>
            );
          })}
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
          {!data ? <PageLoader /> : visible.length === 0 ? (
            <EmptyState icon={MessageCircle} title={folder === 'inbox' ? 'No messages yet' : 'Nothing here'}>
              {folder === 'inbox' && 'Tap someone above, or message them from their profile.'}
            </EmptyState>
          ) : (
            visible.map((c) => (
              <button key={c.id} type="button" onClick={() => open(c.id)} className={`flex w-full items-center gap-3 px-4 py-2.5 text-left hover:bg-ink-soft ${partnerId === c.id ? 'bg-ink-soft' : ''}`}>
                <span className="relative">
                  <Avatar src={c.participant.profilePicture?.url} alt={c.participant.username} size="lg" online={c.participant.isOnline} />
                  {!c.participant.isOnline && formatPresenceBadge(c.participant) && (
                    <span className="absolute -bottom-0.5 -right-1 rounded-full border-2 border-ink bg-ink-soft px-1 text-[10px] font-bold text-emerald-500">{formatPresenceBadge(c.participant)}</span>
                  )}
                </span>
                <span className="min-w-0 flex-1">
                  <span className={`block truncate text-sm ${c.unread ? 'font-bold' : ''}`}>{c.nickname || c.participant.displayName || c.participant.username}</span>
                  <span className={`block truncate text-xs ${c.unread ? 'font-bold' : 'text-slate-faint'}`}>
                    {c.unread > 1 ? `${c.unread} new messages` : c.preview} · {timeAgo(c.updatedAt)}
                  </span>
                </span>
                {c.unread > 0 && <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-sky-500" aria-label="Unread" />}
              </button>
            ))
          )}
        </div>
      </aside>

      {/* On phones an open chat covers the whole screen, including the tab bar. */}
      <section className={partnerId ? 'fixed inset-0 z-50 bg-ink md:static md:z-auto md:min-w-0 md:flex-1' : 'hidden min-w-0 flex-1 md:block'}>
        {partnerId ? (
          <ChatThread key={partnerId} partnerId={partnerId} onBack={back} onActivity={refresh} />
        ) : (
          <div className="flex h-full items-center justify-center">
            <EmptyState icon={Send} title="Your messages">Pick a conversation to start chatting.</EmptyState>
          </div>
        )}
      </section>

      {noteOpen && (
        <Modal title="Your note" onClose={() => setNoteOpen(false)} className="sm:max-w-sm">
          <form onSubmit={(e) => { e.preventDefault(); saveNote(note.trim()); }} className="safe-bottom space-y-3 p-4">
            <input value={note} onChange={(e) => setNote(e.target.value)} maxLength={60} placeholder="What’s on your mind?" className="field" autoFocus />
            <button type="submit" disabled={!note.trim()} className="btn-primary w-full">Share note</button>
            {me?.note && <button type="button" onClick={() => saveNote('')} className="btn-secondary w-full">Delete note</button>}
          </form>
        </Modal>
      )}
    </div>
  );
}
