import { describe, expect, it } from 'vitest';
import { commandFor, cycle, viewCommandFor } from './shortcuts';

const key = (k: string, mods: Partial<KeyboardEvent> = {}) => ({ key: k, metaKey: false, ctrlKey: false, altKey: false, shiftKey: false, ...mods });
const idle = { paneOpen: false };

describe('commandFor', () => {
  it('maps ⌘N / ⌘P / ⌘K / ⌘T / ⌘, on Mac and leaves ⌘C alone (Copy)', () => {
    expect(commandFor(key('n', { metaKey: true }), idle, true)).toBe('new-task');
    expect(commandFor(key('k', { metaKey: true }), idle, true)).toBe('calendar');
    expect(commandFor(key('t', { metaKey: true }), idle, true)).toBe('tasks');
    expect(commandFor(key('p', { metaKey: true }), idle, true)).toBe('planner');
    expect(commandFor(key(',', { metaKey: true }), idle, true)).toBe('settings');
    expect(commandFor(key('c', { metaKey: true }), idle, true)).toBeNull();
  });

  it('toggles the sidebar with ⌘\\ (Ctrl+\\ elsewhere)', () => {
    expect(commandFor(key('\\', { metaKey: true }), idle, true)).toBe('toggle-sidebar');
    expect(commandFor({ ...key('#', { metaKey: true }), code: 'Backslash' }, idle, true)).toBe('toggle-sidebar');
    expect(commandFor(key('\\', { ctrlKey: true }), idle, false)).toBe('toggle-sidebar');
    expect(commandFor(key('\\'), idle, true)).toBeNull();
  });

  it('does nothing while a pane is open, or with other modifiers', () => {
    expect(commandFor(key('t', { metaKey: true }), { paneOpen: true }, true)).toBeNull();
    expect(commandFor(key('t', { metaKey: true, shiftKey: true }), idle, true)).toBeNull();
    expect(commandFor(key('t', { ctrlKey: true }), idle, true)).toBeNull(); // Ctrl isn't the Mac modifier
    expect(commandFor(key('t'), idle, true)).toBeNull();
  });

  it('uses Ctrl on Linux and Windows', () => {
    expect(commandFor(key('k', { ctrlKey: true }), idle, false)).toBe('calendar');
    expect(commandFor(key('k', { metaKey: true }), idle, false)).toBeNull();
  });
});

describe('viewCommandFor', () => {
  const free = { paneOpen: false, typing: false };
  it('steps with ⌘← / ⌘→ and jumps with ⌘1–⌘4', () => {
    expect(viewCommandFor(key('ArrowRight', { metaKey: true }), free, true)).toEqual({ step: 1 });
    expect(viewCommandFor(key('ArrowLeft', { metaKey: true }), free, true)).toEqual({ step: -1 });
    expect(viewCommandFor(key('3', { metaKey: true }), free, true)).toEqual({ jump: 2 });
    expect(viewCommandFor({ ...key('&', { metaKey: true }), code: 'Digit1' }, free, true)).toEqual({ jump: 0 }); // AZERTY
    expect(viewCommandFor(key('5', { metaKey: true }), free, true)).toBeNull();
  });

  it('leaves the keys alone while typing, with a pane open, without ⌘, or with other modifiers', () => {
    expect(viewCommandFor(key('ArrowRight', { metaKey: true }), { paneOpen: false, typing: true }, true)).toBeNull();
    expect(viewCommandFor(key('ArrowRight', { metaKey: true }), { paneOpen: true, typing: false }, true)).toBeNull();
    expect(viewCommandFor(key('ArrowRight'), free, true)).toBeNull(); // plain arrows still move between days
    expect(viewCommandFor(key('ArrowRight', { metaKey: true, shiftKey: true }), free, true)).toBeNull(); // ⌘⇧→ selects text
    expect(viewCommandFor(key('ArrowRight', { metaKey: true, altKey: true }), free, true)).toBeNull();
  });

  it('uses Ctrl on Linux and Windows', () => {
    expect(viewCommandFor(key('ArrowLeft', { ctrlKey: true }), free, false)).toEqual({ step: -1 });
    expect(viewCommandFor(key('ArrowLeft', { metaKey: true }), free, false)).toBeNull();
  });
});

describe('cycle', () => {
  const tabs = ['all', 'unscheduled', 'scheduled', 'schedule'] as const;
  it('wraps around at both ends', () => {
    expect(cycle(tabs, 'all', 1)).toBe('unscheduled');
    expect(cycle(tabs, 'schedule', 1)).toBe('all');
    expect(cycle(tabs, 'all', -1)).toBe('schedule');
  });
  it('starts from the first item if the current one is not in the list', () => {
    expect(cycle(['day', '3day', 'month'], 'week', 1)).toBe('3day');
  });
});
