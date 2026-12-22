import { isMac } from './shortcuts';

/**
 * Keyboard scrolling. Each screen scrolls an inner panel (the header and sidebar stay put), and with
 * nothing focused the web view doesn't know which panel the arrow keys are for, so it scrolls nothing.
 * We pick the panel under the pointer, or the screen's main panel, and scroll it ourselves.
 */

export type ScrollCommand = { by: number } | { to: 'top' | 'bottom' };

export const LINE = 40;

/**
 * ↑ / ↓ a line; ⌥↑ / ⌥↓ (Mac), Page Up / Page Down a page; ⌘↑ / ⌘↓ (Mac), Home / End to the top / bottom.
 * Shift is left alone (it selects text).
 */
export function scrollKeyFor(
  e: Pick<KeyboardEvent, 'key' | 'metaKey' | 'ctrlKey' | 'altKey' | 'shiftKey'>,
  viewport: number,
  mac = isMac,
): ScrollCommand | null {
  if (e.shiftKey) return null;
  const page = Math.max(LINE, Math.round(viewport * 0.85));
  const none = !e.metaKey && !e.ctrlKey && !e.altKey;
  switch (e.key) {
    case 'ArrowUp':
    case 'ArrowDown': {
      const dir = e.key === 'ArrowUp' ? -1 : 1;
      if (none) return { by: dir * LINE };
      if (mac && e.metaKey && !e.ctrlKey && !e.altKey) return { to: dir < 0 ? 'top' : 'bottom' };
      if (mac && e.altKey && !e.metaKey && !e.ctrlKey) return { by: dir * page };
      return null;
    }
    case 'PageUp':
    case 'PageDown':
      return none ? { by: (e.key === 'PageUp' ? -1 : 1) * page } : null;
    case 'Home':
    case 'End':
      // Ctrl+Home / Ctrl+End mean the same on Linux and Windows.
      return none || (e.ctrlKey && !e.metaKey && !e.altKey) ? { to: e.key === 'Home' ? 'top' : 'bottom' } : null;
    default:
      return null;
  }
}

/** Each screen's main scrolling panel, and the task pane's. */
const MAIN = '.modal-body, .planner-scroll, .list-scroll, .settings-scroll, .tg-scroll';

function canScroll(el: Element): el is HTMLElement {
  if (!(el instanceof HTMLElement) || el.scrollHeight <= el.clientHeight + 1) return false;
  const y = getComputedStyle(el).overflowY;
  return y === 'auto' || y === 'scroll';
}

let pointer: { x: number; y: number } | null = null;
export function trackPointer() {
  const onMove = (e: PointerEvent) => (pointer = { x: e.clientX, y: e.clientY });
  window.addEventListener('pointermove', onMove, { passive: true });
  return () => window.removeEventListener('pointermove', onMove);
}

/** The panel to scroll: the one under the pointer if it's inside the open pane (or the current screen), else the main one. */
export function scrollTarget(): HTMLElement | null {
  const root = document.querySelector('.modal') ?? document.querySelector('.view');
  if (!root) return null;
  if (pointer) {
    for (let el = document.elementFromPoint(pointer.x, pointer.y); el && root.contains(el); el = el.parentElement) {
      if (canScroll(el)) return el;
      if (el === root) break;
    }
  }
  return [...root.querySelectorAll(MAIN)].find(canScroll) ?? null;
}

export function applyScroll(el: HTMLElement, cmd: ScrollCommand, animate: boolean) {
  const behavior: ScrollBehavior = animate && !matchMedia('(prefers-reduced-motion: reduce)').matches ? 'smooth' : 'auto';
  if ('by' in cmd) el.scrollBy({ top: cmd.by, behavior });
  else el.scrollTo({ top: cmd.to === 'top' ? 0 : el.scrollHeight, behavior });
}
