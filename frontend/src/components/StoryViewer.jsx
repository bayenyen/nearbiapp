import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router-dom';
import { useDispatch, useSelector } from 'react-redux';
import { Eye, Heart, Send, Trash2, Volume2, VolumeX, X } from 'lucide-react';
import Avatar from './Avatar';
import UserListModal from './UserListModal';
import { messagesApi, storiesApi } from '../api/resources';
import { pushToast } from '../features/ui/uiSlice';
import { confirmAction } from '../utils/confirm';
import { errorMessage, sameId, timeAgo, userId } from '../utils/format';

const PHOTO_MS = 6000;

export default function StoryViewer({ groups, startGroup, onClose, onSeen, onRemoved }) {
  const dispatch = useDispatch();
  const me = useSelector((s) => s.auth.user);
  const firstUnseen = (g) => Math.max(0, groups[g]?.stories.findIndex((s) => !s.seen));
  const [position, setPosition] = useState({ group: startGroup, story: firstUnseen(startGroup) });
  const [progress, setProgress] = useState(0);
  const [held, setHeld] = useState(false);
  const [typing, setTyping] = useState(false);
  const [reply, setReply] = useState('');
  const [liked, setLiked] = useState(false);
  const [viewers, setViewers] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [muted, setMuted] = useState(false);
  const video = useRef(null);
  const pressedAt = useRef(0);

  const group = groups[position.group];
  const story = group?.stories[position.story];
  const own = sameId(group?.author?._id, userId(me));
  const paused = held || typing || viewers || confirming;
  const isVideo = story?.media?.type === 'video';

  const next = () => setPosition((p) => {
    if (p.story + 1 < groups[p.group].stories.length) return { ...p, story: p.story + 1 };
    if (p.group + 1 < groups.length) return { group: p.group + 1, story: firstUnseen(p.group + 1) };
    return { ...p, story: p.story + 1 }; // past the end: closes below
  });
  const previous = () => setPosition((p) => {
    if (p.story > 0) return { ...p, story: p.story - 1 };
    if (p.group > 0) return { group: p.group - 1, story: 0 };
    return p;
  });

  useEffect(() => {
    if (!story) {
      onClose();
      return;
    }
    setProgress(0);
    setReply('');
    setLiked(Boolean(story._liked));
    if (!story.seen) {
      storiesApi.view(story._id).then(() => onSeen(story._id)).catch(() => {});
    }
  }, [story?._id]);

  // Photos advance on a timer; videos drive the bar from their own clock.
  useEffect(() => {
    if (!story || isVideo || paused) return undefined;
    let last = performance.now();
    let frame = requestAnimationFrame(function tick(now) {
      const step = (now - last) / PHOTO_MS;
      last = now;
      setProgress((p) => Math.min(1, p + step));
      frame = requestAnimationFrame(tick);
    });
    return () => cancelAnimationFrame(frame);
  }, [story?._id, paused, isVideo]);

  useEffect(() => {
    if (progress >= 1) next();
  }, [progress]);

  useEffect(() => {
    if (!video.current) return;
    if (paused) video.current.pause();
    else video.current.play().catch(() => setMuted(true));
  }, [paused, story?._id, muted]);

  useEffect(() => {
    const onKey = (event) => {
      if (typing) return;
      if (event.key === 'Escape') onClose();
      if (event.key === 'ArrowRight') next();
      if (event.key === 'ArrowLeft') previous();
    };
    document.addEventListener('keydown', onKey);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = overflow;
    };
  });

  if (!story) return null;

  const press = () => {
    pressedAt.current = Date.now();
    setHeld(true);
  };
  const release = (direction) => {
    setHeld(false);
    if (Date.now() - pressedAt.current < 220) direction();
  };

  const toggleLike = async () => {
    setLiked((v) => !v);
    try {
      const { data } = await storiesApi.toggleLike(story._id);
      setLiked(data.liked);
    } catch (err) {
      setLiked((v) => !v);
      dispatch(pushToast(errorMessage(err, 'Could not like this story.'), 'error'));
    }
  };

  const sendReply = async (event) => {
    event.preventDefault();
    if (!reply.trim()) return;
    const form = new FormData();
    form.append('text', reply.trim());
    form.append('storyId', story._id);
    try {
      await messagesApi.sendMessage(group.author._id, form);
      setReply('');
      document.activeElement?.blur();
      dispatch(pushToast('Reply sent', 'success'));
    } catch (err) {
      dispatch(pushToast(errorMessage(err, 'Could not send your reply.'), 'error'));
    }
  };

  const remove = async () => {
    setConfirming(true);
    const yes = await confirmAction({ title: 'Delete this story?', confirmLabel: 'Delete', danger: true });
    setConfirming(false);
    if (!yes) return;
    try {
      await storiesApi.remove(story._id);
      onRemoved(story._id);
      onClose();
    } catch (err) {
      dispatch(pushToast(errorMessage(err, 'Could not delete the story.'), 'error'));
    }
  };

  return createPortal(
    <div className="fixed inset-0 z-[1000] flex animate-fade items-center justify-center bg-neutral-950 text-white">
      <div className="relative flex h-full w-full max-w-md flex-col overflow-hidden sm:h-[92dvh] sm:rounded-xl">
        <div className="absolute inset-x-0 top-0 z-20 bg-gradient-to-b from-black/70 to-transparent px-3 pb-6 pt-[calc(env(safe-area-inset-top)+0.5rem)]">
          <div className="flex gap-1">
            {group.stories.map((s, i) => (
              <span key={s._id} className="h-0.5 flex-1 overflow-hidden rounded bg-white/35">
                <span className="block h-full bg-white" style={{ width: `${i < position.story ? 100 : i === position.story ? progress * 100 : 0}%` }} />
              </span>
            ))}
          </div>
          <div className="mt-2.5 flex items-center gap-2">
            <Link to={`/profile/${group.author.username}`} onClick={onClose} className="flex min-w-0 items-center gap-2">
              <Avatar src={group.author.profilePicture?.url} alt={group.author.username} size="sm" />
              <span className="truncate text-sm font-semibold">{group.author.username}</span>
              <span className="text-sm text-white/70">{timeAgo(story.createdAt)}</span>
            </Link>
            <span className="flex-1" />
            {isVideo && (
              <button type="button" onClick={() => setMuted((v) => !v)} className="p-2" aria-label={muted ? 'Unmute' : 'Mute'}>
                {muted ? <VolumeX size={20} /> : <Volume2 size={20} />}
              </button>
            )}
            <button type="button" onClick={onClose} className="p-1" aria-label="Close"><X size={26} /></button>
          </div>
        </div>

        <div className="relative min-h-0 flex-1 select-none">
          {story.media?.url ? (
            isVideo ? (
              <video
                key={story._id}
                ref={video}
                src={story.media.url}
                playsInline
                autoPlay
                muted={muted}
                onTimeUpdate={(e) => setProgress(e.target.currentTime / (e.target.duration || 1))}
                onEnded={next}
                className="h-full w-full object-contain"
              />
            ) : (
              <img src={story.media.url} alt={story.text || 'Story'} draggable="false" className="h-full w-full object-contain" />
            )
          ) : (
            <div className="flex h-full items-center justify-center bg-brand p-8 text-center font-display text-2xl font-bold">{story.text}</div>
          )}
          {story.media?.url && story.text && (
            <p className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 to-transparent p-5 pt-10 text-center text-sm font-medium">{story.text}</p>
          )}
          <button type="button" aria-label="Previous story" className="absolute inset-y-0 left-0 w-1/3" onPointerDown={press} onPointerUp={() => release(previous)} onPointerCancel={() => setHeld(false)} />
          <button type="button" aria-label="Next story" className="absolute inset-y-0 right-0 w-2/3" onPointerDown={press} onPointerUp={() => release(next)} onPointerCancel={() => setHeld(false)} />
        </div>

        <div className="safe-bottom bg-black">
          {own ? (
            <div className="flex items-center justify-between px-4 py-3 text-sm font-semibold">
              <button type="button" onClick={() => setViewers(true)} className="flex items-center gap-2"><Eye size={20} /> Viewers</button>
              <button type="button" onClick={remove} className="flex items-center gap-2"><Trash2 size={19} /> Delete</button>
            </div>
          ) : (
            <form onSubmit={sendReply} className="flex items-center gap-2 px-3 py-2.5">
              <input
                value={reply}
                onChange={(e) => setReply(e.target.value)}
                onFocus={() => setTyping(true)}
                onBlur={() => setTyping(false)}
                maxLength={500}
                placeholder={`Reply to ${group.author.username}…`}
                className="min-w-0 flex-1 rounded-full border border-white/40 bg-transparent px-4 py-2.5 text-sm outline-none placeholder:text-white/60"
              />
              <button type="button" onClick={toggleLike} className="p-2" aria-label="Like story" aria-pressed={liked}>
                <Heart size={26} className={liked ? 'fill-rose-500 text-rose-500' : ''} />
              </button>
              <button type="submit" disabled={!reply.trim()} onMouseDown={(e) => e.preventDefault()} className="p-2 disabled:opacity-40" aria-label="Send reply"><Send size={24} /></button>
            </form>
          )}
        </div>
      </div>

      {viewers && (
        <UserListModal
          title="Viewed by"
          onClose={() => setViewers(false)}
          load={() => storiesApi.viewers(story._id).then(({ data }) => data.users)}
          action={(user) => user.liked && <Heart size={18} className="fill-rose-500 text-rose-500" aria-label="Liked" />}
        />
      )}
    </div>,
    document.body
  );
}
