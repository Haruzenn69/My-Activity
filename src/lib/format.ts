export type UiLang = 'id' | 'en';

export function parseDayDate(date: string): Date {
  const [year, month, day] = date.split('-').map(Number);
  return new Date(year, month - 1, day);
}

export function addDaysToKey(date: string, delta: number): string {
  const value = parseDayDate(date);
  value.setDate(value.getDate() + delta);
  const year = value.getFullYear();
  const month = String(value.getMonth() + 1).padStart(2, '0');
  const day = String(value.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function formatDateLong(date: string, lang: UiLang): string {
  return new Intl.DateTimeFormat(lang === 'id' ? 'id-ID' : 'en-US', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(parseDayDate(date));
}

export function formatDateShort(date: string, lang: UiLang): string {
  return new Intl.DateTimeFormat(lang === 'id' ? 'id-ID' : 'en-US', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  }).format(parseDayDate(date));
}

export function formatDayMonth(date: string, lang: UiLang): string {
  return new Intl.DateTimeFormat(lang === 'id' ? 'id-ID' : 'en-US', {
    day: 'numeric',
    month: 'short',
  }).format(parseDayDate(date));
}

export function formatWeekday(date: string, lang: UiLang): string {
  return new Intl.DateTimeFormat(lang === 'id' ? 'id-ID' : 'en-US', {
    weekday: 'long',
  }).format(parseDayDate(date));
}

export function formatWeekdayShort(date: string, lang: UiLang): string {
  return new Intl.DateTimeFormat(lang === 'id' ? 'id-ID' : 'en-US', {
    weekday: 'short',
  }).format(parseDayDate(date));
}

export interface DurationPart {
  value: string;
  unit: string;
}

export function durationParts(ms: number, lang: UiLang): DurationPart[] {
  const minuteUnit = lang === 'id' ? 'mnt' : 'min';
  const hourUnit = lang === 'id' ? 'j' : 'h';
  const totalMinutes = Math.floor(Math.max(0, ms) / 60000);
  if (ms > 0 && totalMinutes === 0) return [{ value: '<1', unit: minuteUnit }];
  if (totalMinutes === 0) return [{ value: '0', unit: minuteUnit }];
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  const parts: DurationPart[] = [];
  if (hours > 0) parts.push({ value: String(hours), unit: hourUnit });
  if (minutes > 0) parts.push({ value: String(minutes), unit: minuteUnit });
  return parts;
}

export function formatDuration(ms: number, lang: UiLang): string {
  return durationParts(ms, lang)
    .map((part) => `${part.value} ${part.unit}`)
    .join(' ');
}

export function formatClock(timestamp: number): string {
  const value = new Date(timestamp);
  const hours = String(value.getHours()).padStart(2, '0');
  const minutes = String(value.getMinutes()).padStart(2, '0');
  return `${hours}:${minutes}`;
}

export function splitHoursMinutes(ms: number): { hours: number; minutes: number } {
  const totalMinutes = Math.max(1, Math.round(ms / 60000));
  return { hours: Math.floor(totalMinutes / 60), minutes: totalMinutes % 60 };
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export const APP_COLOR_COUNT = 6;
export const APP_SHAPE_COUNT = 6;

function appHash(appKey: string): number {
  let hash = 0x811c9dc5;
  for (let index = 0; index < appKey.length; index += 1) {
    hash ^= appKey.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

export function appColorIndex(appKey: string): number {
  return appHash(appKey) % APP_COLOR_COUNT;
}

export function appShapeIndex(appKey: string): number {
  return appHash(appKey) % APP_SHAPE_COUNT;
}

export function appColor(appKey: string): string {
  return `var(--app-c${appColorIndex(appKey) + 1})`;
}

export function appInitial(appName: string): string {
  const trimmed = appName.trim();
  if (!trimmed) return '?';
  const first = Array.from(trimmed)[0];
  return first.toUpperCase();
}
