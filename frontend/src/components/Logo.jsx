import React from 'react';

export default function Logo({ className = '', size = 160 }) {
  return (
    <img
      src="/finallogo.png"
      alt="nearbi"
      width={size}
      className={`block aspect-[2.3/1] max-w-full object-contain ${className}`}
      style={{ width: size }}
    />
  );
}
