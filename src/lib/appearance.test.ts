import { describe, expect, it } from 'vitest';
import { asAppearance } from './appearance';

describe('asAppearance', () => {
  it('keeps light and dark, and treats anything else (old settings, typos) as following the system', () => {
    expect(asAppearance('light')).toBe('light');
    expect(asAppearance('dark')).toBe('dark');
    expect(asAppearance(undefined)).toBe('system');
    expect(asAppearance('sepia')).toBe('system');
  });
});
