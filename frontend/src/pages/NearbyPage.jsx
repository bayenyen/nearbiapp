import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useDispatch, useSelector } from 'react-redux';
import { LocateFixed, MapPin, MessageCircle, Navigation, ShieldCheck, Users } from 'lucide-react';
import Avatar from '../components/Avatar';
import NearbyMap from '../components/NearbyMap';
import useLiveLocation from '../components/useLiveLocation';
import { PageLoader, Spinner, Verified } from '../components/ui';
import { usersApi } from '../api/resources';
import { pushToast } from '../features/ui/uiSlice';
import { errorMessage, formatDistance, timeAgo } from '../utils/format';

const RADIUS_OPTIONS = [1, 5, 10, 50];
const SHARING = [['hidden', 'Off'], ['approximate', 'Approximate'], ['precise', 'Precise']];

export default function NearbyPage() {
  const dispatch = useDispatch();
  const me = useSelector((s) => s.auth.user);
  const [radius, setRadius] = useState(5);
  const [people, setPeople] = useState(null);
  const [privacy, setPrivacy] = useState(null);
  const [focus, setFocus] = useState(null);
  const [selectedId, setSelectedId] = useState(null);
  const radiusRef = useRef(radius);
  radiusRef.current = radius;
  const rows = useRef({});

  const load = useCallback(async () => {
    try {
      const { data } = await usersApi.getNearby(radiusRef.current);
      setPeople(data.users || []);
    } catch (err) {
      setPeople([]);
      if (err.response?.status !== 400) dispatch(pushToast(errorMessage(err, 'Could not load nearby people.'), 'error'));
    }
  }, [dispatch]);

  const { status, position, start } = useLiveLocation(load);
  const located = Boolean(position);

  useEffect(() => {
    usersApi.getPrivacy().then(({ data }) => setPrivacy(data.privacySettings)).catch(() => {});
  }, []);

  useEffect(() => {
    if (!located) return undefined;
    load();
    const interval = setInterval(() => document.visibilityState === 'visible' && load(), 15000);
    return () => clearInterval(interval);
  }, [located, radius, load]);

  const updatePrivacy = async (changes) => {
    const previous = privacy;
    const next = { ...privacy, ...changes };
    // Turning sharing on needs an audience; start with the narrower one.
    if (next.locationSharing !== 'hidden' && next.locationVisibility === 'nobody') next.locationVisibility = 'followers';
    setPrivacy(next);
    try {
      await usersApi.updatePrivacy({ locationSharing: next.locationSharing, locationVisibility: next.locationVisibility });
      load();
    } catch (err) {
      setPrivacy(previous);
      dispatch(pushToast(errorMessage(err, 'Could not update sharing.'), 'error'));
    }
  };

  if (status === 'checking') return <PageLoader />;
  if (status !== 'granted' || !position) {
    return <LocationGate status={status} onAllow={start} />;
  }

  const sharing = privacy && privacy.locationSharing !== 'hidden' && privacy.locationVisibility !== 'nobody';
  const recenter = () => setFocus({ center: [position.latitude, position.longitude], at: Date.now() });
  const select = (person) => {
    setSelectedId(person._id);
    const [lng, lat] = person.location.coordinates;
    setFocus({ center: [lat, lng], at: Date.now() });
    rows.current[person._id]?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  };

  return (
    <div className="flex h-[calc(100dvh-var(--mobile-nav-height))] flex-col md:h-[100dvh] lg:flex-row">
      <div className="relative z-0 h-[52%] shrink-0 lg:h-full lg:flex-1">
        <NearbyMap me={position} myPhoto={me?.profilePicture?.url} myName={me?.username} people={people || []} focus={focus} onSelect={select} />

        <div className="pointer-events-none absolute inset-x-3 top-[calc(env(safe-area-inset-top)+0.75rem)] z-[500] flex flex-wrap items-start justify-between gap-2">
          <div className="pointer-events-auto flex gap-1 rounded-full border border-ink-line bg-ink/95 p-1 shadow-lg" role="group" aria-label="Search radius">
            {RADIUS_OPTIONS.map((value) => (
              <button key={value} type="button" onClick={() => setRadius(value)} aria-pressed={radius === value} className={`rounded-full px-3 py-1.5 text-xs font-bold ${radius === value ? 'bg-paper text-ink' : 'text-slate-faint'}`}>
                {value} km
              </button>
            ))}
          </div>
          <p className={`pointer-events-auto flex items-center gap-1.5 rounded-full border border-ink-line bg-ink/95 px-3 py-2 text-xs font-semibold shadow-lg ${position.accuracy > 100 ? 'text-amber-500' : 'text-emerald-500'}`}>
            <Navigation size={13} /> Accurate to {position.accuracy >= 1000 ? `${(position.accuracy / 1000).toFixed(1)} km` : `${position.accuracy} m`}
          </p>
        </div>

        <button type="button" onClick={recenter} className="absolute bottom-6 right-3 z-[500] flex h-12 w-12 items-center justify-center rounded-full border border-ink-line bg-ink shadow-xl" aria-label="Centre on me">
          <LocateFixed size={22} className="text-sky-500" />
        </button>
      </div>

      <section className="flex min-h-0 flex-1 flex-col border-ink-line lg:w-[380px] lg:flex-none lg:border-l">
        <div className="shrink-0 space-y-2 border-b border-ink-line p-3">
          <div className="flex items-center justify-between gap-2">
            <h1 className="font-display text-lg font-extrabold">Nearby</h1>
            <span className={`flex items-center gap-1 text-xs font-semibold ${sharing ? 'text-emerald-500' : 'text-slate-mute'}`}>
              <ShieldCheck size={14} />{sharing ? 'You’re visible' : 'You’re hidden'}
            </span>
          </div>
          {privacy && (
            <>
              <div className="grid grid-cols-3 gap-1 rounded-xl bg-ink-soft p-1" role="group" aria-label="Share my location">
                {SHARING.map(([value, label]) => (
                  <button key={value} type="button" onClick={() => updatePrivacy({ locationSharing: value })} aria-pressed={privacy.locationSharing === value} className={`rounded-lg py-1.5 text-xs font-bold ${privacy.locationSharing === value ? 'bg-ink shadow' : 'text-slate-faint'}`}>
                    {label}
                  </button>
                ))}
              </div>
              {privacy.locationSharing !== 'hidden' && (
                <label className="flex items-center justify-between gap-2 text-xs font-semibold text-slate-faint">
                  Who can see me
                  <select value={privacy.locationVisibility} onChange={(e) => updatePrivacy({ locationVisibility: e.target.value })} className="rounded-lg border border-ink-line bg-ink-soft px-2 py-1.5 text-paper">
                    <option value="everyone">Everyone</option>
                    <option value="followers">People who follow me</option>
                    <option value="friends">Friends (we follow each other)</option>
                    <option value="nobody">Nobody</option>
                  </select>
                </label>
              )}
            </>
          )}
          {position.accuracy > 500 && (
            <p className="rounded-lg bg-amber-500/10 px-3 py-2 text-xs text-amber-600">
              Your position is only approximate right now. Turn on GPS / precise location, or use a phone. Computers estimate it from the network.
            </p>
          )}
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
          {people === null ? (
            <div className="flex justify-center py-8"><Spinner /></div>
          ) : people.length === 0 ? (
            <div className="px-6 py-8 text-center">
              <Users size={30} className="mx-auto text-slate-mute" />
              <p className="mt-2 text-sm font-bold">Nobody within {radius} km yet</p>
              <p className="mt-1 text-xs text-slate-faint">People appear when they share their location with you and have opened nearbi in the last 24 hours.</p>
            </div>
          ) : (
            people.map((person) => (
              <div key={person._id} ref={(node) => { rows.current[person._id] = node; }} className={`flex items-center gap-3 px-3 py-2.5 ${selectedId === person._id ? 'bg-ink-soft' : ''}`}>
                <button type="button" onClick={() => select(person)} className="flex min-w-0 flex-1 items-center gap-3 text-left">
                  <Avatar src={person.profilePicture?.url} alt={person.username} online={person.isOnline} />
                  <span className="min-w-0">
                    <span className="flex items-center gap-1 text-sm font-semibold"><span className="truncate">{person.username}</span><Verified show={person.isVerified} /></span>
                    <span className="block truncate text-xs text-slate-faint">
                      <MapPin size={11} className="inline" /> {person.approximate ? `about ${formatDistance(Math.max(person.distanceMeters, 1000))}` : `${formatDistance(person.distanceMeters)} away`}
                      {' · '}{timeAgo(person.location.updatedAt) === 'now' ? 'just now' : `${timeAgo(person.location.updatedAt)} ago`}
                    </span>
                  </span>
                </button>
                <Link to={`/profile/${person.username}`} className="btn-secondary !px-3 !py-1.5 text-xs">View</Link>
                <Link to={`/messages?user=${person._id}`} className="icon-btn" aria-label={`Message ${person.username}`}><MessageCircle size={20} /></Link>
              </div>
            ))
          )}
        </div>
      </section>
    </div>
  );
}

