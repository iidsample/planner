import type { KeyboardEvent, PointerEvent } from 'react';
import { RAIL, dragOutcome, type ColumnLimits } from '../lib/resize';

interface Props {
  /** Which edge of its column the handle sits on: the sidebar's right edge, the panel's left edge. */
  edge: 'right' | 'left';
  label: string;
  width: number;
  limits: ColumnLimits;
  /** CSS variable holding the column's width; set directly while dragging so nothing re-renders. */
  cssVar: string;
  /** The widest the column may get right now, leaving the main screen its minimum. */
  room: () => number;
  onResize(width: number): void;
  onCollapse(): void;
  /** The sidebar can be collapsed to a slim strip; dragging that outwards brings it back. */
  collapsed?: boolean;
  onExpand?(): void;
  className?: string;
}

const NUDGE = 16;

/** A thin divider between columns: drag to resize, double-click to reset, ← / → when focused. */
export function ResizeHandle({ edge, label, width, limits, cssVar, room, onResize, onCollapse, collapsed, onExpand, className = '' }: Props) {
  const dir = edge === 'right' ? 1 : -1;
  const root = document.documentElement;

  const onPointerDown = (e: PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    e.preventDefault();
    const handle = e.currentTarget;
    handle.setPointerCapture(e.pointerId);
    const startX = e.clientX;
    const start = collapsed ? RAIL : width;
    const maxW = room();
    let expanded = !collapsed;
    let out = { width, collapse: false };
    let ended = false;
    document.body.classList.add('is-resizing');

    const move = (ev: globalThis.PointerEvent) => {
      const raw = start + dir * (ev.clientX - startX);
      if (!expanded) {
        if (raw < limits.collapseBelow) return; // still pulling within the slim strip
        expanded = true;
        onExpand?.();
      }
      out = dragOutcome(raw, limits, maxW);
      root.style.setProperty(cssVar, `${out.width}px`);
      handle.classList.toggle('will-collapse', out.collapse);
    };
    // Also ends if the drag is lost midway (e.g. ⌘-Tab away), so the width on screen is always the saved one.
    const end = () => {
      if (ended) return;
      ended = true;
      handle.removeEventListener('pointermove', move);
      handle.removeEventListener('pointerup', end);
      handle.removeEventListener('pointercancel', end);
      handle.removeEventListener('lostpointercapture', end);
      handle.classList.remove('will-collapse');
      document.body.classList.remove('is-resizing');
      if (!expanded) return;
      if (out.collapse) {
        root.style.setProperty(cssVar, `${width}px`); // keep the old width for when it comes back
        onCollapse();
      } else onResize(out.width);
    };
    handle.addEventListener('pointermove', move);
    handle.addEventListener('pointerup', end);
    handle.addEventListener('pointercancel', end);
    handle.addEventListener('lostpointercapture', end);
  };

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    // Keep these keys away from the app's own (← / → change the day).
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      e.preventDefault();
      e.stopPropagation();
      if (collapsed) return onExpand?.();
      const step = (e.key === 'ArrowRight' ? 1 : -1) * dir * NUDGE;
      onResize(dragOutcome(width + step, limits, room()).width);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      e.stopPropagation();
      if (collapsed) onExpand?.();
      onResize(limits.def);
    }
  };

  return (
    <div
      className={`resize-handle resize-${edge} ${className}`}
      role="separator"
      aria-orientation="vertical"
      aria-label={label}
      aria-valuenow={collapsed ? 0 : width}
      aria-valuemin={limits.min}
      aria-valuemax={limits.max}
      tabIndex={0}
      title={`${label}: drag to resize, double-click to reset`}
      onPointerDown={onPointerDown}
      onDoubleClick={() => {
        if (collapsed) onExpand?.();
        onResize(limits.def);
      }}
      onKeyDown={onKeyDown}
    />
  );
}
