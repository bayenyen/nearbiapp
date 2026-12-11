import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useDispatch } from 'react-redux';
import { Bookmark, ChevronLeft, Clapperboard, Heart, MessageCircle, MoreHorizontal, Send, Volume2, VolumeX } from 'lucide-react';
import Avatar from '../components/Avatar';
import CommentsSheet from '../components/CommentsSheet';
import PostMenu from '../components/PostMenu';
import ShareSheet from '../components/ShareSheet';
import RichText from '../components/RichText';
import usePostActions from '../components/usePostActions';
import { AutoVideo, HeartBurst, useDoubleTap } from '../components/PostMedia';
import { EmptyState, PageLoader, Verified } from '../components/ui';
import { postsApi } from '../api/resources';
import { openCreate, pushToast } from '../features/ui/uiSlice';
import { compactNumber, errorMessage } from '../utils/format';

export default function ReelsPage() {
  const dispatch = useDispatch();
  const [reels, setReels] = useState(null);
  const [muted, setMuted] = useState(true);
  const page = useRef(1);
  const busy = useRef(false);
  const done = useRef(false);
  const sentinel = useRef(null);

  const load = useCallback(async () => {
    if (busy.current || done.current) return;
    busy.current = true;
    try {
      const { data } = await postsApi.getReels(page.current);
      done.current = data.posts.length === 0;
      page.current += 1;
      setReels((list) => {
        const seen = new Set((list || []).map((p) => p._id));
        return [...(list || []), ...data.posts.filter((p) => !seen.has(p._id))];
      });
    } catch (err) {
      dispatch(pushToast(errorMessage(err, 'Could not load reels.'), 'error'));
      setReels((list) => list || []);
    } finally {
      busy.current = false;
    }
  }, [dispatch]);

  useEffect(() => { load(); }, [load]);

  useEffect(() => {
    if (!sentinel.current) return undefined;
    const observer = new IntersectionObserver((entries) => entries[0].isIntersecting && load(), { rootMargin: '800px' });
    observer.observe(sentinel.current);
    return () => observer.disconnect();
  }, [reels?.length, load]);

  if (!reels) return <PageLoader />;
  if (!reels.length) {
    return (
      <EmptyState icon={Clapperboard} title="No reels yet">
        Share a video and it shows up here.
        <br />
        <button type="button" onClick={() => dispatch(openCreate('post'))} className="btn-primary mt-3">Upload a video</button>
      </EmptyState>
    );
  }

  return (
    <div className="no-scrollbar h-[calc(100dvh-var(--mobile-nav-height))] snap-y snap-mandatory overflow-y-auto overscroll-contain bg-black md:h-[100dvh] md:bg-ink">
      {reels.map((post) => (
        <Reel key={post._id} post={post} muted={muted} onMute={() => setMuted((v) => !v)} onRemoved={(id) => setReels((list) => list.filter((p) => p._id !== id))} />
      ))}
      <div ref={sentinel} className="h-px" />
    </div>
  );
}

function Reel({ post: initial, muted, onMute, onRemoved }) {
  const { post, apply, toggleLike, toggleSave, toggleRepost } = usePostActions(initial);
  const [sheet, setSheet] = useState(null);
  const [paused, setPaused] = useState(false);
  const [burst, setBurst] = useState(0);
  const video = post.media.find((m) => m.type === 'video');
  const author = post.author || {};
  const close = () => setSheet(null);

  const tap = useDoubleTap(
    () => { setBurst(Date.now()); if (!post._liked) toggleLike(); },
    () => setPaused((v) => !v)
  );

  const side = (label, icon, onClick, count) => (
    <button type="button" onClick={onClick} className="flex flex-col items-center gap-1 text-xs font-semibold drop-shadow" aria-label={label}>
      {icon}
      {count > 0 && compactNumber(count)}
    </button>
  );

  return (
    <section className="flex h-full snap-start snap-always items-center justify-center md:py-4">
      <div className="relative h-full w-full overflow-hidden bg-black text-white md:aspect-[9/16] md:w-auto md:rounded-2xl">
        <div className="h-full w-full" onClick={tap}>
          <AutoVideo src={video.url} muted={muted} paused={paused || sheet !== null} className="h-full w-full object-contain" />
        </div>
        <HeartBurst burst={burst} />

        <div className="absolute inset-x-0 top-0 flex items-center justify-between p-3 pt-[calc(env(safe-area-inset-top)+0.75rem)]">
          <div className="flex items-center gap-1">
            <Link to="/feed" className="p-1 md:hidden" aria-label="Back"><ChevronLeft size={26} /></Link>
            <p className="font-display text-xl font-extrabold drop-shadow">Reels</p>
          </div>
          <button type="button" onClick={onMute} className="rounded-full bg-black/50 p-2" aria-label={muted ? 'Unmute' : 'Mute'}>
            {muted ? <VolumeX size={18} /> : <Volume2 size={18} />}
          </button>
        </div>

        <div className="absolute bottom-4 right-2 flex flex-col items-center gap-5">
          {side('Like', <Heart size={30} className={post._liked ? 'fill-rose-500 text-rose-500' : ''} />, toggleLike, post.likesCount)}
          {side('Comment', <MessageCircle size={30} />, () => setSheet('comments'), post.commentsCount)}
          {side('Share', <Send size={28} />, () => setSheet('share'))}
          {side('Save', <Bookmark size={28} className={post._saved ? 'fill-white' : ''} />, toggleSave)}
          {side('More', <MoreHorizontal size={26} />, () => setSheet('menu'))}
        </div>

        <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/75 to-transparent p-4 pr-16 pt-16">
          <div className="pointer-events-auto flex items-center gap-2">
            <Link to={`/profile/${author.username}`} className="flex min-w-0 items-center gap-2">
              <Avatar src={author.profilePicture?.url} alt={author.username} size="sm" />
              <span className="truncate text-sm font-semibold">{author.username}</span>
              <Verified show={author.isVerified} />
            </Link>
          </div>
          {post.caption && <p className="pointer-events-auto mt-2 line-clamp-3 text-sm"><RichText text={post.caption} /></p>}
        </div>
      </div>

      {sheet === 'comments' && <CommentsSheet post={post} onClose={close} onChange={apply} />}
      {sheet === 'share' && <ShareSheet post={post} onClose={close} onRepost={toggleRepost} />}
      {sheet === 'menu' && <PostMenu post={post} onClose={close} onChange={apply} onRemoved={onRemoved} />}
    </section>
  );
}