function LocationGate({ status, onAllow }) {
  const copy = {
    prompt: ['See who’s around you', 'Allow location to show your position on the map. You stay hidden from others until you choose to share.'],
    locating: ['Finding you…', 'Waiting for your device to get a position.'],
    denied: ['Location is blocked', 'Allow location for this site in your browser or phone settings, then try again.'],
    unavailable: ['Can’t find your position', 'Check that GPS or location services are on, then try again.'],
    unsupported: ['Location isn’t supported', 'This browser can’t share your location.'],
  }[status] || ['Finding you…', ''];

  return (
    <div className="flex h-[calc(100dvh-var(--mobile-nav-height))] flex-col items-center justify-center px-8 text-center md:h-[100dvh]">
      <div className="relative mb-6">
        <span className="absolute inset-0 animate-radar rounded-full bg-coral/40" />
        <span className="relative flex h-20 w-20 items-center justify-center rounded-full bg-brand text-white"><MapPin size={36} /></span>
      </div>
      <h1 className="font-display text-2xl font-extrabold">{copy[0]}</h1>
      <p className="mt-2 max-w-xs text-sm text-slate-faint">{copy[1]}</p>
      {status === 'locating' && <Spinner className="mt-5" size={28} />}
      {['prompt', 'denied', 'unavailable'].includes(status) && (
        <button type="button" onClick={onAllow} className="btn-brand mt-6 !px-8 !py-3">{status === 'prompt' ? 'Allow location' : 'Try again'}</button>
      )}
    </div>
  );
}
