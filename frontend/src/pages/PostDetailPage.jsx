import React, { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Lock } from 'lucide-react';
import PostCard from '../components/PostCard';
import { EmptyState, PageHeader, PageLoader } from '../components/ui';
import { postsApi } from '../api/resources';
import { errorMessage } from '../utils/format';

export default function PostDetailPage() {
  const { postId } = useParams();
  const navigate = useNavigate();
  const [state, setState] = useState({ loading: true });

  useEffect(() => {
    setState({ loading: true });
    postsApi.getPost(postId)
      .then(({ data }) => setState({ post: data.post }))
      .catch((err) => setState({ error: errorMessage(err, 'Post not found.') }));
  }, [postId]);

  return (
    <div className="mx-auto max-w-[470px]">
      <PageHeader title="Post" back="/feed" />
      {state.loading ? (
        <PageLoader />
      ) : state.post ? (
        <PostCard post={state.post} onRemoved={() => navigate('/feed', { replace: true })} />
      ) : (
        <EmptyState icon={Lock} title="Not available">{state.error}</EmptyState>
      )}
    </div>
  );
}
