import type { ColorKey } from '../types';

export const TASK_COLORS: Record<ColorKey, string> = {
  blue: '#4f7cff',
  green: '#22a36b',
  orange: '#f59324',
  red: '#f0525a',
  purple: '#8b5cf6',
  pink: '#e8489a',
  teal: '#12a8a0',
  gray: '#7d8796',
};

export const COLOR_KEYS = Object.keys(TASK_COLORS) as ColorKey[];

export const CALENDAR_COLORS = ['#039be5', '#0b8043', '#f4511e', '#8e24aa', '#e67c73', '#f6bf26', '#3f51b5', '#616161'];

export function taskColor(c: ColorKey | string | undefined): string {
  return TASK_COLORS[(c as ColorKey) ?? 'blue'] ?? TASK_COLORS.blue;
}

export function withAlpha(hex: string, alpha: number): string {
  const h = hex.replace('#', '');
  const full = h.length === 3 ? h.split('').map((c) => c + c).join('') : h;
  const n = parseInt(full, 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${alpha})`;
}
