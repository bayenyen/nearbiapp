import React from 'react';
import { Link } from 'react-router-dom';

const TOKEN = /(#[\p{L}\p{N}_]+|@[a-zA-Z0-9_](?:[a-zA-Z0-9._]*[a-zA-Z0-9_])?|https?:\/\/[^\s]+)/gu;

// Turns #tags, @mentions and links into clickable text. Content stays plain React text.
export default function RichText({ text = '' }) {
  return text.split(TOKEN).map((part, index) => {
    const key = `${index}-${part}`;
    if (index % 2 === 0) return <React.Fragment key={key}>{part}</React.Fragment>;
    if (part.startsWith('#')) return <Link key={key} to={`/tags/${encodeURIComponent(part.slice(1).toLowerCase())}`} className="text-sky-500">{part}</Link>;
    if (part.startsWith('@')) return <Link key={key} to={`/profile/${part.slice(1).toLowerCase()}`} className="text-sky-500">{part}</Link>;
    return <a key={key} href={part} target="_blank" rel="noreferrer noopener" className="break-all text-sky-500 underline">{part}</a>;
  });
}
