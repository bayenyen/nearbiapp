import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useDispatch, useSelector } from 'react-redux';
import { Bookmark, Camera, Clapperboard, Grid3x3, Lock, Repeat2, Settings, SquareUser, UserX } from 'lucide-react';
import Avatar from '../components/Avatar';
import PostGrid from '../components/PostGrid';
import StoryViewer from '../components/StoryViewer';
import UserListModal from '../components/UserListModal';
import { FollowButton } from '../components/UserRow';
import { EmptyState, PageHeader, PageLoader, Verified } from '../components/ui';
import { postsApi, storiesApi, usersApi } from '../api/resources';
import { openCreate, pushToast } from '../features/ui/uiSlice';
import { confirmAction } from '../utils/confirm';
import RichText from '../components/RichText';
import { compactNumber, errorMessage, sameId } from '../utils/format';
import { formatPresence } from '../utils/presence';

export default function ProfilePage() {
  const { username } = useParams();
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const me = useSelector((s) => s.auth.user);
  const storiesVersion = useSelector((s) => s.ui.storiesVersion);
  const [data, setData] = useState(null); // profile response
  const [error, setError] = useState('');
  const [tab, setTab] = useState('posts');
  const [posts, setPosts] = useState({});
  const [stories, setStories] = useState([]);
  const [viewingStory, setViewingStory] = useState(false);
  const [list, setList] = useState(null); // 'followers' | 'following'

  const isOwner = me?.username?.toLowerCase() === username.toLowerCase();

  useEffect(() => {
    let active = true;
    setData(null);
    setError('');
    setPosts({});
    setTab('posts');
    setList(null);
    usersApi.getProfile(username)
      .then((res) => active && setData(res.data))
      .catch((err) => active && setError(errorMessage(err, 'Could not load this profile.')));
    return () => { active = false; };
  }, [username]);

  const canView = data?.canViewFull;
  const profile = data?.user;
  const feedKey = tab === 'reels' ? 'posts' : tab;

  useEffect(() => {
    if (!canView || posts[feedKey]) return;
    const load = { posts: postsApi.getUserPosts, reposts: postsApi.getUserReposts, tagged: postsApi.getUserTagged }[feedKey];
    load(username)
      .then((res) => setPosts((current) => ({ ...current, [feedKey]: res.data.posts })))
      .catch((err) => {
        setPosts((current) => ({ ...current, [feedKey]: [] }));
        dispatch(pushToast(errorMessage(err, 'Could not load posts.'), 'error'));
      });
  }, [canView, feedKey, posts, username, dispatch]);

  useEffect(() => {
    if (!profile) return;
    storiesApi.getAll()
      .then((res) => setStories((res.data.stories || []).filter((s) => sameId(s.author._id, profile.id))))
      .catch(() => {});
  }, [profile?.id, storiesVersion]);

  const header = (
    <PageHeader
      title={username}
      back="/feed"
      right={isOwner && <Link to="/settings" className="icon-btn" aria-label="Settings"><Settings size={22} /></Link>}
    />
  );

  if (error) return <>{header}<EmptyState icon={UserX} title="User not found">{error}</EmptyState></>;
  if (!data) return <>{header}<PageLoader /></>;

  const visiblePosts = tab === 'reels' ? posts.posts?.filter((p) => p.media?.[0]?.type === 'video') : posts[feedKey];
  const unseenStory = stories.some((s) => !s.seen);

  const onFollowChange = (next, delta) => {
    const nowVisible = !profile.isPrivate || next.following;
    setData((d) => ({
      ...d,
      isFollowing: next.following,
      requested: next.requested,
      canViewFull: nowVisible,
      user: { ...d.user, followersCount: d.user.followersCount + delta },
    }));
    if (!nowVisible) setPosts({});
  };

  const stats = (
    <>
      {[['posts', profile.postsCount ?? 0], ['followers', profile.followersCount ?? 0], ['following', profile.followingCount ?? 0]].map(([key, value]) => (
        <button key={key} type="button" disabled={key === 'posts' || !canView} onClick={() => setList(key)} className="flex flex-col items-center sm:flex-row sm:gap-1.5">
          <strong className="text-base">{compactNumber(value)}</strong>
          <span className="text-sm text-slate-faint">{key}</span>
        </button>
      ))}
    </>
  );

  const actions = isOwner ? (
    <>
      <Link to="/settings?tab=edit" className="btn-secondary flex-1 sm:flex-none">Edit profile</Link>
      <Link to="/saved?tab=archive" className="btn-secondary flex-1 sm:flex-none">View archive</Link>
    </>
  ) : (
    <>
      <FollowButton user={profile} isFollowing={data.isFollowing} requested={data.requested} followsYou={data.followsYou} onChange={onFollowChange} className="flex-1 sm:min-w-[130px] sm:flex-none" />
      <Link to={`/messages?user=${profile.id}`} className="btn-secondary flex-1 sm:min-w-[130px] sm:flex-none">Message</Link>
    </>
  );

  const tabs = [
    ['posts', Grid3x3, 'Posts'],
    ['reels', Clapperboard, 'Reels'],
    ['reposts', Repeat2, 'Reposts'],
    ['tagged', SquareUser, 'Tagged'],
  ];

  const avatar = (
    <Avatar src={profile.profilePicture?.url} alt={profile.username} size="xl" ring={stories.length ? (unseenStory ? 'story' : 'seen') : undefined} />
  );

  return (
    <div className="mx-auto max-w-3xl pb-6">
      {header}

      <section className="px-4 pt-5">
        <div className="flex items-center gap-5 sm:items-start sm:gap-10">
          {stories.length ? (
            <button type="button" onClick={() => setViewingStory(true)} aria-label="View story">{avatar}</button>
          ) : isOwner ? (
            <button type="button" onClick={() => dispatch(openCreate('story'))} aria-label="Add to your story">{avatar}</button>
          ) : avatar}

          <div className="min-w-0 flex-1">
            <div className="hidden items-center gap-3 sm:flex">
              <h2 className="mr-2 flex items-center gap-1 truncate text-xl font-semibold">{profile.username}<Verified show={profile.isVerified} size={18} /></h2>
              {actions}
            </div>
            <div className="flex justify-around sm:mt-5 sm:justify-start sm:gap-8">{stats}</div>
            <div className="mt-4 hidden sm:block"><Bio data={data} isOwner={isOwner} /></div>
          </div>
        </div>
        <div className="mt-4 sm:hidden"><Bio data={data} isOwner={isOwner} /></div>
        <div className="mt-4 flex gap-2 sm:hidden">{actions}</div>
      </section>

      {!canView ? (
        <div className="mt-6 border-t border-ink-line">
          <EmptyState icon={Lock} title="This account is private">
            {data.requested ? 'Your follow request is waiting for approval.' : 'Follow to see their photos and videos.'}
          </EmptyState>
        </div>
      ) : (
        <>
          <div className="mt-5 flex border-t border-ink-line" role="tablist">
            {tabs.map(([value, Icon, label]) => (
              <button key={value} type="button" role="tab" aria-selected={tab === value} aria-label={label} onClick={() => setTab(value)} className={`flex flex-1 items-center justify-center gap-2 border-t-2 py-3 text-xs font-bold uppercase tracking-wider ${tab === value ? '-mt-px border-paper' : 'border-transparent text-slate-mute'}`}>
                <Icon size={20} /><span className="hidden sm:inline">{label}</span>
              </button>
            ))}
            {isOwner && (
              <Link to="/saved" aria-label="Saved" className="flex flex-1 items-center justify-center gap-2 border-t-2 border-transparent py-3 text-xs font-bold uppercase tracking-wider text-slate-mute">
                <Bookmark size={20} /><span className="hidden sm:inline">Saved</span>
              </Link>
            )}
          </div>

          {!visiblePosts ? (
            <PageLoader />
          ) : visiblePosts.length ? (
            <PostGrid posts={visiblePosts} tall={tab === 'reels'} />
          ) : (
            <EmptyState icon={Camera} title={tab === 'tagged' ? 'No tagged posts' : tab === 'reposts' ? 'No reposts yet' : tab === 'reels' ? 'No reels yet' : 'No posts yet'}>
              {isOwner && tab === 'posts' && <button type="button" onClick={() => dispatch(openCreate('post'))} className="btn-primary mt-3">Share your first post</button>}
            </EmptyState>
          )}
        </>
      )}

      {list && (
        <UserListModal
          title={list === 'followers' ? 'Followers' : 'Following'}
          onClose={() => setList(null)}
          load={() => (list === 'followers' ? usersApi.getFollowers : usersApi.getFollowing)(profile.username).then((res) => res.data[list])}
          action={isOwner && list === 'followers' ? (user, removeRow) => (
            <button
              type="button"
              className="btn-secondary !py-1.5 text-xs"
              onClick={async () => {
                if (!(await confirmAction({ title: `Remove @${user.username}?`, message: 'They won’t be told they were removed.', confirmLabel: 'Remove', danger: true }))) return;
                try {
                  await usersApi.removeFollower(user._id);
                  removeRow();
                  setData((d) => ({ ...d, user: { ...d.user, followersCount: d.user.followersCount - 1 } }));
                } catch (err) {
                  dispatch(pushToast(errorMessage(err, 'Could not remove this follower.'), 'error'));
                }
              }}
            >
              Remove
            </button>
          ) : undefined}
        />
      )}

      {viewingStory && (
        <StoryViewer
          groups={[{ author: stories[0].author, stories }]}
          startGroup={0}
          onClose={() => setViewingStory(false)}
          onSeen={(id) => setStories((items) => items.map((s) => (s._id === id ? { ...s, seen: true } : s)))}
          onRemoved={(id) => setStories((items) => items.filter((s) => s._id !== id))}
        />
      )}
    </div>
  );
}

function Bio({ data, isOwner }) {
  const { user } = data;
  return (
    <div className="text-sm">
      <p className="flex items-center gap-1 font-semibold">{user.displayName || user.username}<Verified show={user.isVerified} /></p>
      {user.note && <p className="mt-1 inline-block rounded-2xl bg-ink-soft px-3 py-1 text-xs">💭 {user.note}</p>}
      {user.bio && <p className="mt-1 whitespace-pre-wrap break-words"><RichText text={user.bio} /></p>}
      {user.locationLabel && <p className="mt-1 text-slate-faint">📍 {user.locationLabel}</p>}
      {!isOwner && data.followsYou && <p className="mt-1 text-xs font-semibold text-slate-faint">Follows you</p>}
      {!isOwner && data.canViewFull && <p className="mt-1 text-xs text-slate-mute">{formatPresence(user)}</p>}
    </div>
  );
}
