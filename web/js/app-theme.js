import { session } from './api.js';

export function applyTheme() {
  const pref = session.user?.theme || localStorage.getItem('fn_theme') || 'auto';
  const dark = pref === 'dark' || (pref === 'auto' && matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  localStorage.setItem('fn_theme', pref);
  document.querySelector('meta[name=theme-color]')?.setAttribute('content', dark ? '#14101c' : '#fff6f8');
  const ac = session.user?.accent;
  if (ac) document.documentElement.style.setProperty('--accent', ac); else document.documentElement.style.removeProperty('--accent');
}
matchMedia('(prefers-color-scheme: dark)').addEventListener?.('change', applyTheme);
