import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router-dom';
import { BadgeCheck, ChevronLeft, Loader2, X } from 'lucide-react';
import { setConfirmListener } from '../utils/confirm';

export function Spinner({ size = 22, className = '' }) {
  return <Loader2 size={size} className={`animate-spin text-slate-mute ${className}`} aria-label="Loading" />;
}

export function PageLoader() {
  return <div className="flex justify-center py-16"><Spinner size={28} /></div>;
}

export function Verified({ show, size = 14 }) {
  return show ? <BadgeCheck size={size} className="inline shrink-0 fill-sky-500 text-white" aria-label="Verified" /> : null;
}

export function EmptyState({ icon: Icon, title, children }) {
  return (
    <div className="mx-auto flex max-w-sm flex-col items-center px-6 py-14 text-center">
      {Icon && (
        <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-full border-2 border-paper">
          <Icon size={28} strokeWidth={1.5} />
        </div>
      )}
      <p className="font-display text-lg font-bold">{title}</p>
      {children && <div className="mt-1 text-sm text-slate-faint">{children}</div>}
    </div>
  );
}

export function PageHeader({ title, back, right }) {
  return (
    <header className="safe-top sticky top-0 z-20 border-b border-ink-line bg-ink/95 backdrop-blur">
      <div className="flex h-14 items-center gap-2 px-3">
        {back && (
          <Link to={back} className="icon-btn -ml-1" aria-label="Back">
            <ChevronLeft size={24} />
          </Link>
        )}
        <h1 className="min-w-0 flex-1 truncate pl-1 font-display text-lg font-bold">{title}</h1>
        {right}
      </div>
    </header>
  );
}

export function Switch({ checked, onChange, label, disabled }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={`relative h-7 w-12 shrink-0 rounded-full transition disabled:opacity-50 ${checked ? 'bg-coral' : 'bg-ink-line'}`}
    >
      <span className={`absolute top-1 h-5 w-5 rounded-full bg-white shadow transition-all ${checked ? 'left-6' : 'left-1'}`} />
    </button>
  );
}

// Bottom sheet on phones, centred dialog on larger screens.
export function Modal({ onClose, title, children, className = 'sm:max-w-md', footer }) {
  useEffect(() => {
    const onKey = (event) => event.key === 'Escape' && onClose?.();
    document.addEventListener('keydown', onKey);
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = previous;
    };
  }, [onClose]);

  return createPortal(
    <div className="fixed inset-0 z-[1100] flex animate-fade items-end justify-center bg-black/60 sm:items-center sm:p-4" onMouseDown={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={typeof title === 'string' ? title : undefined}
        onMouseDown={(event) => event.stopPropagation()}
        className={`flex max-h-[92dvh] w-full animate-sheet flex-col overflow-hidden rounded-t-3xl border border-ink-line bg-ink shadow-2xl sm:rounded-2xl ${className}`}
      >
        <div className="mx-auto mt-2 h-1 w-10 shrink-0 rounded-full bg-ink-line sm:hidden" />
        {title && (
          <div className="flex shrink-0 items-center border-b border-ink-line px-2 py-1.5">
            <span className="w-10" />
            <h2 className="min-w-0 flex-1 truncate text-center text-sm font-bold">{title}</h2>
            <button type="button" onClick={onClose} className="icon-btn" aria-label="Close">
              <X size={20} />
            </button>
          </div>
        )}
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">{children}</div>
        {footer && <div className="safe-bottom shrink-0 border-t border-ink-line">{footer}</div>}
      </div>
    </div>,
    document.body
  );
}

export function ConfirmHost() {
  const [request, setRequest] = useState(null);

  useEffect(() => {
    setConfirmListener(setRequest);
    return () => setConfirmListener(null);
  }, []);

  if (!request) return null;
  const finish = (result) => {
    request.resolve(result);
    setRequest(null);
  };

  return (
    <Modal onClose={() => finish(false)} className="sm:max-w-sm">
      <div className="px-6 pb-4 pt-6 text-center">
        <p className="font-display text-lg font-bold">{request.title}</p>
        {request.message && <p className="mt-2 text-sm text-slate-faint">{request.message}</p>}
      </div>
      <div className="safe-bottom flex flex-col border-t border-ink-line">
        <button type="button" onClick={() => finish(true)} className={`py-3.5 text-sm font-bold hover:bg-ink-soft ${request.danger ? 'text-coral' : 'text-sky-500'}`}>
          {request.confirmLabel || 'Confirm'}
        </button>
        <button type="button" onClick={() => finish(false)} className="border-t border-ink-line py-3.5 text-sm hover:bg-ink-soft">
          Cancel
        </button>
      </div>
    </Modal>
  );
}
