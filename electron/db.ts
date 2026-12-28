import { DatabaseSync } from 'node:sqlite';
import { addLocalDays } from './time';

export interface SessionRow {
  id: number;
  app_key: string;
  app_name: string;
  app_path: string;
  title: string;
  started_at: number;
  ended_at: number;
}

export interface LimitRow {
  app_key: string;
  app_name: string;
  daily_limit_ms: number;
  enabled: number;
  updated_at: number;
}

export interface LimitInput {
  appKey: string;
  appName: string;
  dailyLimitMs: number;
  enabled: boolean;
  updatedAt: number;
}

export interface DaySegment {
  id: number;
  appKey: string;
  appName: string;
  appPath: string;
  title: string;
  start: number;
  end: number;
}

export interface TrackedAppRow {
  appKey: string;
  appName: string;
  appPath: string;
  lastSeenAt: number;
  totalMs: number;
}

const SCHEMA = `
CREATE TABLE IF NOT EXISTS sessions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  app_key TEXT NOT NULL,
  app_name TEXT NOT NULL,
  app_path TEXT NOT NULL DEFAULT '',
  title TEXT NOT NULL DEFAULT '',
  started_at INTEGER NOT NULL,
  ended_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_sessions_started ON sessions(started_at);
CREATE INDEX IF NOT EXISTS idx_sessions_ended ON sessions(ended_at);
CREATE INDEX IF NOT EXISTS idx_sessions_app ON sessions(app_key, started_at);
CREATE TABLE IF NOT EXISTS limits (
  app_key TEXT PRIMARY KEY,
  app_name TEXT NOT NULL,
  daily_limit_ms INTEGER NOT NULL,
  enabled INTEGER NOT NULL DEFAULT 1,
  updated_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS limit_notices (
  app_key TEXT NOT NULL,
  day TEXT NOT NULL,
  kind TEXT NOT NULL,
  notified_at INTEGER NOT NULL,
  PRIMARY KEY (app_key, day, kind)
);
`;

export class ActivityDb {
  private readonly db: DatabaseSync;

  constructor(filePath: string) {
    this.db = new DatabaseSync(filePath);
    this.db.exec('PRAGMA journal_mode = WAL;');
    this.db.exec('PRAGMA synchronous = NORMAL;');
    this.db.exec(SCHEMA);
  }

  close(): void {
    this.db.close();
  }

  startSession(
    appKey: string,
    appName: string,
    appPath: string,
    title: string,
    startedAt: number,
  ): number {
    const result = this.db
      .prepare(
        'INSERT INTO sessions (app_key, app_name, app_path, title, started_at, ended_at) VALUES (?, ?, ?, ?, ?, ?)',
      )
      .run(appKey, appName, appPath, title, startedAt, startedAt);
    return Number(result.lastInsertRowid);
  }

  touchSession(id: number, title: string, endedAt: number): void {
    this.db.prepare('UPDATE sessions SET title = ?, ended_at = ? WHERE id = ?').run(title, endedAt, id);
  }

  endSession(id: number, endedAt: number): void {
    this.db.prepare('UPDATE sessions SET ended_at = ? WHERE id = ?').run(endedAt, id);
  }

  deleteSession(id: number): void {
    this.db.prepare('DELETE FROM sessions WHERE id = ?').run(id);
  }

  getSetting(key: string): string | undefined {
    const row = this.db.prepare('SELECT value FROM settings WHERE key = ?').get(key) as
      | { value: string }
      | undefined;
    return row?.value;
  }

  setSetting(key: string, value: string): void {
    this.db
      .prepare(
        'INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value',
      )
      .run(key, value);
  }

  getLimits(): LimitRow[] {
    const rows = this.db
      .prepare(
        'SELECT app_key, app_name, daily_limit_ms, enabled, updated_at FROM limits ORDER BY app_name COLLATE NOCASE ASC',
      )
      .all() as unknown as LimitRow[];
    return rows.map((row) => ({ ...row }));
  }

  getLimit(appKey: string): LimitRow | undefined {
    const row = this.db
      .prepare(
        'SELECT app_key, app_name, daily_limit_ms, enabled, updated_at FROM limits WHERE app_key = ?',
      )
      .get(appKey) as unknown as LimitRow | undefined;
    return row ? { ...row } : undefined;
  }

  upsertLimit(input: LimitInput): void {
    this.db
      .prepare(
        `INSERT INTO limits (app_key, app_name, daily_limit_ms, enabled, updated_at)
         VALUES (?, ?, ?, ?, ?)
         ON CONFLICT(app_key) DO UPDATE SET
           app_name = excluded.app_name,
           daily_limit_ms = excluded.daily_limit_ms,
           enabled = excluded.enabled,
           updated_at = excluded.updated_at`,
      )
      .run(input.appKey, input.appName, input.dailyLimitMs, input.enabled ? 1 : 0, input.updatedAt);
  }

  deleteLimit(appKey: string): void {
    this.db.prepare('DELETE FROM limits WHERE app_key = ?').run(appKey);
  }

