import React, { useEffect, useMemo, useRef } from 'react';
import { Circle, MapContainer, Marker, TileLayer, useMap } from 'react-leaflet';
import { divIcon } from 'leaflet';
import 'leaflet/dist/leaflet.css';

const PHILIPPINES_CENTER = [12.8797, 121.774];

// Built with DOM nodes so names and URLs are never parsed as HTML.
function avatarIcon(url, letter, me) {
  const ring = document.createElement('div');
  ring.style.cssText = `width:46px;height:46px;border-radius:50%;padding:3px;box-shadow:0 4px 12px rgba(0,0,0,.35);background:${me ? '#0ea5e9' : 'linear-gradient(45deg,#ffa62b,#ff4d67,#a855f7)'}`;
  const face = document.createElement('div');
  face.style.cssText = 'width:100%;height:100%;border-radius:50%;border:2px solid #fff;overflow:hidden;background:#27272a;color:#fff;display:flex;align-items:center;justify-content:center;font-weight:700';
  face.textContent = (letter || '?').toUpperCase();
  if (url) {
    const image = document.createElement('img');
    image.src = url;
    image.referrerPolicy = 'no-referrer';
    image.style.cssText = 'width:100%;height:100%;object-fit:cover';
    image.onload = () => face.replaceChildren(image);
  }
  ring.appendChild(face);
  return divIcon({ html: ring, className: 'avatar-map-marker', iconSize: [46, 46], iconAnchor: [23, 23] });
}

function Person({ position, url, letter, me, onClick, label }) {
  const icon = useMemo(() => avatarIcon(url, letter, me), [url, letter, me]);
  return <Marker position={position} icon={icon} title={label} zIndexOffset={me ? 1000 : 0} eventHandlers={{ click: onClick }} />;
}

// Centres once on the first fix; after that only when asked, so panning isn't fought.
function Camera({ me, focus }) {
  const map = useMap();
  const centred = useRef(false);

  useEffect(() => {
    if (me && !centred.current) {
      centred.current = true;
      map.setView([me.latitude, me.longitude], me.accuracy > 1000 ? 13 : 16);
    }
  }, [me, map]);

  useEffect(() => {
    if (focus) map.flyTo(focus.center, Math.max(map.getZoom(), 16), { duration: 0.8 });
  }, [focus, map]);

  useEffect(() => {
    const observer = new ResizeObserver(() => map.invalidateSize());
    observer.observe(map.getContainer());
    return () => observer.disconnect();
  }, [map]);

  return null;
}

export default function NearbyMap({ me, myPhoto, myName, people, focus, onSelect }) {
  return (
    <MapContainer center={me ? [me.latitude, me.longitude] : PHILIPPINES_CENTER} zoom={me ? 16 : 5} zoomControl={false} className="h-full w-full" aria-label="Map of people nearby">
      {/* OpenStreetMap needs no API key; dark mode is a filter on the tiles (see index.css). */}
      <TileLayer
        url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
        maxZoom={19}
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
      />
      <Camera me={me} focus={focus} />
      {me && (
        <>
          <Circle center={[me.latitude, me.longitude]} radius={me.accuracy} pathOptions={{ color: '#0ea5e9', weight: 1, fillOpacity: 0.12 }} />
          <Person position={[me.latitude, me.longitude]} url={myPhoto} letter={myName?.[0]} me label="You" />
        </>
      )}
      {people.map((person) => {
        const [lng, lat] = person.location.coordinates;
        return (
          <React.Fragment key={person._id}>
            {person.approximate && <Circle center={[lat, lng]} radius={700} pathOptions={{ color: '#a855f7', weight: 1, dashArray: '6 6', fillOpacity: 0.07 }} />}
            <Person position={[lat, lng]} url={person.profilePicture?.url} letter={person.username[0]} label={person.username} onClick={() => onSelect(person)} />
          </React.Fragment>
        );
      })}
    </MapContainer>
  );
}
