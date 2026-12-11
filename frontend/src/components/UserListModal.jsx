import React, { useEffect, useState } from 'react';
import { Modal, PageLoader } from './ui';
import UserRow, { FollowButton } from './UserRow';

// Followers, following, likes and story viewers.
export default function UserListModal({ title, load, onClose, action, subtitle }) {
  const [users, setUsers] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    load()
      .then((list) => active && setUsers(list))
      .catch((err) => active && setError(err.response?.data?.message || 'Could not load this list.'));
    return () => { active = false; };
  }, []);

  return (
    <Modal title={title} onClose={onClose} className="h-[70dvh] sm:max-w-sm">
      {error ? (
        <p className="p-8 text-center text-sm text-slate-faint">{error}</p>
      ) : !users ? (
        <PageLoader />
      ) : users.length === 0 ? (
        <p className="p-8 text-center text-sm text-slate-faint">No one here yet.</p>
      ) : (
        <div className="py-2">
          {users.map((user) => (
            <UserRow
              key={user._id}
              user={user}
              onClick={onClose}
              subtitle={subtitle?.(user)}
              right={action
                ? action(user, () => setUsers((list) => list.filter((u) => u._id !== user._id)))
                : <FollowButton user={user} isFollowing={user.isFollowing} className="!py-1.5 text-xs" />}
            />
          ))}
        </div>
      )}
    </Modal>
  );
}