  hasNotice(appKey: string, day: string, kind: string): boolean {
    const row = this.db
      .prepare('SELECT 1 AS present FROM limit_notices WHERE app_key = ? AND day = ? AND kind = ?')
      .get(appKey, day, kind);
    return row !== undefined;
  }

  addNotice(appKey: string, day: string, kind: string, notifiedAt: number): void {
    this.db
      .prepare(
        'INSERT OR IGNORE INTO limit_notices (app_key, day, kind, notified_at) VALUES (?, ?, ?, ?)',
      )
      .run(appKey, day, kind, notifiedAt);
  }

  clearDayNotices(appKey: string, day: string): void {
    this.db.prepare('DELETE FROM limit_notices WHERE app_key = ? AND day = ?').run(appKey, day);
  }

  clearNoticesForApp(appKey: string): void {
    this.db.prepare('DELETE FROM limit_notices WHERE app_key = ?').run(appKey);
  }

  pruneNotices(beforeDay: string): void {
    this.db.prepare('DELETE FROM limit_notices WHERE day < ?').run(beforeDay);
  }

  private overlappingSessions(startMs: number, endMs: number): SessionRow[] {
    const rows = this.db
      .prepare(
        `SELECT id, app_key, app_name, app_path, title, started_at, ended_at
         FROM sessions
         WHERE ended_at > ? AND started_at < ?
         ORDER BY started_at ASC, id ASC`,
      )
      .all(startMs, endMs) as unknown as SessionRow[];
    return rows.map((row) => ({ ...row }));
  }

  getDaySegments(startMs: number, endMs: number): DaySegment[] {
    const segments: DaySegment[] = [];
    for (const row of this.overlappingSessions(startMs, endMs)) {
      const start = Math.max(row.started_at, startMs);
      const end = Math.min(row.ended_at, endMs);
      if (end <= start) continue;
      segments.push({
        id: row.id,
        appKey: row.app_key,
        appName: row.app_name,
        appPath: row.app_path,
        title: row.title,
        start,
        end,
      });
    }
    return segments;
  }

  getDailyTotals(dayStarts: number[]): Map<number, number> {
    const statement = this.db.prepare(
      `SELECT COALESCE(SUM(MIN(ended_at, ?) - MAX(started_at, ?)), 0) AS total
       FROM sessions
       WHERE ended_at > ? AND started_at < ?`,
    );
    const totals = new Map<number, number>();
    for (const dayStart of dayStarts) {
      const dayEnd = addLocalDays(dayStart, 1);
      const row = statement.get(dayEnd, dayStart, dayStart, dayEnd) as { total: number };
      totals.set(dayStart, Number(row.total) || 0);
    }
    return totals;
  }

  getUsageInRange(startMs: number, endMs: number): Map<string, number> {
    const rows = this.db
      .prepare(
        `SELECT app_key AS appKey, SUM(MIN(ended_at, ?) - MAX(started_at, ?)) AS totalMs
         FROM sessions
         WHERE ended_at > ? AND started_at < ?
         GROUP BY app_key`,
      )
      .all(endMs, startMs, startMs, endMs) as unknown as Array<{ appKey: string; totalMs: number }>;
    const usage = new Map<string, number>();
    for (const row of rows) usage.set(row.appKey, Number(row.totalMs) || 0);
    return usage;
  }

  getTrackedApps(sinceMs: number): TrackedAppRow[] {
    const rows = this.db
      .prepare(
        `SELECT app_key AS appKey,
                MAX(app_name) AS appName,
                MAX(app_path) AS appPath,
                MAX(ended_at) AS lastSeenAt,
                SUM(ended_at - started_at) AS totalMs
         FROM sessions
         WHERE ended_at >= ?
         GROUP BY app_key
         ORDER BY totalMs DESC`,
      )
      .all(sinceMs) as unknown as TrackedAppRow[];
    return rows.map((row) => ({
      appKey: row.appKey,
      appName: row.appName,
      appPath: row.appPath,
      lastSeenAt: Number(row.lastSeenAt) || 0,
      totalMs: Number(row.totalMs) || 0,
    }));
  }

  getLastAppName(appKey: string): string | null {
    const row = this.db
      .prepare('SELECT app_name FROM sessions WHERE app_key = ? ORDER BY id DESC LIMIT 1')
      .get(appKey) as { app_name: string } | undefined;
    return row?.app_name ?? null;
  }

  getLastAppPath(appKey: string): string | null {
    const row = this.db
      .prepare(
        "SELECT app_path FROM sessions WHERE app_key = ? AND app_path <> '' ORDER BY id DESC LIMIT 1",
      )
      .get(appKey) as { app_path: string } | undefined;
    return row?.app_path ?? null;
  }

  getEarliestSessionStart(): number | null {
    const row = this.db.prepare('SELECT MIN(started_at) AS earliest FROM sessions').get() as {
      earliest: number | null;
    };
    return row.earliest === null || row.earliest === undefined ? null : Number(row.earliest);
  }

  pruneSessions(cutoffMs: number): void {
    this.db.prepare('DELETE FROM sessions WHERE ended_at <= ?').run(cutoffMs);
  }

  exec(sql: string): void {
    this.db.exec(sql);
  }
}
