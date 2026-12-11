import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { Bookmark, Heart, MessageCircle, MoreHorizontal, Pin, Repeat2, Send } from 'lucide-react';
import { useSelector } from 'react-redux';
import Avatar from './Avatar';
import CommentsSheet from './CommentsSheet';
import PostMedia, { HeartBurst, useDoubleTap } from './PostMedia';
import PostMenu from './PostMenu';
import RichText from './RichText';
import ShareSheet from './ShareSheet';
import UserListModal from './UserListModal';
import usePostActions from './usePostActions';
import { Verified } from './ui';
import { postsApi } from '../api/resources';
import { compactNumber, sameId, timeAgo, userId } from '../utils/format';

export default function PostCard({ post: initial, onRemoved }) {
  const me = useSelector((s) => s.auth.user);
  const { post, apply, toggleLike, toggleSave, toggleRepost } = usePostActions(initial);
  const [sheet, setSheet] = useState(null); // comments | share | menu | likes
  const [expanded, setExpanded] = useState(false);
  const [burst, setBurst] = useState(0);
  const close = () => setSheet(null);

  const likeOnly = () => { if (!post._liked) toggleLike(); };
  const textTap = useDoubleTap(() => { setBurst(Date.now()); likeOnly(); });

  const media = post.media || [];
  const author = post.author || {};
  const own = sameId(author._id, userId(me));
  const caption = post.caption || '';
  const long = caption.length > 140;

  return (
    <article className="border-b border-ink-line pb-4 pt-3 sm:pt-4">
      <header className="flex items-center gap-2.5 px-3 pb-2.5 sm:px-0">
        <Link to={`/profile/${author.username}`}><Avatar src={author.profilePicture?.url} alt={author.username} size="sm" /></Link>
        <div className="min-w-0 flex-1 leading-tight">
          <p className="flex items-center gap-1 text-sm">
            <Link to={`/profile/${author.username}`} className="truncate font-semibold">{author.username}</Link>
            <Verified show={author.isVerified} />
            <span className="shrink-0 text-slate-faint">· <time dateTime={post.createdAt}>{timeAgo(post.createdAt)}</time></span>
          </p>
          {post.location?.label && <p className="truncate text-xs text-slate-faint">{post.location.label}</p>}
        </div>
        {post.isPinned && own && <Pin size={14} className="text-slate-faint" />}
        <button type="button" onClick={() => setSheet('menu')} className="icon-btn -mr-2" aria-label="Post options"><MoreHorizontal size={20} /></button>
      </header>

      {media.length > 0 ? (
        <PostMedia media={media} alt={caption.slice(0, 100) || `Post by ${author.username}`} onDoubleTap={likeOnly} />
      ) : (
        <div onClick={textTap} className="relative flex min-h-[220px] items-center justify-center bg-brand px-8 py-10 text-center text-white sm:rounded-md">
          <p className="whitespace-pre-wrap break-words font-display text-xl font-bold">{caption}</p>
          <HeartBurst burst={burst} />
        </div>
      )}

      <div className="flex items-center px-1 pt-1 sm:-mx-2 sm:px-0">
        <button type="button" onClick={toggleLike} className="icon-btn" aria-label="Like" aria-pressed={post._liked}>
          <Heart size={25} className={post._liked ? 'fill-coral text-coral' : ''} />
        </button>
        <button type="button" onClick={() => setSheet('comments')} className="icon-btn" aria-label="Comment"><MessageCircle size={25} /></button>
        <button type="button" onClick={() => setSheet('share')} className="icon-btn" aria-label="Share"><Send size={23} /></button>
        {!own && (
          <button type="button" onClick={toggleRepost} className="icon-btn" aria-label="Repost" aria-pressed={post._reposted}>
            <Repeat2 size={25} className={post._reposted ? 'text-emerald-500' : ''} />
          </button>
        )}
        <button type="button" onClick={toggleSave} className="icon-btn ml-auto" aria-label="Save" aria-pressed={post._saved}>
          <Bookmark size={24} className={post._saved ? 'fill-current' : ''} />
        </button>
      </div>

      <div className="space-y-1 px-3 text-sm sm:px-0">
        {post.likesCount > 0 && (
          <button type="button" onClick={() => setSheet('likes')} className="font-semibold">
            {compactNumber(post.likesCount)} {post.likesCount === 1 ? 'like' : 'likes'}
          </button>
        )}
        {media.length > 0 && caption && (
          <p className="whitespace-pre-wrap break-words">
            <Link to={`/profile/${author.username}`} className="mr-1.5 font-semibold">{author.username}</Link>
            <RichText text={long && !expanded ? `${caption.slice(0, 120).trimEnd()}…` : caption} />
            {long && !expanded && <button type="button" onClick={() => setExpanded(true)} className="ml-1 text-slate-faint">more</button>}
          </p>
        )}
        {post.isEdited && <p className="text-xs text-slate-mute">Edited</p>}
        <button type="button" onClick={() => setSheet('comments')} className="text-slate-faint">
          {post.commentsCount > 0 ? `View all ${post.commentsCount} comments` : 'Add a comment…'}
        </button>
      </div>

      {sheet === 'comments' && <CommentsSheet post={post} onClose={close} onChange={apply} />}
      {sheet === 'share' && <ShareSheet post={post} onClose={close} onRepost={toggleRepost} />}
      {sheet === 'menu' && <PostMenu post={post} onClose={close} onChange={apply} onRemoved={onRemoved} />}
      {sheet === 'likes' && <UserListModal title="Likes" onClose={close} load={() => postsApi.getLikes(post._id).then(({ data }) => data.users)} />}
    </article>
  );
}
