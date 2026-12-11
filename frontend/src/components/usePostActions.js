import { useEffect, useState } from 'react';
import { useDispatch } from 'react-redux';
import { postsApi } from '../api/resources';
import { patchPost } from '../features/posts/postsSlice';
import { pushToast } from '../features/ui/uiSlice';
import { errorMessage } from '../utils/format';

// One post's state and reactions, shared by the feed card and the reel.
export default function usePostActions(initial) {
  const dispatch = useDispatch();
  const [post, setPost] = useState(initial);

  useEffect(() => setPost(initial), [initial]);

  const apply = (changes) => {
    setPost((current) => ({ ...current, ...changes }));
    dispatch(patchPost({ id: initial._id, changes }));
  };

  const fail = (err, fallback) => dispatch(pushToast(errorMessage(err, fallback), 'error'));

  const toggleLike = async () => {
    const before = { _liked: post._liked, likesCount: post.likesCount };
    apply({ _liked: !post._liked, likesCount: post.likesCount + (post._liked ? -1 : 1) });
    try {
      const { data } = await postsApi.toggleLike(post._id);
      apply({ _liked: data.liked, likesCount: data.likesCount });
    } catch (err) {
      apply(before);
      fail(err, 'Could not update your like.');
    }
  };

  const toggleSave = async () => {
    const before = post._saved;
    apply({ _saved: !before });
    try {
      const { data } = await postsApi.toggleSave(post._id);
      apply({ _saved: data.saved });
      dispatch(pushToast(data.saved ? 'Saved' : 'Removed from saved', 'success'));
    } catch (err) {
      apply({ _saved: before });
      fail(err, 'Could not update saved posts.');
    }
  };

  const toggleRepost = async () => {
    try {
      const { data } = await postsApi.repost(post._id);
      apply({ _reposted: data.reposted, shares: data.shares });
      dispatch(pushToast(data.reposted ? 'Reposted' : 'Repost removed', 'success'));
    } catch (err) {
      fail(err, 'Could not repost.');
    }
  };

  return { post, apply, toggleLike, toggleSave, toggleRepost };
}
