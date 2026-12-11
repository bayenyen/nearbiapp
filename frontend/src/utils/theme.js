import { useEffect, useState } from 'react';

const KEY = 'nearbi:theme';
const EVENT = 'nearbi:theme-change';
const systemDark = () => window.matchMedia('(prefers-color-scheme: dark)').matches;

export const getThemeChoice = () => localStorage.getItem(KEY) || 'system';
export const isDarkTheme = () => document.documentElement.dataset.theme === 'dark';

function apply() {
  const choice = getThemeChoice();
  const dark = choice === 'system' ? systemDark() : choice === 'dark';
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '#000000' : '#ffffff');
  window.dispatchEvent(new Event(EVENT));
}

export function setThemeChoice(choice) {
  if (choice === 'system') localStorage.removeItem(KEY);
  else localStorage.setItem(KEY, choice);
  apply();
}

window.matchMedia('(prefers-color-scheme: dark)').addEventListener?.('change', apply);

export function useTheme() {
  const [, setTick] = useState(0);
  useEffect(() => {
    const onChange = () => setTick((n) => n + 1);
    window.addEventListener(EVENT, onChange);
    return () => window.removeEventListener(EVENT, onChange);
  }, []);
  return { choice: getThemeChoice(), dark: isDarkTheme() };
}
