import React, { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { Hash } from 'lucide-react';
import PostGrid from '../components/PostGrid';
import { EmptyState, PageHeader, PageLoader } from '../components/ui';
import { postsApi } from '../api/resources';

export default function TagPage() {
  const { tag } = useParams();
  const [posts, setPosts] = useState(null);

  useEffect(() => {
    setPosts(null);
    postsApi.getByTag(tag).then(({ data }) => setPosts(data.posts)).catch(() => setPosts([]));
  }, [tag]);

  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader title={`#${tag}`} back="/explore" />
      {posts === null ? <PageLoader /> : posts.length ? <PostGrid posts={posts} /> : <EmptyState icon={Hash} title="No posts yet">Be the first to use #{tag}.</EmptyState>}
    </div>
  );
}
