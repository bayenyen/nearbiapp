import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useDispatch, useSelector } from 'react-redux';
import { ChevronLeft, FileText, Heart, ImagePlus, Info, Mic, Send, Square, Trash2, X } from 'lucide-react';
import Avatar from './Avatar';
import ChatDetails from './ChatDetails';
import RichText from './RichText';
import useVoiceRecorder from './useVoiceRecorder';
import { PageLoader } from './ui';
import { messagesApi } from '../api/resources';
import { pushToast } from '../features/ui/uiSlice';
import { confirmAction } from '../utils/confirm';
import { errorMessage, sameId, userId } from '../utils/format';
import { formatPresence } from '../utils/presence';

const time = (value) => new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' }).format(new Date(value));
const day = (value) => new Intl.DateTimeFormat(undefined, { weekday: 'short', month: 'short', day: 'numeric' }).format(new Date(value));

export default function ChatThread({ partnerId, onBack, onActivity }) {
  const dispatch = useDispatch();
  const me = useSelector((s) => s.auth.user);
  const [thread, setThread] = useState(null); // { participant, messages, connection }
  const [error, setError] = useState('');
  const [draft, setDraft] = useState('');
  const [file, setFile] = useState(null);
  const [sending, setSending] = useState(false);
  const [openId, setOpenId] = useState(null);
  const [details, setDetails] = useState(false);
  const end = useRef(null);
  const lastTap = useRef({});
  const toast = useCallback((message) => dispatch(pushToast(message, 'error')), [dispatch]);
  const voice = useVoiceRecorder(toast);

  const load = useCallback(async () => {
    const { data } = await messagesApi.getConversation(partnerId);
    setThread(data);
    setError('');
  }, [partnerId]);

  useEffect(() => {
    load().then(onActivity).catch((err) => setError(errorMessage(err, 'Could not open this conversation.')));
    const interval = setInterval(() => {
      if (document.visibilityState === 'visible') load().catch(() => {});
    }, 4000);
    return () => clearInterval(interval);
  }, [load, onActivity]);

  const lastId = thread?.messages[thread.messages.length - 1]?._id;
  useEffect(() => {
    end.current?.scrollIntoView({ block: 'end' });
  }, [lastId]);

  const send = async (text, attachment) => {
    setSending(true);
    try {
      const form = new FormData();
      if (text) form.append('text', text);
      if (attachment) form.append('media', attachment);
      const { data } = await messagesApi.sendMessage(partnerId, form);
      setThread((t) => (t ? { ...t, messages: [...t.messages, data.message] } : t));
      onActivity();
      return true;
    } catch (err) {
      toast(errorMessage(err, 'Message could not be sent.'));
      return false;
    } finally {
      setSending(false);
    }
  };

  const submit = async (event) => {
    event.preventDefault();
    if (voice.recording) {
      const recording = await voice.stop();
      if (recording) await send('', recording);
      return;
    }
    const text = draft.trim();
    const attachment = file;
    if (!text && !attachment) return;
    setDraft('');
    setFile(null);
    if (!(await send(text, attachment))) {
      setDraft(text);
      setFile(attachment);
    }
  };

  const isMine = (id) => sameId(id, userId(me));
  const patchMessage = (id, changes) => setThread((t) => ({ ...t, messages: t.messages.map((m) => (m._id === id ? { ...m, ...changes } : m)) }));

  const like = async (message) => {
    const likedBy = message.likedBy || [];
    patchMessage(message._id, { likedBy: likedBy.some(isMine) ? likedBy.filter((id) => !isMine(id)) : [...likedBy, userId(me)] });
    try {
      await messagesApi.toggleLike(message._id);
    } catch (err) {
      toast(errorMessage(err, 'Could not react.'));
    }
  };

  const unsend = async (message) => {
    if (!(await confirmAction({ title: 'Unsend message?', message: 'It will be removed for both of you.', confirmLabel: 'Unsend', danger: true }))) return;
    try {
      await messagesApi.unsend(message._id);
      setThread((t) => ({ ...t, messages: t.messages.filter((m) => m._id !== message._id) }));
      onActivity();
    } catch (err) {
      toast(errorMessage(err, 'Could not unsend.'));
    }
  };

  // One tap shows the actions, two taps like.
  const tap = (message) => {
    if (Date.now() - (lastTap.current[message._id] || 0) < 280) {
      like(message);
      setOpenId(null);
    } else {
      setOpenId((current) => (current === message._id ? null : message._id));
    }
    lastTap.current[message._id] = Date.now();
  };

  const { participant, messages = [], connection = {} } = thread || {};
  const name = connection.nickname || participant?.displayName || participant?.username;
  const lastSeen = [...messages].reverse().find((m) => isMine(m.sender) && m.readAt)?._id;

  return (
    <div className="flex h-full min-h-0 flex-col">
      <header className="safe-top shrink-0 border-b border-ink-line">
        <div className="flex h-14 items-center gap-2 px-2 sm:px-4">
          <button type="button" onClick={onBack} className="icon-btn md:hidden" aria-label="Back to conversations"><ChevronLeft size={26} /></button>
          {participant && (
            <>
              <Link to={`/profile/${participant.username}`} className="flex min-w-0 flex-1 items-center gap-3">
                <Avatar src={participant.profilePicture?.url} alt={participant.username} size="sm" online={participant.isOnline} />
                <span className="min-w-0 leading-tight">
                  <span className="block truncate text-sm font-bold">{name}</span>
                  <span className="block truncate text-xs text-slate-faint">{formatPresence(participant)}</span>
                </span>
              </Link>
              <button type="button" onClick={() => setDetails(true)} className="icon-btn" aria-label="Conversation details"><Info size={23} /></button>
            </>
          )}
        </div>
      </header>

      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 py-4 sm:px-5">
        {error ? (
          <p className="py-10 text-center text-sm text-slate-faint">{error}</p>
        ) : !thread ? (
          <PageLoader />
        ) : (
          <>
            <div className="mb-6 flex flex-col items-center text-center">
              <Avatar src={participant.profilePicture?.url} alt={participant.username} size="lg" />
              <p className="mt-2 font-bold">{name}</p>
              <p className="text-xs text-slate-faint">@{participant.username}</p>
              <Link to={`/profile/${participant.username}`} className="btn-secondary mt-2 !py-1.5 text-xs">View profile</Link>
            </div>
            {messages.map((message, index) => {
              const own = isMine(message.sender);
              const newDay = day(message.createdAt) !== day(messages[index - 1]?.createdAt || 0);
              const liked = message.likedBy?.length > 0;
              const endOfRun = !sameId(messages[index + 1]?.sender, message.sender);
              return (
                <React.Fragment key={message._id}>
                  {newDay && <p className="py-3 text-center text-xs text-slate-mute">{day(message.createdAt)}</p>}
                  <div className={`flex items-end gap-2 ${own ? 'justify-end' : 'justify-start'} ${liked ? 'mb-4' : 'mb-1'}`}>
                    {!own && (endOfRun ? <Avatar src={participant.profilePicture?.url} alt={participant.username} size="xs" /> : <span className="w-6 shrink-0" />)}
                    <div className={`flex max-w-[78%] flex-col ${own ? 'items-end' : 'items-start'}`}>
                      <div className="relative">
                        <Bubble message={message} own={own} onClick={() => tap(message)} />
                        {liked && (
                          <button type="button" onClick={() => like(message)} className={`absolute -bottom-3 rounded-full border border-ink-line bg-ink-soft p-1 ${own ? 'right-2' : 'left-2'}`} aria-label="Reaction">
                            <Heart size={12} className="fill-coral text-coral" />
                          </button>
                        )}
                      </div>
                      {openId === message._id && (
                        <div className="mt-1 flex items-center gap-3 px-1 text-xs text-slate-faint">
                          <span>{time(message.createdAt)}</span>
                          <button type="button" onClick={() => like(message)} className="flex items-center gap-1 font-semibold"><Heart size={13} />Like</button>
                          {own && <button type="button" onClick={() => unsend(message)} className="flex items-center gap-1 font-semibold text-coral"><Trash2 size={13} />Unsend</button>}
                        </div>
                      )}
                      {lastSeen === message._id && <p className="mt-0.5 px-1 text-[11px] text-slate-mute">Seen</p>}
                    </div>
                  </div>
                </React.Fragment>
              );
            })}
            <div ref={end} />
          </>
        )}
      </div>

      {thread && (
        <div className="safe-bottom shrink-0 px-3 py-2.5 sm:px-5">
          {connection.blocked ? (
            <p className="rounded-xl bg-ink-soft px-4 py-3 text-center text-sm text-slate-faint">You blocked this account. Unblock it in details to chat.</p>
          ) : (
            <>
              {file && (
                <p className="mb-2 flex items-center justify-between gap-2 rounded-xl bg-ink-soft px-3 py-2 text-xs">
                  <span className="truncate">{file.name}</span>
                  <button type="button" onClick={() => setFile(null)} aria-label="Remove attachment"><X size={16} /></button>
                </p>
              )}
              <form onSubmit={submit} className="flex items-center gap-1 rounded-full border border-ink-line bg-ink-soft py-1 pl-1.5 pr-1.5">
                {voice.recording ? (
                  <>
                    <p className="flex min-w-0 flex-1 items-center gap-2 px-3 py-1.5 text-sm font-semibold text-coral">
                      <span className="h-2.5 w-2.5 animate-pulse rounded-full bg-coral" />
                      Recording {Math.floor(voice.seconds / 60)}:{String(voice.seconds % 60).padStart(2, '0')}
                    </p>
                    <button type="button" onClick={() => voice.stop()} className="icon-btn !h-9 !w-9" aria-label="Cancel recording"><Square size={16} fill="currentColor" /></button>
                  </>
                ) : (
                  <>
                    <label className="icon-btn !h-9 !w-9 cursor-pointer !bg-coral !text-white" aria-label="Attach a file">
                      <ImagePlus size={18} />
                      <input type="file" accept="image/*,video/*,audio/*,.pdf,.txt,.doc,.docx,.xls,.xlsx,.ppt,.pptx" className="sr-only" onChange={(e) => { setFile(e.target.files?.[0] || null); e.target.value = ''; }} />
                    </label>
                    <input value={draft} onChange={(e) => setDraft(e.target.value)} maxLength={2000} placeholder="Message…" className="min-w-0 flex-1 bg-transparent px-2 py-2 text-sm outline-none placeholder:text-slate-mute" />
                  </>
                )}
                {!voice.recording && !draft.trim() && !file ? (
                  <button type="button" key="mic" onClick={voice.start} className="icon-btn !h-9 !w-9" aria-label="Record voice message"><Mic size={20} /></button>
                ) : (
                  <button type="submit" key="send" disabled={sending} className="icon-btn !h-9 !w-9 text-sky-500" aria-label="Send"><Send size={20} /></button>
                )}
              </form>
            </>
          )}
        </div>
      )}

      {details && thread && (
        <ChatDetails
          thread={thread}
          onClose={() => setDetails(false)}
          onChange={(next) => { setThread((t) => ({ ...t, connection: next })); onActivity(); }}
        />
      )}
    </div>
  );
}

