import { useCallback, useEffect, useRef, useState } from 'react';
import { usersApi } from '../api/resources';
import { geolocationPermission, movedMeters, toPosition } from '../utils/location';

/**
 * Watches the device position and keeps the server copy current.
 * Phones start with a rough network fix and sharpen as GPS locks on, so a
 * worse reading never replaces a better recent one.
 */
export default function useLiveLocation(onSaved) {
  const [status, setStatus] = useState('checking'); // checking | prompt | locating | granted | denied | unsupported | unavailable
  const [position, setPosition] = useState(null);
  const best = useRef(null);
  const watch = useRef(null);
  const sent = useRef({ at: 0, position: null });
  const saved = useRef(onSaved);
  saved.current = onSaved;

  const push = useCallback(async (next) => {
    const previous = sent.current;
    const since = Date.now() - previous.at;
    const worthIt = !previous.position
      || movedMeters(previous.position, next) > 20
      || next.accuracy < previous.position.accuracy * 0.7
      || since > 60000;
    if (!worthIt || since < 5000) return;
    sent.current = { at: Date.now(), position: next };
    try {
      await usersApi.updateLocation(next);
      saved.current?.();
    } catch {
      sent.current = previous;
    }
  }, []);

  const start = useCallback(() => {
    if (!navigator.geolocation) return setStatus('unsupported');
    if (watch.current !== null) navigator.geolocation.clearWatch(watch.current);
    setStatus((s) => (s === 'granted' ? s : 'locating'));

    watch.current = navigator.geolocation.watchPosition(
      (reading) => {
        const next = { ...toPosition(reading), at: Date.now() };
        const current = best.current;
        const stale = current && next.at - current.at > 30000;
        const better = !current || stale
          || next.accuracy <= current.accuracy * 1.2
          || movedMeters(current, next) > current.accuracy + next.accuracy;
        setStatus('granted');
        if (!better) return;
        best.current = next;
        setPosition(next);
        push(next);
      },
      (error) => {
        if (error.code === error.PERMISSION_DENIED) setStatus('denied');
        else if (!best.current) setStatus('unavailable');
      },
      { enableHighAccuracy: true, maximumAge: 0, timeout: 30000 }
    );
  }, [push]);

  useEffect(() => {
    let active = true;
    geolocationPermission().then((state) => {
      if (!active) return;
      if (state === 'granted') start();
      else setStatus(state);
    });
    // A phone that stays still stops reporting, so keep "last seen here" fresh.
    const refresh = setInterval(() => {
      if (best.current && document.visibilityState === 'visible') push(best.current);
    }, 65000);
    return () => {
      active = false;
      clearInterval(refresh);
      if (watch.current !== null) navigator.geolocation.clearWatch(watch.current);
      watch.current = null;
    };
  }, [start, push]);

  return { status, position, start };
}
