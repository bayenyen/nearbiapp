import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useDispatch, useSelector } from 'react-redux';
import { Camera, MapPin } from 'lucide-react';
import { fetchFeed } from '../features/posts/postsSlice';
import { openCreate } from '../features/ui/uiSlice';
import PostCard from '../components/PostCard';
import StoriesBar from '../components/StoriesBar';
import Suggestions from '../components/Suggestions';
import UserRow from '../components/UserRow';
import { EmptyState, Spinner } from '../components/ui';

const SCOPES = [['recent', 'For you'], ['following', 'Following']];

export default function FeedPage() {
  const dispatch = useDispatch();
  const { items, status, page, hasMore, scope: loadedScope } = useSelector((s) => s.posts);
  const me = useSelector((s) => s.auth.user);
  const [scope, setScope] = useState(loadedScope);
  const loaderRef = useRef(null);

  useEffect(() => {
    dispatch(fetchFeed({ page: 1, scope }));
  }, [dispatch, scope]);

  const loadMore = useCallback(() => {
    if (status === 'succeeded' && hasMore) dispatch(fetchFeed({ page: page + 1, scope }));
  }, [dispatch, status, hasMore, page, scope]);

  useEffect(() => {
    const observer = new IntersectionObserver((entries) => entries[0].isIntersecting && loadMore(), { rootMargin: '600px' });
    if (loaderRef.current) observer.observe(loaderRef.current);
    return () => observer.disconnect();
  }, [loadMore]);

  const loading = status === 'idle' || (status === 'loading' && items.length === 0);

  return (
    <div className="mx-auto flex max-w-5xl justify-center gap-10 sm:px-4 md:py-3">
      <div className="w-full min-w-0 max-w-[470px]">
        <StoriesBar />
        <div className="flex border-b border-ink-line" role="tablist">
          {SCOPES.map(([value, label]) => (
            <button key={value} type="button" role="tab" aria-selected={scope === value} onClick={() => setScope(value)} className={`flex-1 border-b-2 py-2.5 text-sm font-bold ${scope === value ? 'border-paper' : 'border-transparent text-slate-mute'}`}>
              {label}
            </button>
          ))}
        </div>

        {loading ? (
          <FeedSkeleton />
        ) : items.length === 0 ? (
          <>
            <EmptyState icon={Camera} title={status === 'failed' ? 'Couldn’t load your feed' : 'Nothing here yet'}>
              {status === 'failed' ? (
                <button type="button" onClick={() => dispatch(fetchFeed({ page: 1, scope }))} className="btn-primary mt-3">Try again</button>
              ) : (
                <>
                  Follow people or share your first post.
                  <br />
                  <button type="button" onClick={() => dispatch(openCreate('post'))} className="btn-primary mt-3">Create a post</button>
                </>
              )}
            </EmptyState>
            <Suggestions className="xl:hidden" />
          </>
        ) : (
          <>
            {items.map((post, index) => (
              <React.Fragment key={post._id}>
                <PostCard post={post} />
                {index === 2 && <Suggestions className="border-b border-ink-line py-3 xl:hidden" />}
              </React.Fragment>
            ))}
            <div ref={loaderRef} className="flex justify-center py-8">
              {status === 'loading' ? <Spinner /> : !hasMore && <p className="text-sm text-slate-mute">You’re all caught up</p>}
            </div>
          </>
        )}
      </div>

      <aside className="sticky top-0 hidden h-fit w-80 shrink-0 py-4 xl:block">
        <UserRow user={me || {}} right={<Link to="/settings" className="text-xs font-bold text-sky-500">Settings</Link>} />
        <Link to="/nearby" className="mx-4 my-3 flex items-center gap-3 rounded-2xl bg-brand p-4 text-white shadow-lg">
          <MapPin size={26} />
          <span><span className="block text-sm font-bold">Who’s nearby?</span><span className="text-xs text-white/85">Open the live map</span></span>
        </Link>
        <Suggestions />
        <p className="px-4 pt-6 text-xs text-slate-mute">© {new Date().getFullYear()} nearbi · Developed by Bryne Borinaga</p>
      </aside>
    </div>
  );
}

function FeedSkeleton() {
  return (
    <div className="animate-pulse space-y-6 px-3 py-4 sm:px-0">
      {[1, 2].map((i) => (
        <div key={i} className="space-y-3">
          <div className="flex items-center gap-3">
            <div className="h-8 w-8 rounded-full bg-ink-line" />
            <div className="h-3 w-28 rounded bg-ink-line" />
          </div>
          <div className="aspect-[4/5] rounded-md bg-ink-soft" />
        </div>
      ))}
    </div>
  );
}
