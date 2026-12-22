import { describe, expect, it } from 'vitest';
import { LINE, scrollKeyFor } from './keyscroll';

const key = (k: string, mods: Partial<KeyboardEvent> = {}) => ({ key: k, metaKey: false, ctrlKey: false, altKey: false, shiftKey: false, ...mods });
const VIEW = 800;
const PAGE = 680;

describe('scrollKeyFor', () => {
  it('scrolls a line with ↑ / ↓', () => {
    expect(scrollKeyFor(key('ArrowDown'), VIEW, true)).toEqual({ by: LINE });
    expect(scrollKeyFor(key('ArrowUp'), VIEW, true)).toEqual({ by: -LINE });
  });

  it('scrolls a page with Page Up / Page Down and ⌥↑ / ⌥↓ on Mac', () => {
    expect(scrollKeyFor(key('PageDown'), VIEW, true)).toEqual({ by: PAGE });
    expect(scrollKeyFor(key('PageUp'), VIEW, false)).toEqual({ by: -PAGE });
    expect(scrollKeyFor(key('ArrowDown', { altKey: true }), VIEW, true)).toEqual({ by: PAGE });
    expect(scrollKeyFor(key('ArrowDown', { altKey: true }), VIEW, false)).toBeNull();
  });

  it('jumps to the top / bottom with ⌘↑ / ⌘↓ on Mac, Home / End, and Ctrl+Home / Ctrl+End', () => {
    expect(scrollKeyFor(key('ArrowUp', { metaKey: true }), VIEW, true)).toEqual({ to: 'top' });
    expect(scrollKeyFor(key('ArrowDown', { metaKey: true }), VIEW, true)).toEqual({ to: 'bottom' });
    expect(scrollKeyFor(key('Home'), VIEW, true)).toEqual({ to: 'top' });
    expect(scrollKeyFor(key('End', { ctrlKey: true }), VIEW, false)).toEqual({ to: 'bottom' });
    expect(scrollKeyFor(key('ArrowDown', { metaKey: true }), VIEW, false)).toBeNull();
  });

  it('leaves Shift (text selection) and other keys alone', () => {
    expect(scrollKeyFor(key('ArrowDown', { shiftKey: true }), VIEW, true)).toBeNull();
    expect(scrollKeyFor(key('ArrowLeft'), VIEW, true)).toBeNull();
    expect(scrollKeyFor(key(' '), VIEW, true)).toBeNull();
  });
});
