import { describe, expect, it } from 'vitest';
import { PANEL, SIDEBAR, clampWidth, dragOutcome, savedWidth } from './resize';

describe('column widths', () => {
  it('keeps widths within each column’s limits', () => {
    expect(clampWidth(100, SIDEBAR)).toBe(200);
    expect(clampWidth(999, SIDEBAR)).toBe(320);
    expect(clampWidth(260.4, SIDEBAR)).toBe(260);
    expect(clampWidth(500, PANEL)).toBe(480);
  });

  it('leaves the calendar its minimum: a column can’t grow into that room, but never drops below its own minimum', () => {
    expect(clampWidth(450, PANEL, 300)).toBe(300);
    expect(clampWidth(450, PANEL, 100)).toBe(PANEL.min);
  });

  it('collapses when let go well below the minimum, not just below it', () => {
    expect(dragOutcome(210, PANEL)).toEqual({ width: 220, collapse: false });
    expect(dragOutcome(120, PANEL)).toEqual({ width: 220, collapse: true });
    expect(dragOutcome(150, SIDEBAR).collapse).toBe(false);
    expect(dragOutcome(139, SIDEBAR).collapse).toBe(true);
  });

  it('cleans up saved widths', () => {
    expect(savedWidth(undefined, PANEL)).toBe(300);
    expect(savedWidth('wide', PANEL)).toBe(300);
    expect(savedWidth(9999, PANEL)).toBe(480);
    expect(savedWidth(360, PANEL)).toBe(360);
  });
});
