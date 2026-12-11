import React, { useId, useState } from 'react';
import { Eye, EyeOff } from 'lucide-react';

export default function FormInput({ label, error, hint, type = 'text', className = '', ...props }) {
  const id = useId();
  const [reveal, setReveal] = useState(false);
  const isPassword = type === 'password';

  return (
    <div>
      {label && <label htmlFor={id} className="mb-1.5 block text-xs font-semibold text-slate-faint">{label}</label>}
      <div className="relative">
        <input
          id={id}
          {...props}
          type={isPassword && reveal ? 'text' : type}
          className={`field ${isPassword ? 'pr-12' : ''} ${error ? '!border-coral' : ''} ${className}`}
        />
        {isPassword && (
          <button
            type="button"
            onClick={() => setReveal((v) => !v)}
            className="absolute inset-y-0 right-0 flex w-12 items-center justify-center text-slate-faint hover:text-paper"
            aria-label={reveal ? 'Hide password' : 'Show password'}
          >
            {reveal ? <EyeOff size={18} /> : <Eye size={18} />}
          </button>
        )}
      </div>
      {error ? <p className="mt-1 text-xs text-coral">{error}</p> : hint && <p className="mt-1 text-xs text-slate-mute">{hint}</p>}
    </div>
  );
}
