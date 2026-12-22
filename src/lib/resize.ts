/** Resizable columns: the sidebar (every screen) and the Calendar's To schedule panel. Desktop only. */

export interface ColumnLimits {
  min: number;
  max: number;
  /** Width a double-click on the handle goes back to. */
  def: number;
  /** Let go of a drag narrower than this and the column collapses. */
  collapseBelow: number;
}

export const SIDEBAR: ColumnLimits = { min: 200, max: 320, def: 252, collapseBelow: 140 };
export const PANEL: ColumnLimits = { min: 220, max: 480, def: 300, collapseBelow: 150 };
/** Width of the collapsed sidebar (fits the Mac window buttons above it). */
export const RAIL = 76;
/** The calendar (or other main screen) never gets narrower than this because of a drag. */
export const MAIN_MIN = 480;

/** Within the column's limits, and no wider than `room` (what's left after the main screen's minimum). */
export function clampWidth(w: number, l: ColumnLimits, room = Infinity): number {
  const max = Math.max(l.min, Math.min(l.max, room));
  return Math.round(Math.min(max, Math.max(l.min, w)));
}

/** Where a drag would leave the column: its clamped width, and whether letting go now collapses it. */
export function dragOutcome(raw: number, l: ColumnLimits, room = Infinity): { width: number; collapse: boolean } {
  return { width: clampWidth(raw, l, room), collapse: raw < l.collapseBelow };
}

/** A saved width, made safe (old or hand-edited values). */
export function savedWidth(v: unknown, l: ColumnLimits): number {
  return typeof v === 'number' && Number.isFinite(v) ? clampWidth(v, l) : l.def;
}
