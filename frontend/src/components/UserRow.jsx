import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useDispatch, useSelector } from 'react-redux';
import Avatar from './Avatar';
import { Verified } from './ui';
import { usersApi } from '../api/resources';
import { pushToast } from '../features/ui/uiSlice';
import { confirmAction } from '../utils/confirm';
import { errorMessage, sameId, userId } from '../utils/format';

export function FollowButton({ user, isFollowing, requested, followsYou, onChange, className = '' }) {
  const dispatch = useDispatch();
  const me = useSelector((s) => s.auth.user);
  const [state, setState] = useState({ following: Boolean(isFollowing), requested: Boolean(requested) });
  const [busy, setBusy] = useState(false);
  const targetId = userId(user);

  useEffect(() => {
    setState({ following: Boolean(isFollowing), requested: Boolean(requested) });
  }, [isFollowing, requested, targetId]);

  if (sameId(targetId, userId(me))) return null;

  const toggle = async (event) => {
    event.preventDefault();
    event.stopPropagation();
    if (state.following && !(await confirmAction({ title: `Unfollow @${user.username}?`, confirmLabel: 'Unfollow', danger: true }))) return;
    setBusy(true);
    try {
      let next;
      if (state.following || state.requested) {
        await usersApi.unfollow(targetId);
        next = { following: false, requested: false };
      } else {
        const { data } = await usersApi.follow(targetId);
        next = { following: !data.requested, requested: Boolean(data.requested) };
      }
      const delta = Number(next.following) - Number(state.following);
      setState(next);
      onChange?.(next, delta);
    } catch (err) {
      dispatch(pushToast(errorMessage(err, 'Action failed'), 'error'));
    } finally {
      setBusy(false);
    }
  };

  const label = state.following ? 'Following' : state.requested ? 'Requested' : followsYou ? 'Follow back' : 'Follow';
  return (
    <button type="button" onClick={toggle} disabled={busy} className={`${state.following || state.requested ? 'btn-secondary' : 'btn-primary'} ${className}`}>
      {label}
    </button>
  );
}

export default function UserRow({ user, subtitle, right, onClick, ring }) {
  return (
    <div className="flex items-center gap-3 px-4 py-2">
      <Link to={`/profile/${user.username}`} onClick={onClick} className="flex min-w-0 flex-1 items-center gap-3">
        <Avatar src={user.profilePicture?.url} alt={user.username} size="md" ring={ring} />
        <span className="min-w-0">
          <span className="flex items-center gap-1 text-sm font-semibold"><span className="truncate">{user.username}</span><Verified show={user.isVerified} /></span>
          <span className="block truncate text-xs text-slate-faint">{subtitle ?? user.displayName}</span>
        </span>
      </Link>
      {right}
    </div>
  );
}
