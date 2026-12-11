import React, { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useSelector } from 'react-redux';
import { Archive, Bookmark } from 'lucide-react';
import PostGrid from '../components/PostGrid';
import { EmptyState, PageHeader, PageLoader } from '../components/ui';
import { postsApi } from '../api/resources';

export default function SavedPage() {
  const [params, setParams] = useSearchParams();
  const me = useSelector((s) => s.auth.user);
  const archive = params.get('tab') === 'archive';
  const [posts, setPosts] = useState(null);

  useEffect(() => {
    let active = true;
    setPosts(null);
    (archive ? postsApi.getArchived() : postsApi.getSaved())
      .then(({ data }) => active && setPosts(data.posts))
      .catch(() => active && setPosts([]));
    return () => { active = false; };
  }, [archive]);

  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader title={archive ? 'Archive' : 'Saved'} back={`/profile/${me?.username}`} />
      <div className="flex border-b border-ink-line">
        {[['saved', Bookmark, 'Saved'], ['archive', Archive, 'Archive']].map(([value, Icon, label]) => {
          const active = archive === (value === 'archive');
          return (
            <button key={value} type="button" onClick={() => setParams({ tab: value }, { replace: true })} className={`flex flex-1 items-center justify-center gap-2 border-b-2 py-3 text-sm font-semibold ${active ? 'border-paper' : 'border-transparent text-slate-mute'}`}>
              <Icon size={17} />{label}
            </button>
          );
        })}
      </div>
      {posts === null ? <PageLoader /> : posts.length ? <PostGrid posts={posts} /> : (
        <EmptyState icon={archive ? Archive : Bookmark} title={archive ? 'Nothing archived' : 'Nothing saved yet'}>
          {archive ? 'Posts you archive are only visible to you, here.' : 'Tap the bookmark on a post to keep it here.'}
        </EmptyState>
      )}
    </div>
  );
}
