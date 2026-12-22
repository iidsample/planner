import { describe, expect, it } from 'vitest';
import { layoutColumns } from './layout';

describe('layoutColumns', () => {
  it('puts overlapping items side by side and separate clusters full width', () => {
    const placed = layoutColumns([
      { id: 'a', start: 540, end: 600 },
      { id: 'b', start: 570, end: 630 },
      { id: 'c', start: 600, end: 660 },
      { id: 'd', start: 720, end: 780 },
    ]);
    const byId = Object.fromEntries(placed.map((p) => [p.item.id, p]));
    expect(byId.a).toMatchObject({ col: 0, cols: 2 });
    expect(byId.b).toMatchObject({ col: 1, cols: 2 });
    expect(byId.c).toMatchObject({ col: 0, cols: 2 });
    expect(byId.d).toMatchObject({ col: 0, cols: 1 });
  });
});
