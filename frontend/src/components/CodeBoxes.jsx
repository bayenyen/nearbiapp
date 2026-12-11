import React, { useEffect, useRef } from 'react';

const LENGTH = 4;

// One box per digit. Typing moves on, Backspace goes back, pasting fills every box.
export default function CodeBoxes({ value, onChange, disabled, error }) {
  const boxes = useRef([]);
  // Focus moves before React re-renders, so the newest code is kept here.
  const latest = useRef(value);
  latest.current = value;

  const emit = (code) => {
    latest.current = code;
    onChange(code);
  };
  const focus = (index) => boxes.current[Math.max(0, Math.min(LENGTH - 1, index))]?.focus();

  useEffect(() => {
    if (!disabled) focus(latest.current.length);
  }, [disabled]);

  const fill = (index, typed) => {
    const digits = typed.replace(/\D/g, '');
    if (!digits) return;
    const full = digits.length >= LENGTH;
    const code = latest.current;
    const next = full ? digits : code.slice(0, index) + digits + code.slice(index + digits.length);
    emit(next.slice(0, LENGTH));
    focus(full ? LENGTH - 1 : index + digits.length);
  };

  const keyDown = (index) => (event) => {
    const code = latest.current;
    if (event.key === 'Backspace') {
      event.preventDefault();
      if (code[index]) emit(code.slice(0, index) + code.slice(index + 1));
      else {
        emit(code.slice(0, -1));
        focus(index - 1);
      }
    }
    if (event.key === 'ArrowLeft') focus(index - 1);
    if (event.key === 'ArrowRight') focus(index + 1);
  };

  return (
    <div className="flex justify-center gap-3" role="group" aria-label="4-digit code">
      {Array.from({ length: LENGTH }, (_, index) => (
        <input
          key={index}
          ref={(node) => { boxes.current[index] = node; }}
          inputMode="numeric"
          autoComplete={index === 0 ? 'one-time-code' : 'off'}
          aria-label={`Digit ${index + 1} of ${LENGTH}`}
          value={value[index] || ''}
          disabled={disabled}
          onFocus={(e) => (index > latest.current.length ? focus(latest.current.length) : e.target.select())}
          onChange={(e) => fill(index, e.target.value.replace(value[index] || '', '') || e.target.value)}
          onPaste={(e) => { e.preventDefault(); fill(index, e.clipboardData.getData('text')); }}
          onKeyDown={keyDown(index)}
          className={`field !h-16 !w-14 !px-0 text-center !text-2xl font-bold ${error ? '!border-coral' : ''}`}
        />
      ))}
    </div>
  );
}
