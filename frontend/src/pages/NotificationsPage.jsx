import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useDispatch } from 'react-redux';
import { Bell, Heart, MapPin } from 'lucide-react';
import Avatar from '../components/Avatar';
import { FollowButton } from '../components/UserRow';
import { EmptyState, PageHeader, PageLoader } from '../components/ui';
import { notificationsApi, usersApi } from '../api/resources';
import { pushToast } from '../features/ui/uiSlice';
import { enableNotifications, notificationState } from '../utils/push';
import { errorMessage, timeAgo } from '../utils/format';

function groupByAge(items) {
  const now = Date.now();
  const startOfDay = new Date().setHours(0, 0, 0, 0);
  const groups = { Today: [], 'This week': [], Earlier: [] };
  items.forEach((item) => {
    const at = new Date(item.createdAt).getTime();
    if (at >= startOfDay) groups.Today.push(item);
    else if (now - at < 7 * 86400000) groups['This week'].push(item);
    else groups.Earlier.push(item);
  });
  return Object.entries(groups).filter(([, list]) => list.length);
}

export default function NotificationsPage() {
  const dispatch = useDispatch();
  const [items, setItems] = useState(null);
  const [permission, setPermission] = useState(notificationState());

  useEffect(() => {
    let active = true;
    notificationsApi.getNotifications()
      .then(({ data }) => {
        if (!active) return;
        setItems(data.notifications || []);
        // Opening the page counts as reading; the highlight stays until you leave.
        if (data.notifications.some((n) => !n.read)) notificationsApi.markAllRead().catch(() => {});
      })
      .catch(() => {
        if (!active) return;
        setItems([]);
        dispatch(pushToast('Could not load notifications.', 'error'));
      });
    return () => { active = false; };
  }, [dispatch]);

  const enable = async () => {
    try {
      await enableNotifications();
      dispatch(pushToast('Notifications are on.', 'success'));
    } catch (err) {
      dispatch(pushToast(err.message, 'error'));
    }
    setPermission(notificationState());
  };

  const respond = async (notification, accept) => {
    const actorId = notification.actor._id;
    try {
      await (accept ? usersApi.acceptFollow(actorId) : usersApi.declineFollow(actorId));
      setItems((list) => (accept
        ? list.map((n) => (n._id === notification._id ? { ...n, pending: false, type: 'follow', message: `${n.actor.username} followed you.` } : n))
        : list.filter((n) => n._id !== notification._id)));
    } catch (err) {
      dispatch(pushToast(errorMessage(err, 'Could not answer the request.'), 'error'));
    }
  };

  const requests = items?.filter((n) => n.pending) || [];
  const rest = items?.filter((n) => !n.pending && n.type !== 'follow_request') || [];

  const row = (n) => {
    const actor = n.actor;
    const name = actor?.username || 'Someone';
    const text = n.message?.startsWith(`${name} `) ? n.message.slice(name.length + 1) : n.message || 'interacted with you.';
    const target = n.post ? `/post/${n.post._id}` : n.type === 'nearby' ? '/nearby' : `/profile/${name}`;
    const media = n.post?.media?.[0];

    return (
      <li key={n._id} className={`flex items-center gap-3 px-4 py-2.5 ${n.read ? '' : 'bg-coral/10'}`}>
        <Link to={`/profile/${name}`}><Avatar src={actor?.profilePicture?.url} alt={name} /></Link>
        <Link to={target} className="min-w-0 flex-1 text-sm">
          <span className="font-semibold">{name}</span> {text} <span className="text-slate-mute">{timeAgo(n.createdAt)}</span>
        </Link>
        {n.pending ? (
          <div className="flex gap-1.5">
            <button type="button" onClick={() => respond(n, true)} className="btn-primary !px-3 !py-1.5 text-xs">Confirm</button>
            <button type="button" onClick={() => respond(n, false)} className="btn-secondary !px-3 !py-1.5 text-xs">Delete</button>
          </div>
        ) : media ? (
          <Link to={target} className="h-11 w-11 shrink-0 overflow-hidden rounded bg-ink-soft">
            {media.type === 'video' ? <video src={`${media.url}#t=0.1`} muted className="h-full w-full object-cover" /> : <img src={media.url} alt="" className="h-full w-full object-cover" />}
          </Link>
        ) : n.type === 'follow' && actor ? (
          <FollowButton user={actor} isFollowing={n.isFollowing} followsYou className="!px-3 !py-1.5 text-xs" />
        ) : n.type === 'nearby' ? (
          <Link to="/nearby" className="btn-secondary !px-3 !py-1.5 text-xs"><MapPin size={14} />Map</Link>
        ) : null}
      </li>
    );
  };

  return (
    <div className="mx-auto max-w-xl">
      <PageHeader title="Notifications" back="/feed" />

      {permission === 'default' && (
        <div className="m-3 flex items-center gap-3 rounded-2xl border border-ink-line p-4">
          <Bell size={22} />
          <p className="min-w-0 flex-1 text-sm">Get notified even when nearbi is closed.</p>
          <button type="button" onClick={enable} className="btn-primary !py-1.5 text-xs">Turn on</button>
        </div>
      )}

      {items === null ? (
        <PageLoader />
      ) : !requests.length && !rest.length ? (
        <EmptyState icon={Heart} title="Activity on your posts">When someone likes, comments or follows you, it shows here.</EmptyState>
      ) : (
        <>
          {requests.length > 0 && (
            <section>
              <h2 className="px-4 pb-1 pt-4 text-sm font-bold">Follow requests</h2>
              <ul>{requests.map(row)}</ul>
            </section>
          )}
          {groupByAge(rest).map(([label, list]) => (
            <section key={label}>
              <h2 className="px-4 pb-1 pt-4 text-sm font-bold">{label}</h2>
              <ul>{list.map(row)}</ul>
            </section>
          ))}
        </>
      )}
    </div>
  );
}
