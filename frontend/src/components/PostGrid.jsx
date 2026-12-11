import React from 'react';
import { Link } from 'react-router-dom';
import { Copy, Heart, MessageCircle, Pin, Play } from 'lucide-react';
import { compactNumber } from '../utils/format';

export default function PostGrid({ posts, tall = false }) {
  return (
    <div className="grid grid-cols-3 gap-0.5 sm:gap-1">
      {posts.map((post) => {
        const cover = post.media?.[0];
        return (
          <Link key={post._id} to={`/post/${post._id}`} className={`group relative overflow-hidden bg-ink-soft ${tall ? 'aspect-[9/16]' : 'aspect-square'}`}>
            {!cover ? (
              <span className="flex h-full items-center justify-center bg-brand p-3 text-center text-xs font-semibold text-white sm:text-sm">
                <span className="line-clamp-4">{post.caption}</span>
              </span>
            ) : cover.type === 'video' ? (
              <video src={`${cover.url}#t=0.1`} muted playsInline preload="metadata" className="h-full w-full object-cover" />
            ) : (
              <img src={cover.url} alt={post.caption?.slice(0, 80) || 'Post'} loading="lazy" className="h-full w-full object-cover" />
            )}
            <span className="absolute right-1.5 top-1.5 flex gap-1 text-white drop-shadow">
              {post.isPinned && <Pin size={16} fill="currentColor" />}
              {cover?.type === 'video' ? <Play size={16} fill="currentColor" /> : post.media?.length > 1 && <Copy size={16} />}
            </span>
            <span className="absolute inset-0 hidden items-center justify-center gap-5 bg-black/40 text-sm font-bold text-white group-hover:flex">
              <span className="flex items-center gap-1"><Heart size={18} fill="currentColor" />{compactNumber(post.likesCount)}</span>
              <span className="flex items-center gap-1"><MessageCircle size={18} fill="currentColor" />{compactNumber(post.commentsCount)}</span>
            </span>
          </Link>
        );
      })}
    </div>
  );
}