function Bubble({ message, own, onClick }) {
  const { media, sharedPost, storyReply, text } = message;
  const tone = own ? 'bg-coral text-white' : 'bg-ink-soft text-paper ring-1 ring-ink-line';
  return (
    <div onClick={onClick} className={`flex cursor-pointer flex-col gap-1 ${own ? 'items-end' : 'items-start'}`}>
      {storyReply && (
        <div className={`flex flex-col gap-1 ${own ? 'items-end' : 'items-start'}`}>
          <p className="text-[11px] text-slate-mute">{own ? 'You replied to their story' : 'Replied to your story'}</p>
          {storyReply.mediaUrl && storyReply.mediaType !== 'video' && <img src={storyReply.mediaUrl} alt="Story" className="h-32 w-20 rounded-lg object-cover opacity-80" />}
        </div>
      )}
      {sharedPost && (sharedPost.unavailable ? (
        <p className="rounded-2xl bg-ink-soft px-4 py-3 text-xs italic text-slate-faint">Post unavailable</p>
      ) : (
        <Link to={`/post/${sharedPost._id}`} onClick={(e) => e.stopPropagation()} className="block w-56 overflow-hidden rounded-2xl bg-ink-soft ring-1 ring-ink-line">
          <div className="flex items-center gap-2 p-2 text-xs font-bold"><Avatar src={sharedPost.author?.profilePicture?.url} alt={sharedPost.author?.username} size="xs" />{sharedPost.author?.username}</div>
          {sharedPost.media?.[0] && (sharedPost.media[0].type === 'video'
            ? <video src={`${sharedPost.media[0].url}#t=0.1`} muted className="aspect-square w-full object-cover" />
            : <img src={sharedPost.media[0].url} alt="" className="aspect-square w-full object-cover" />)}
          {sharedPost.caption && <p className="line-clamp-2 p-2 text-xs">{sharedPost.caption}</p>}
        </Link>
      ))}
      {media?.url && (media.type === 'video' ? (
        <video src={media.url} controls playsInline className="max-h-72 w-full max-w-[16rem] rounded-2xl" />
      ) : media.type === 'audio' ? (
        <audio src={media.url} controls className="w-60 max-w-full" aria-label="Voice message" />
      ) : media.type === 'file' ? (
        <a href={media.url} target="_blank" rel="noreferrer" className={`flex items-center gap-2 rounded-2xl px-4 py-3 text-sm font-semibold underline ${tone}`}><FileText size={16} />Open attachment</a>
      ) : (
        <img src={media.url} alt="Attachment" className="max-h-80 max-w-[16rem] rounded-2xl object-cover" />
      ))}
      {text && (
        <p className={`whitespace-pre-wrap rounded-3xl px-4 py-2.5 text-sm [overflow-wrap:anywhere] [&_a]:!text-inherit [&_a]:underline ${tone}`}>
          <RichText text={text} />
        </p>
      )}
    </div>
  );
}
