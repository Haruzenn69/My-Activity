import type { ActivityDb } from './db';
import { addLocalDays, formatDay, startOfLocalDay } from './time';

export type LanguageSetting = 'auto' | 'id' | 'en';
export type UiLanguage = 'id' | 'en';

export interface AppSettings {
  paused: boolean;
  idleThresholdS: number;
  retentionDays: number;
  language: LanguageSetting;
}

export const IDLE_MIN_S = 30;
export const IDLE_MAX_S = 3600;
export const RETENTION_MIN_DAYS = 1;
export const RETENTION_MAX_DAYS = 365;
export const DAILY_LIMIT_MIN_MS = 60_000;
export const DAILY_LIMIT_MAX_MS = 86_400_000;

export const DEFAULT_SETTINGS: AppSettings = {
  paused: false,
  idleThresholdS: 300,
  retentionDays: 90,
  language: 'auto',
};

const LANGUAGES: readonly LanguageSetting[] = ['auto', 'id', 'en'];

export function readSettings(db: ActivityDb): AppSettings {
  const paused = db.getSetting('paused') === '1';

  const idleRaw = Number(db.getSetting('idle_threshold_s'));
  const idleThresholdS =
    Number.isInteger(idleRaw) && idleRaw >= IDLE_MIN_S && idleRaw <= IDLE_MAX_S
      ? idleRaw
      : DEFAULT_SETTINGS.idleThresholdS;

  const retentionRaw = Number(db.getSetting('retention_days'));
  const retentionDays =
    Number.isInteger(retentionRaw) && retentionRaw >= RETENTION_MIN_DAYS && retentionRaw <= RETENTION_MAX_DAYS
      ? retentionRaw
      : DEFAULT_SETTINGS.retentionDays;

  const languageRaw = db.getSetting('language') as LanguageSetting | undefined;
  const language = languageRaw && LANGUAGES.includes(languageRaw) ? languageRaw : DEFAULT_SETTINGS.language;

  return { paused, idleThresholdS, retentionDays, language };
}

export function isLanguageSetting(value: unknown): value is LanguageSetting {
  return value === 'auto' || value === 'id' || value === 'en';
}

export function resolveLanguage(language: LanguageSetting, locale: string): UiLanguage {
  if (language === 'id' || language === 'en') return language;
  return locale.toLowerCase().startsWith('id') ? 'id' : 'en';
}

export function formatDurationShort(ms: number, lang: UiLanguage): string {
  const totalMinutes = Math.floor(ms / 60_000);
  const unitHour = lang === 'id' ? 'j' : 'h';
  const unitMinute = lang === 'id' ? 'mnt' : 'min';
  if (totalMinutes < 1) return `<1 ${unitMinute}`;
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  if (hours === 0) return `${minutes} ${unitMinute}`;
  if (minutes === 0) return `${hours} ${unitHour}`;
  return `${hours} ${unitHour} ${minutes} ${unitMinute}`;
}

export function pruneByRetention(db: ActivityDb, retentionDays: number, now: number): void {
  const todayStart = startOfLocalDay(now);
  const cutoffDayStart = addLocalDays(todayStart, -(retentionDays - 1));
  db.pruneSessions(cutoffDayStart);
  db.pruneNotices(formatDay(cutoffDayStart));
}
