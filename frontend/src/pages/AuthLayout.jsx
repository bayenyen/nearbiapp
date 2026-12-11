import React from 'react';
import { Download, Heart, MapPin, MessageCircle, Moon, Sun } from 'lucide-react';
import { useDispatch } from 'react-redux';
import Logo from '../components/Logo';
import { useInstall } from '../utils/pwa';
import { setThemeChoice, useTheme } from '../utils/theme';
import { pushToast } from '../features/ui/uiSlice';

const PINS = [
  { top: '24%', left: '18%', letter: 'M', delay: '0s' },
  { top: '40%', left: '66%', letter: 'J', delay: '1.2s' },
  { top: '66%', left: '30%', letter: 'A', delay: '2.1s' },
];

function PhonePreview() {
  return (
    <div className="relative mx-auto w-[264px]">
      <div className="rounded-[44px] border-[10px] border-neutral-900 bg-neutral-900 shadow-2xl">
        <div className="relative h-[500px] overflow-hidden rounded-[34px] bg-[#eef1f4]">
          {/* streets */}
          <div className="absolute inset-0 opacity-90 [background-image:linear-gradient(#fff_10px,transparent_10px),linear-gradient(90deg,#fff_10px,transparent_10px)] [background-size:74px_92px]" />
          <div className="absolute -left-10 top-1/3 h-4 w-[150%] -rotate-[24deg] bg-amber-200" />
          <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2">
            <span className="absolute inset-0 animate-radar rounded-full bg-sky-500/40" />
            <span className="relative block h-5 w-5 rounded-full border-4 border-white bg-sky-500 shadow" />
          </div>
          {PINS.map((pin) => (
            <div key={pin.letter} className="absolute animate-float" style={{ top: pin.top, left: pin.left, animationDelay: pin.delay }}>
              <div className="rounded-full bg-brand p-[3px] shadow-lg">
                <div className="flex h-11 w-11 items-center justify-center rounded-full border-2 border-white bg-neutral-800 text-sm font-bold text-white">{pin.letter}</div>
              </div>
            </div>
          ))}
          <div className="absolute inset-x-3 bottom-3 rounded-2xl bg-white p-3 text-neutral-900 shadow-xl">
            <p className="text-[11px] font-semibold text-neutral-500">Nearby now</p>
            <p className="text-sm font-bold">3 people within 500 m</p>
          </div>
        </div>
      </div>
      <div className="absolute -left-20 top-24 flex animate-float items-center gap-2 rounded-2xl bg-white px-3 py-2 text-xs font-bold text-neutral-900 shadow-xl" style={{ animationDelay: '0.6s' }}>
        <Heart size={16} className="fill-rose-500 text-rose-500" /> New like
      </div>
      <div className="absolute -right-20 bottom-36 flex animate-float items-center gap-2 rounded-2xl bg-white px-3 py-2 text-xs font-bold text-neutral-900 shadow-xl" style={{ animationDelay: '1.8s' }}>
        <MessageCircle size={16} className="text-fuchsia-500" /> Say hi
      </div>
    </div>
  );
}

function InstallButton() {
  const dispatch = useDispatch();
  const { installed, canPrompt, ios, install } = useInstall();
  if (installed) return null;

  const onClick = () => {
    if (canPrompt) return install();
    const hint = ios
      ? 'In Safari, tap Share, then “Add to Home Screen”.'
      : 'Open your browser menu and choose “Install app” or “Add to Home screen”.';
    return dispatch(pushToast(hint));
  };

  return (
    <button type="button" onClick={onClick} className="btn-secondary !rounded-full">
      <Download size={16} /> Install app
    </button>
  );
}

export default function AuthLayout({ title, subtitle, children, footer }) {
  const { dark } = useTheme();

  return (
    <div className="grid min-h-[100dvh] lg:grid-cols-[1.1fr_1fr]">
      <section className="relative hidden overflow-hidden bg-brand text-white lg:flex lg:flex-col lg:items-center lg:justify-center lg:gap-10 lg:p-12">
        <div className="absolute -left-24 -top-24 h-80 w-80 rounded-full bg-white/10 blur-2xl" />
        <div className="absolute -bottom-32 -right-16 h-96 w-96 rounded-full bg-black/10 blur-2xl" />
        <div className="relative max-w-lg text-center">
          <h2 className="font-display text-3xl font-extrabold leading-tight xl:text-4xl">See who’s around.<br />Share the moment.</h2>
          <p className="mt-3 flex items-center justify-center gap-2 text-sm font-medium text-white/90">
            <MapPin size={16} /> Posts, stories, reels, chat and a live nearby map
          </p>
        </div>
        <div className="relative [@media(max-height:760px)]:hidden"><PhonePreview /></div>
      </section>

      <main className="relative flex flex-col">
        <button type="button" onClick={() => setThemeChoice(dark ? 'light' : 'dark')} className="icon-btn absolute right-3 top-[calc(env(safe-area-inset-top)+0.75rem)] z-10 bg-ink-soft" aria-label="Toggle dark mode">
          {dark ? <Sun size={19} /> : <Moon size={19} />}
        </button>
        <div className="h-2 bg-brand lg:hidden" />

        <div className="flex flex-1 flex-col items-center justify-center px-5 py-8 sm:px-8">
          <div className="w-full max-w-sm animate-sheet">
            <Logo size={230} className="mx-auto mb-3" />
            <h1 className="text-center font-display text-2xl font-extrabold">{title}</h1>
            {subtitle && <p className="mt-1 text-center text-sm text-slate-faint">{subtitle}</p>}
            <div className="mt-6">{children}</div>
          </div>
          {footer && <p className="mt-4 w-full max-w-sm text-center text-sm text-slate-faint [&_a:hover]:underline [&_a]:inline-block [&_a]:px-1 [&_a]:py-2">{footer}</p>}
          <div className="mt-6"><InstallButton /></div>
        </div>

        <p className="safe-bottom px-4 pb-4 text-center text-xs text-slate-mute">© {new Date().getFullYear()} nearbi · Developed by Bryne Borinaga</p>
      </main>
    </div>
  );
}

export function Divider() {
  return (
    <div className="my-5 flex items-center gap-3 text-xs font-bold uppercase text-slate-mute">
      <span className="h-px flex-1 bg-ink-line" />or<span className="h-px flex-1 bg-ink-line" />
    </div>
  );
}

export function FormError({ children }) {
  return children ? <p role="alert" className="rounded-xl bg-coral/10 px-3 py-2.5 text-center text-sm text-coral">{children}</p> : null;
}
