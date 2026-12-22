import { Capacitor, SystemBars, SystemBarsStyle } from '@capacitor/core';
import type { Appearance } from '../types';

export const APPEARANCES: { id: Appearance; label: string }[] = [
  { id: 'system', label: 'Match system' },
  { id: 'light', label: 'Light' },
  { id: 'dark', label: 'Dark' },
];

export function asAppearance(v: unknown): Appearance {
  return v === 'light' || v === 'dark' ? v : 'system';
}

const BG: Record<'light' | 'dark', string> = { light: '#f6f6f8', dark: '#111214' };

/**
 * Applies the look everywhere: the page (data-theme overrides the system's light/dark in styles.css),
 * the browser's theme colour, the Mac window (dialogs, scrollbars) and Android's status bar icons.
 * index.html does the page part before first paint, so there's no flash at launch.
 */
export function applyAppearance(a: Appearance) {
  const root = document.documentElement;
  if (a === 'system') delete root.dataset.theme;
  else root.dataset.theme = a;

  for (const meta of document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]')) {
    meta.dataset.original ??= meta.content;
    meta.content = a === 'system' ? meta.dataset.original : BG[a];
  }

  window.plannerNative?.setAppearance?.(a);

  if (Capacitor.isNativePlatform()) {
    // DARK = light icons for a dark background; LIGHT = dark icons for a light one.
    const style = a === 'dark' ? SystemBarsStyle.Dark : a === 'light' ? SystemBarsStyle.Light : SystemBarsStyle.Default;
    SystemBars.setStyle({ style }).catch(() => {});
  }
}
