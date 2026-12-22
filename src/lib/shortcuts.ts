/** ⌘ on Mac, Ctrl elsewhere. */
export const isMac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform);

export type AppCommand = 'new-task' | 'planner' | 'calendar' | 'tasks' | 'settings' | 'toggle-sidebar';

/** ⌘ on Mac, Ctrl elsewhere, for labels. */
export const MOD = isMac ? '⌘' : 'Ctrl+';

/** ⌘N new task, ⌘P planner, ⌘K calendar (opens in its last-used view), ⌘T tasks, ⌘, settings. Ctrl instead of ⌘ on Linux/Windows. */
export function commandFor(
  e: Pick<KeyboardEvent, 'key' | 'metaKey' | 'ctrlKey' | 'altKey' | 'shiftKey'> & { code?: string },
  ctx: { paneOpen: boolean },
  mac = isMac,
): AppCommand | null {
  const mod = mac ? e.metaKey && !e.ctrlKey : e.ctrlKey && !e.metaKey;
  if (!mod || e.altKey || e.shiftKey || ctx.paneOpen) return null;
  if (e.key === '\\' || e.code === 'Backslash') return 'toggle-sidebar';
  switch (e.key.toLowerCase()) {
    case 'n':
      return 'new-task';
    case 'p':
      return 'planner';
    case ',':
      return 'settings';
    case 'k':
      return 'calendar';
    case 't':
      return 'tasks';
    default:
      return null;
  }
}

/** A key that switches between the tabs or views of the current screen. */
export type ViewCommand = { step: -1 | 1 } | { jump: number };

/**
 * ⌘← / ⌘→ step to the previous / next tab of the current screen (Tasks tabs, Calendar views);
 * ⌘1–⌘4 jump to a tab. Never while typing (⌘← / ⌘→ move the cursor there) or with a pane open.
 * Ctrl instead of ⌘ on Linux/Windows.
 */
export function viewCommandFor(
  e: Pick<KeyboardEvent, 'key' | 'metaKey' | 'ctrlKey' | 'altKey' | 'shiftKey'> & { code?: string },
  ctx: { paneOpen: boolean; typing: boolean },
  mac = isMac,
): ViewCommand | null {
  const mod = mac ? e.metaKey && !e.ctrlKey : e.ctrlKey && !e.metaKey;
  if (!mod || e.altKey || e.shiftKey || ctx.paneOpen || ctx.typing) return null;
  if (e.key === 'ArrowLeft') return { step: -1 };
  if (e.key === 'ArrowRight') return { step: 1 };
  // The physical 1–4 keys, so it also works on layouts where they type other characters.
  const digit = /^Digit([1-4])$/.exec(e.code ?? '')?.[1] ?? (/^[1-4]$/.test(e.key) ? e.key : null);
  return digit ? { jump: Number(digit) - 1 } : null;
}

/** The item `step` places after `current` in `list`, wrapping around at both ends. */
export function cycle<T>(list: readonly T[], current: T, step: number): T {
  const i = Math.max(0, list.indexOf(current));
  return list[(((i + step) % list.length) + list.length) % list.length];
}
