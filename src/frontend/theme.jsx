import React from 'react';
import { Moon, Sun } from 'lucide-react';

const storageKey = 'respawn-theme';

export function initialTheme() {
  try { return localStorage.getItem(storageKey) === 'light' ? 'light' : 'dark'; }
  catch { return 'dark'; }
}

export function applyTheme(theme) {
  document.documentElement.dataset.theme = theme;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme === 'light' ? '#f5f4f8' : '#101116');
  try { localStorage.setItem(storageKey, theme); } catch { /* Theme still works for this session. */ }
}

export function ThemeToggle({ theme, onChange }) {
  const dark = theme === 'dark';
  return <button className="theme-toggle" type="button" aria-label={dark ? 'Switch to light theme' : 'Switch to dark theme'} title={dark ? 'Switch to light theme' : 'Switch to dark theme'} onClick={() => onChange(dark ? 'light' : 'dark')}>
    {dark ? <Sun size={19}/> : <Moon size={19}/>}<span>{dark ? 'Light mode' : 'Dark mode'}</span>
  </button>;
}
