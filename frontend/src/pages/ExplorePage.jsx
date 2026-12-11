import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Compass, Hash, Search, X } from 'lucide-react';
import PostGrid from '../components/PostGrid';
import Suggestions from '../components/Suggestions';
import UserRow from '../components/UserRow';
import { EmptyState, PageLoader } from '../components/ui';
import { postsApi, usersApi } from '../api/resources';

export default function ExplorePage() {
  const [query, setQuery] = useState('');
  const [users, setUsers] = useState(null);
  const [posts, setPosts] = useState(null);

  useEffect(() => {
    postsApi.getTrending().then(({ data }) => setPosts(data.posts)).catch(() => setPosts([]));
  }, []);

  const term = query.trim().replace(/^[@#]/, '');
  const tag = term.replace(/[^\p{L}\p{N}_]/gu, '').toLowerCase();

  useEffect(() => {
    if (!term) return setUsers(null);
    let active = true;
    const timer = setTimeout(() => {
      usersApi.search(term)
        .then(({ data }) => active && setUsers(data.users))
        .catch(() => active && setUsers([]));
    }, 250);
    return () => { active = false; clearTimeout(timer); };
  }, [term]);

  return (
    <div className="mx-auto max-w-3xl md:py-4">
      <div className="safe-top sticky top-0 z-20 bg-ink/95 backdrop-blur">
        <div className="relative p-3 sm:px-1">
          <Search size={17} className="absolute left-6 top-1/2 -translate-y-1/2 text-slate-mute sm:left-4" />
          <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search people or #tags" className="field !py-2.5 !pl-10 !pr-10" autoCapitalize="none" />
          {query && (
            <button type="button" onClick={() => setQuery('')} className="absolute right-5 top-1/2 -translate-y-1/2 p-1 text-slate-faint sm:right-3" aria-label="Clear search">
              <X size={16} />
            </button>
          )}
        </div>
      </div>

      {term ? (
        <div>
          {tag && (
            <Link to={`/tags/${encodeURIComponent(tag)}`} className="flex items-center gap-3 px-4 py-2 hover:bg-ink-soft">
              <span className="flex h-11 w-11 items-center justify-center rounded-full ring-1 ring-ink-line"><Hash size={20} /></span>
              <span className="text-sm font-semibold">#{tag}</span>
            </Link>
          )}
          {users === null ? <PageLoader /> : users.length === 0 ? (
            <p className="py-10 text-center text-sm text-slate-faint">No accounts found.</p>
          ) : (
            users.map((user) => <UserRow key={user._id} user={user} subtitle={[user.displayName, `${user.followersCount || 0} followers`].filter(Boolean).join(' · ')} />)
          )}
        </div>
      ) : posts === null ? (
        <PageLoader />
      ) : (
        <>
          {posts.length ? <PostGrid posts={posts} /> : <EmptyState icon={Compass} title="Nothing trending yet">New posts will show up here.</EmptyState>}
          <Suggestions limit={8} className="py-5" />
        </>
      )}
    </div>
  );
}
