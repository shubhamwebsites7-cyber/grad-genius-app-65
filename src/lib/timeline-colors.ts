export const TIMELINE_CATEGORIES = ['break', 'low', 'medium', 'high'] as const;
export type TimelineCategory = typeof TIMELINE_CATEGORIES[number];
export type HourColors = string[];

export function defaultHourColors(): HourColors {
  return Array.from({ length: 24 }, (_, hour) => hour <= 6 ? 'break' : hour <= 12 ? 'low' : hour <= 18 ? 'medium' : 'high');
}

export function validHourColor(value: unknown): value is string {
  return typeof value === 'string' && (TIMELINE_CATEGORIES.some(category => category === value) || /^#[0-9a-f]{6}$/i.test(value));
}

export function timelineColor(value: string): string {
  return TIMELINE_CATEGORIES.some(category => category === value) ? `var(--timeline-${value})` : value;
}

export function colorRanges(colors: HourColors) {
  const ranges: { start: number; end: number; color: string }[] = [];
  colors.forEach((color, hour) => {
    const previous = ranges[ranges.length - 1];
    if (previous?.color === color) previous.end = hour;
    else ranges.push({ start: hour, end: hour, color });
  });
  return ranges;
}

// Both selected hour numbers are included; a reversed range crosses midnight.
export function applyHourRange(colors: HourColors, start: number, end: number, color: string): HourColors {
  if (![start, end].every(hour => Number.isInteger(hour) && hour >= 0 && hour <= 23) || !validHourColor(color)) return colors;
  return colors.map((current, hour) => (start <= end ? hour >= start && hour <= end : hour >= start || hour <= end) ? color : current);
}

export function timelineStorageKey(userId: string): string {
  return `goalgrip.timelineHourColors.${userId}`;
}

export function loadHourColors(userId?: string): HourColors {
  if (!userId) return defaultHourColors();
  try {
    const stored: unknown = JSON.parse(localStorage.getItem(timelineStorageKey(userId)) ?? 'null');
    if (Array.isArray(stored) && stored.length === 24 && stored.every(validHourColor)) return stored;
  } catch { /* Unavailable storage or an invalid preference uses defaults. */ }
  return defaultHourColors();
}

export function saveHourColors(userId: string, colors: HourColors): boolean {
  try {
    localStorage.setItem(timelineStorageKey(userId), JSON.stringify(colors));
    return true;
  } catch { return false; }
}