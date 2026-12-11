import React, { useEffect, useState } from 'react';
import UserRow, { FollowButton } from './UserRow';
import { usersApi } from '../api/resources';

export default function Suggestions({ limit = 5, className = '' }) {
  const [users, setUsers] = useState([]);

  useEffect(() => {
    usersApi.getSuggestions().then(({ data }) => setUsers(data.users || [])).catch(() => {});
  }, []);

  if (!users.length) return null;
  return (
    <section className={className}>
      <h2 className="px-4 pb-1 text-sm font-bold text-slate-faint">Suggested for you</h2>
      {users.slice(0, limit).map((user) => (
        <UserRow
          key={user._id}
          user={user}
          subtitle={user.mutual ? `Followed by ${user.mutual} you follow` : 'New on nearbi'}
          right={<FollowButton user={user} requested={user.requested} className="!px-3 !py-1.5 text-xs" />}
        />
      ))}
    </section>
  );
}
