import { describe, expect, test } from 'bun:test';
import { applyHourRange, colorRanges, defaultHourColors, loadHourColors, saveHourColors, timelineStorageKey } from '../src/lib/timeline-colors';

describe('timeline color preferences', () => {
  test('preserves the existing four default hour ranges', () => {
    expect(colorRanges(defaultHourColors())).toEqual([
      { start: 0, end: 6, color: 'break' }, { start: 7, end: 12, color: 'low' },
      { start: 13, end: 18, color: 'medium' }, { start: 19, end: 23, color: 'high' },
    ]);
  });
  test('includes both selected numbers for a custom 0 to 7 range', () => {
    const result = applyHourRange(defaultHourColors(), 0, 7, '#aabbcc');
    expect(result.slice(0, 8)).toEqual(Array(8).fill('#aabbcc'));
    expect(result[8]).toBe('low');
    expect(result[23]).toBe('high');
  });
  test('supports ranges crossing midnight', () => {
    const result = applyHourRange(defaultHourColors(), 22, 2, 'medium');
    expect([result[22], result[23], result[0], result[1], result[2]]).toEqual(Array(5).fill('medium'));
    expect(result[3]).toBe('break');
  });
  test('rejects invalid hour numbers and colors', () => {
    const original = defaultHourColors();
    expect(applyHourRange(original, 0, 24, 'low')).toBe(original);
    expect(applyHourRange(original, 0, 7, 'invalid')).toBe(original);
  });
  test('saves browser preferences separately per account and rejects corrupt data', () => {
    const data = new Map<string, string>();
    const original = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
    Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: { getItem: (key: string) => data.get(key) ?? null, setItem: (key: string, value: string) => data.set(key, value) } });
    try {
      const custom = applyHourRange(defaultHourColors(), 0, 7, '#aabbcc');
      expect(saveHourColors('first', custom)).toBe(true);
      expect(loadHourColors('first')).toEqual(custom);
      expect(loadHourColors('second')).toEqual(defaultHourColors());
      data.set(timelineStorageKey('first'), '["bad"]');
      expect(loadHourColors('first')).toEqual(defaultHourColors());
    } finally {
      if (original) Object.defineProperty(globalThis, 'localStorage', original);
      else Reflect.deleteProperty(globalThis, 'localStorage');
    }
  });
});