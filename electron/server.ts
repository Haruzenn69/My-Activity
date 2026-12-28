import crypto from 'node:crypto';
import fs from 'node:fs';
import http, { type IncomingMessage, type ServerResponse } from 'node:http';
import path from 'node:path';
import type { ActivityDb, DaySegment } from './db';
import {
  DAILY_LIMIT_MAX_MS,
  DAILY_LIMIT_MIN_MS,
  IDLE_MAX_S,
  IDLE_MIN_S,
  RETENTION_MAX_DAYS,
  RETENTION_MIN_DAYS,
  isLanguageSetting,
  pruneByRetention,
  readSettings,
  type LanguageSetting,
} from './settings';
import type { Tracker } from './tracker';
import { addLocalDays, dayBounds, formatDay, parseDay, startOfLocalDay } from './time';

export interface AppServerDeps {
  rendererDir: string;
  version: string;
  db: ActivityDb;
  tracker: Tracker;
  getAutostart: () => { supported: boolean; enabled: boolean };
  setAutostart: (enabled: boolean) => void;
  openDataFolder: () => Promise<string>;
  onSettingsChanged: () => void;
  getAppIcon?: (appPath: string) => Promise<Buffer | null>;
  now?: () => number;
}

type LimitsPayload = {
  limits: Array<{
    appKey: string;
    appName: string;
    dailyLimitMs: number;
    enabled: boolean;
    updatedAt: number;
    todayMs: number;
  }>;
  apps: Array<{
    appKey: string;
    appName: string;
    appPath: string;
    todayMs: number;
    lastSeenAt: number;
  }>;
};

interface ExportRow {
  date: string;
  appKey: string;
  app: string;
  path: string;
  title: string;
  start: number;
  end: number;
}

const PREFERRED_PORTS = Array.from({ length: 10 }, (_, index) => 47820 + index);
const MAX_BODY_BYTES = 64 * 1024;

const MIME_TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.ico': 'image/x-icon',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.ttf': 'font/ttf',
  '.map': 'application/json; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
};

class HttpError extends Error {
  readonly status: number;
  readonly code: string;
  readonly field: string | undefined;

  constructor(status: number, code: string, field?: string) {
    super(code);
    this.status = status;
    this.code = code;
    this.field = field;
  }
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function csvText(value: string): string {
  return `"${value.replace(/"/g, '""')}"`;
}

function buildCsp(html: string): string {
  const hashes: string[] = [];
  const scriptPattern = /<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi;
  let match: RegExpExecArray | null;
  while ((match = scriptPattern.exec(html)) !== null) {
    const attributes = match[1];
    const content = match[2];
    if (/(?:^|\s)src\s*=/i.test(attributes)) continue;
    if (!content.trim()) continue;
    const digest = crypto.createHash('sha256').update(content, 'utf8').digest('base64');
    hashes.push(`'sha256-${digest}'`);
  }
  return [
    "default-src 'self'",
    `script-src ${["'self'", ...hashes].join(' ')}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data:",
    "font-src 'self'",
    "connect-src 'self'",
    "media-src 'none'",
    "object-src 'none'",
    "base-uri 'none'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ].join('; ');
}

export class AppServer {
  private readonly deps: AppServerDeps;
  private readonly now: () => number;
  private readonly indexHtmlPath: string;
  private readonly indexHtml: string;
  private readonly cspHeader: string;
  private readonly iconCache = new Map<string, Buffer | null>();

  private server: http.Server | null = null;
  private port = 0;
  private url = '';

  constructor(deps: AppServerDeps) {
    this.deps = deps;
    this.now = deps.now ?? (() => Date.now());
    this.indexHtmlPath = path.join(deps.rendererDir, 'index.html');
    if (!fs.existsSync(this.indexHtmlPath)) {
      throw new Error(
        `Renderer build not found at ${this.indexHtmlPath}. Run "npm run build" first.`,
      );
    }
    this.indexHtml = fs.readFileSync(this.indexHtmlPath, 'utf8');
    this.cspHeader = buildCsp(this.indexHtml);
  }

  getUrl(): string {
    return this.url;
  }

  async start(): Promise<number> {
    if (this.server) return this.port;
    let lastError: unknown = null;
    for (const candidate of [...PREFERRED_PORTS, 0]) {
      try {
        const server = await this.listen(candidate);
        const address = server.address();
        if (!address || typeof address === 'string') {
          server.close();
          throw new Error('Unexpected server address');
        }
        this.server = server;
        this.port = address.port;
        this.url = `http://127.0.0.1:${this.port}`;
        server.on('error', (error) => console.error('[server]', error));
        return this.port;
      } catch (error) {
        lastError = error;
        const code = (error as NodeJS.ErrnoException | null)?.code;
        const retryable =
          candidate !== 0 && (code === 'EADDRINUSE' || code === 'EACCES' || code === 'EPERM');
        if (retryable) continue;
        throw error;
      }
    }
    throw lastError instanceof Error ? lastError : new Error('Unable to start server');
  }

  stop(): void {
    const server = this.server;
    this.server = null;
    if (!server) return;
    server.close();
    server.closeAllConnections();
  }

  private listen(port: number): Promise<http.Server> {
    return new Promise((resolve, reject) => {
      const server = http.createServer((req, res) => this.handle(req, res));
      const onError = (error: Error) => {
        server.removeListener('listening', onListening);
        reject(error);
      };
      const onListening = () => {
        server.removeListener('error', onError);
        resolve(server);
      };
      server.once('error', onError);
      server.once('listening', onListening);
      server.listen(port, '127.0.0.1');
    });
  }

  private handle(req: IncomingMessage, res: ServerResponse): void {
    this.route(req, res).catch((error) => {
      console.error('[server]', error);
      if (!res.headersSent) this.sendJson(res, 500, { error: 'internal_error' });
      else if (!res.writableEnded) res.end();
    });
  }

  private async route(req: IncomingMessage, res: ServerResponse): Promise<void> {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('X-Frame-Options', 'DENY');

    const localPort = req.socket.localPort;
    if (localPort === undefined) {
      this.sendJson(res, 400, { error: 'bad_request' });
      return;
    }
    const host = (req.headers.host ?? '').toLowerCase();
    if (host !== `127.0.0.1:${localPort}` && host !== `localhost:${localPort}`) {
      this.sendJson(res, 403, { error: 'forbidden_host' });
      return;
    }

    const method = req.method ?? 'GET';
    let url: URL;
    try {
      url = new URL(req.url ?? '/', `http://127.0.0.1:${localPort}`);
    } catch {
      this.sendJson(res, 400, { error: 'bad_request' });
      return;
    }

    if (url.pathname === '/api' || url.pathname.startsWith('/api/')) {
      await this.routeApi(req, res, method, url, localPort);
      return;
    }

    this.serveStatic(res, method, url.pathname);
  }

  private async routeApi(
    req: IncomingMessage,
    res: ServerResponse,
    method: string,
    url: URL,
    localPort: number,
  ): Promise<void> {
    res.setHeader('Cache-Control', 'no-store');

    if (method === 'POST' || method === 'PUT' || method === 'PATCH' || method === 'DELETE') {
      const origin = req.headers.origin;
      const allowedOrigins = new Set([
        `http://127.0.0.1:${localPort}`,
        `http://localhost:${localPort}`,
      ]);
      if (typeof origin !== 'string' || !allowedOrigins.has(origin.toLowerCase())) {
        this.sendJson(res, 403, { error: 'forbidden_origin' });
        return;
      }
    }

    try {
      await this.dispatchApi(req, res, method, url);
    } catch (error) {
      if (error instanceof HttpError) {
        if (!res.headersSent) {
          this.sendJson(
            res,
            error.status,
            error.field ? { error: error.code, field: error.field } : { error: error.code },
          );
        }
        return;
      }
      throw error;
    }
  }

  private async dispatchApi(
    req: IncomingMessage,
    res: ServerResponse,
    method: string,
    url: URL,
  ): Promise<void> {
    const db = this.deps.db;
    const pathname = url.pathname;

    if (pathname === '/api/status') {
      if (method !== 'GET') return this.methodNotAllowed(res, 'GET');
      this.sendJson(res, 200, this.statusPayload());
      return;
    }

    if (pathname === '/api/day') {
      if (method !== 'GET') return this.methodNotAllowed(res, 'GET');
      const now = this.now();
      const dateParam = url.searchParams.get('date');
      let dayStart: number;
      if (dateParam === null || dateParam === '') {
        dayStart = startOfLocalDay(now);
      } else {
        const parsed = parseDay(dateParam);
        if (parsed === null) throw new HttpError(400, 'invalid_date');
        dayStart = parsed;
      }
      const { start, end } = dayBounds(dayStart);
      const segments = db.getDaySegments(start, end);
      let totalMs = 0;
      const appMap = new Map<string, { appKey: string; appName: string; appPath: string; totalMs: number }>();
      for (const seg of segments) {
        const duration = seg.end - seg.start;
        totalMs += duration;
        const existing = appMap.get(seg.appKey);
        if (existing) existing.totalMs += duration;
        else
          appMap.set(seg.appKey, {
            appKey: seg.appKey,
            appName: seg.appName,
            appPath: seg.appPath,
            totalMs: duration,
          });
      }
      const apps = [...appMap.values()].sort(
        (a, b) => b.totalMs - a.totalMs || a.appName.localeCompare(b.appName, undefined, { sensitivity: 'base' }),
      );
      this.sendJson(res, 200, {
        date: formatDay(dayStart),
        dayStart: start,
        dayEnd: end,
        now,
        totalMs,
        apps,
        sessions: segments,
      });
      return;
    }

    if (pathname === '/api/history') {
      if (method !== 'GET') return this.methodNotAllowed(res, 'GET');
      const now = this.now();
      const daysRaw = url.searchParams.get('days');
      let dayCount = 30;
      if (daysRaw !== null && daysRaw !== '') {
        if (!/^\d+$/.test(daysRaw)) throw new HttpError(400, 'invalid_days');
        dayCount = Math.min(90, Math.max(1, Number(daysRaw)));
      }
      const todayStart = startOfLocalDay(now);
      const dayStarts: number[] = [];
      for (let offset = dayCount - 1; offset >= 0; offset -= 1) {
        dayStarts.push(addLocalDays(todayStart, -offset));
      }
      const totals = db.getDailyTotals(dayStarts);
      let totalMs = 0;
      const days = dayStarts.map((dayStart) => {
        const dayTotal = totals.get(dayStart) ?? 0;
        totalMs += dayTotal;
        return { date: formatDay(dayStart), totalMs: dayTotal };
      });
      this.sendJson(res, 200, {
        from: days[0].date,
        to: days[days.length - 1].date,
        totalMs,
        days,
      });
      return;
    }

    if (pathname === '/api/limits') {
      if (method === 'GET') {
        this.sendJson(res, 200, this.limitsPayload(this.now()));
        return;
      }
      if (method === 'PUT') {
        const body = await this.readJson(req);
        if (!isPlainObject(body)) throw new HttpError(400, 'invalid_body');
        const appKey = body.appKey;
        if (typeof appKey !== 'string' || appKey.length < 1 || appKey.length > 512) {
          throw new HttpError(400, 'invalid_app');
        }
        const dailyLimitMs = body.dailyLimitMs;
        if (
          typeof dailyLimitMs !== 'number' ||
          !Number.isInteger(dailyLimitMs) ||
          dailyLimitMs < DAILY_LIMIT_MIN_MS ||
          dailyLimitMs > DAILY_LIMIT_MAX_MS
        ) {
          throw new HttpError(400, 'invalid_limit');
        }
        const existing = db.getLimit(appKey);
        let enabled: boolean;
        if ('enabled' in body) {
          if (typeof body.enabled !== 'boolean') throw new HttpError(400, 'invalid_enabled');
          enabled = body.enabled;
        } else {
          enabled = existing ? existing.enabled === 1 : true;
        }
        const appName = existing?.app_name ?? db.getLastAppName(appKey);
        if (!appName) throw new HttpError(400, 'unknown_app');
        const now = this.now();
        db.upsertLimit({ appKey, appName, dailyLimitMs, enabled, updatedAt: now });
        db.clearDayNotices(appKey, formatDay(now));
        this.sendJson(res, 200, { ok: true, ...this.limitsPayload(now) });
        return;
      }
      if (method === 'DELETE') {
        const appKey = url.searchParams.get('appKey');
        if (typeof appKey !== 'string' || appKey.length < 1 || appKey.length > 512) {
          throw new HttpError(400, 'invalid_app');
        }
        db.deleteLimit(appKey);
        db.clearNoticesForApp(appKey);
        this.sendJson(res, 200, { ok: true, ...this.limitsPayload(this.now()) });
        return;
      }
      return this.methodNotAllowed(res, 'GET, PUT, DELETE');
    }

    if (pathname === '/api/settings') {
      if (method === 'GET') {
        this.sendJson(res, 200, this.settingsPayload());
        return;
      }
      if (method === 'PATCH') {
        const body = await this.readJson(req);
        if (!isPlainObject(body)) throw new HttpError(400, 'invalid_body');
        const allowedKeys = new Set([
          'paused',
          'idleThresholdS',
          'retentionDays',
          'language',
          'autostart',
        ]);
        for (const key of Object.keys(body)) {
          if (!allowedKeys.has(key)) throw new HttpError(400, 'invalid_setting', key);
        }
        const patch: {
          paused?: boolean;
          idleThresholdS?: number;
          retentionDays?: number;
          language?: LanguageSetting;
          autostart?: boolean;
        } = {};
        if ('paused' in body) {
          if (typeof body.paused !== 'boolean') throw new HttpError(400, 'invalid_value', 'paused');
          patch.paused = body.paused;
        }
        if ('idleThresholdS' in body) {
          const value = body.idleThresholdS;
          if (
            typeof value !== 'number' ||
            !Number.isInteger(value) ||
            value < IDLE_MIN_S ||
            value > IDLE_MAX_S
          ) {
            throw new HttpError(400, 'invalid_value', 'idleThresholdS');
          }
          patch.idleThresholdS = value;
        }
        if ('retentionDays' in body) {
          const value = body.retentionDays;
          if (
            typeof value !== 'number' ||
            !Number.isInteger(value) ||
            value < RETENTION_MIN_DAYS ||
            value > RETENTION_MAX_DAYS
          ) {
            throw new HttpError(400, 'invalid_value', 'retentionDays');
          }
          patch.retentionDays = value;
        }
        if ('language' in body) {
          if (!isLanguageSetting(body.language)) {
            throw new HttpError(400, 'invalid_value', 'language');
          }
          patch.language = body.language;
        }
        if ('autostart' in body) {
          if (typeof body.autostart !== 'boolean') {
            throw new HttpError(400, 'invalid_value', 'autostart');
          }
          if (!this.deps.getAutostart().supported) {
            throw new HttpError(409, 'autostart_unavailable');
          }
          patch.autostart = body.autostart;
        }

        const now = this.now();
        let changed = false;
        if (patch.paused !== undefined) {
          db.setSetting('paused', patch.paused ? '1' : '0');
          this.deps.tracker.setPaused(patch.paused);
          changed = true;
        }
        if (patch.idleThresholdS !== undefined) {
          db.setSetting('idle_threshold_s', String(patch.idleThresholdS));
          changed = true;
        }
        if (patch.retentionDays !== undefined) {
          db.setSetting('retention_days', String(patch.retentionDays));
          pruneByRetention(db, patch.retentionDays, now);
          changed = true;
        }
        if (patch.language !== undefined) {
          db.setSetting('language', patch.language);
          changed = true;
        }
        if (patch.autostart !== undefined) {
          this.deps.setAutostart(patch.autostart);
          changed = true;
        }
        if (changed) this.deps.onSettingsChanged();
        this.sendJson(res, 200, { ok: true, ...this.settingsPayload() });
        return;
      }
      return this.methodNotAllowed(res, 'GET, PATCH');
    }

    if (pathname === '/api/icon') {
      if (method !== 'GET') return this.methodNotAllowed(res, 'GET');
      const appKey = url.searchParams.get('key');
      if (typeof appKey !== 'string' || appKey.length < 1 || appKey.length > 512) {
        throw new HttpError(400, 'invalid_app');
      }
      if (!this.deps.getAppIcon) {
        this.sendJson(res, 404, { error: 'not_found' });
        return;
      }
      let icon = this.iconCache.get(appKey);
      if (icon === undefined) {
        const appPath = db.getLastAppPath(appKey);
        let buffer: Buffer | null = null;
        if (appPath) {
          try {
            buffer = await this.deps.getAppIcon(appPath);
          } catch {
            buffer = null;
          }
        }
        icon = buffer && buffer.length > 0 ? buffer : null;
        if (icon) this.iconCache.set(appKey, icon);
      }
      if (!icon) {
        this.sendJson(res, 404, { error: 'not_found' });
        return;
      }
      res.setHeader('Cache-Control', 'private, max-age=3600');
      res.setHeader('Content-Type', 'image/png');
      res.setHeader('Content-Length', String(icon.length));
      res.statusCode = 200;
      res.end(icon);
      return;
    }

    if (pathname === '/api/export') {
      if (method !== 'GET') return this.methodNotAllowed(res, 'GET');
      this.sendExport(res, url);
      return;
    }

    if (pathname === '/api/open-data-folder') {
      if (method !== 'POST') return this.methodNotAllowed(res, 'POST');
      req.resume();
      let error = '';
      try {
        error = await this.deps.openDataFolder();
      } catch (cause) {
        error = cause instanceof Error ? cause.message : String(cause);
      }
      if (error) {
        this.sendJson(res, 500, { error: 'open_failed' });
        return;
      }
      this.sendJson(res, 200, { ok: true });
      return;
    }

    this.sendJson(res, 404, { error: 'not_found' });
  }

  private sendExport(res: ServerResponse, url: URL): void {
    const db = this.deps.db;
    const now = this.now();
    const format = (url.searchParams.get('format') ?? 'csv').toLowerCase();
    if (format !== 'csv' && format !== 'json') throw new HttpError(400, 'invalid_format');

    const todayStart = startOfLocalDay(now);
    const earliest = db.getEarliestSessionStart();
    const fromParam = url.searchParams.get('from');
    const toParam = url.searchParams.get('to');

    let fromStart: number;
    if (fromParam !== null && fromParam !== '') {
      const parsed = parseDay(fromParam);
      if (parsed === null) throw new HttpError(400, 'invalid_date');
      fromStart = parsed;
    } else {
      fromStart = earliest !== null ? startOfLocalDay(earliest) : todayStart;
    }

    let toStart: number;
    if (toParam !== null && toParam !== '') {
      const parsed = parseDay(toParam);
      if (parsed === null) throw new HttpError(400, 'invalid_date');
      toStart = parsed;
    } else {
      toStart = todayStart;
    }

    if (fromStart > toStart) throw new HttpError(400, 'invalid_range');
    if (toStart > todayStart) toStart = todayStart;
    if (earliest !== null) {
      const earliestDay = startOfLocalDay(earliest);
      if (fromStart < earliestDay) fromStart = earliestDay;
    }
    if (fromStart > toStart) throw new HttpError(400, 'invalid_range');

    const rows: ExportRow[] = [];
    if (earliest !== null) {
      for (let dayStart = fromStart; dayStart <= toStart; dayStart = addLocalDays(dayStart, 1)) {
        const date = formatDay(dayStart);
        const { start, end } = dayBounds(dayStart);
        for (const segment of db.getDaySegments(start, end)) {
          rows.push({
            date,
            appKey: segment.appKey,
            app: segment.appName,
            path: segment.appPath,
            title: segment.title,
            start: segment.start,
            end: segment.end,
          });
        }
      }
    }

    const fromLabel = formatDay(fromStart);
    const toLabel = formatDay(toStart);
    const filename = `myactivity-${fromLabel}_${toLabel}.${format}`;

    let body: Buffer;
    let contentType: string;
    if (format === 'csv') {
      const lines = ['date,app,path,title,start,end,duration_ms'];
      for (const row of rows) {
        lines.push(
          [
            row.date,
            csvText(row.app),
            csvText(row.path),
            csvText(row.title),
            new Date(row.start).toISOString(),
            new Date(row.end).toISOString(),
            String(row.end - row.start),
          ].join(','),
        );
      }
      body = Buffer.from(`\uFEFF${lines.join('\r\n')}\r\n`, 'utf8');
      contentType = 'text/csv; charset=utf-8';
    } else {
      const payload = {
        exportedAt: new Date(now).toISOString(),
        from: fromLabel,
        to: toLabel,
        sessions: rows.map((row) => ({
          date: row.date,
          app: row.app,
          appKey: row.appKey,
          path: row.path,
          title: row.title,
          start: new Date(row.start).toISOString(),
          end: new Date(row.end).toISOString(),
          durationMs: row.end - row.start,
        })),
      };
      body = Buffer.from(JSON.stringify(payload, null, 2), 'utf8');
      contentType = 'application/json; charset=utf-8';
    }

    res.statusCode = 200;
    res.setHeader('Content-Type', contentType);
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.setHeader('Content-Length', String(body.length));
    res.end(body);
  }

  private statusPayload(): Record<string, unknown> {
    const now = this.now();
    const settings = readSettings(this.deps.db);
    const current = this.deps.tracker.getCurrent();
    return {
      version: this.deps.version,
      platform: process.platform,
      now,
      today: formatDay(now),
      paused: settings.paused,
      current: current
        ? {
            appKey: current.appKey,
            appName: current.appName,
            appPath: current.appPath,
            title: current.title,
            startedAt: current.startedAt,
          }
        : null,
      idleThresholdS: settings.idleThresholdS,
      retentionDays: settings.retentionDays,
      language: settings.language,
      autostart: this.deps.getAutostart(),
    };
  }

  private settingsPayload(): Record<string, unknown> {
    const settings = readSettings(this.deps.db);
    return {
      paused: settings.paused,
      idleThresholdS: settings.idleThresholdS,
      retentionDays: settings.retentionDays,
      language: settings.language,
      autostart: this.deps.getAutostart(),
    };
  }

  private limitsPayload(now: number): LimitsPayload {
    const db = this.deps.db;
    const todayStart = startOfLocalDay(now);
    const todayEnd = addLocalDays(todayStart, 1);
    const usageToday = db.getUsageInRange(todayStart, todayEnd);

    const limits = db.getLimits().map((row) => ({
      appKey: row.app_key,
      appName: row.app_name,
      dailyLimitMs: row.daily_limit_ms,
      enabled: row.enabled === 1,
      updatedAt: row.updated_at,
      todayMs: usageToday.get(row.app_key) ?? 0,
    }));
    limits.sort(
      (a, b) =>
        b.todayMs - a.todayMs ||
        a.appName.localeCompare(b.appName, undefined, { sensitivity: 'base' }),
    );

    const since = addLocalDays(todayStart, -29);
    const appMap = new Map<
      string,
      { appKey: string; appName: string; appPath: string; todayMs: number; lastSeenAt: number }
    >();
    for (const row of db.getTrackedApps(since)) {
      appMap.set(row.appKey, {
        appKey: row.appKey,
        appName: row.appName,
        appPath: row.appPath,
        todayMs: usageToday.get(row.appKey) ?? 0,
        lastSeenAt: row.lastSeenAt,
      });
    }
    for (const limit of limits) {
      if (!appMap.has(limit.appKey)) {
        appMap.set(limit.appKey, {
          appKey: limit.appKey,
          appName: limit.appName,
          appPath: '',
          todayMs: limit.todayMs,
          lastSeenAt: 0,
        });
      }
    }
    const apps = [...appMap.values()].sort(
      (a, b) =>
        b.todayMs - a.todayMs ||
        b.lastSeenAt - a.lastSeenAt ||
        a.appName.localeCompare(b.appName, undefined, { sensitivity: 'base' }),
    );

    return { limits, apps };
  }

  private readJson(req: IncomingMessage): Promise<unknown> {
    return new Promise((resolve, reject) => {
      const lengthHeader = req.headers['content-length'];
      const declared = typeof lengthHeader === 'string' ? Number(lengthHeader) : NaN;
      if (Number.isFinite(declared) && declared > MAX_BODY_BYTES) {
        req.resume();
        reject(new HttpError(413, 'payload_too_large'));
        return;
      }
      const chunks: Buffer[] = [];
      let size = 0;
      let settled = false;
      const finish = (fn: () => void) => {
        if (settled) return;
        settled = true;
        fn();
      };
      req.on('data', (chunk: Buffer) => {
        if (settled) return;
        size += chunk.length;
        if (size > MAX_BODY_BYTES) {
          finish(() => {
            req.resume();
            reject(new HttpError(413, 'payload_too_large'));
          });
          return;
        }
        chunks.push(chunk);
      });
      req.on('end', () => {
        finish(() => {
          const text = Buffer.concat(chunks).toString('utf8');
          if (!text.trim()) {
            reject(new HttpError(400, 'invalid_json'));
            return;
          }
          try {
            resolve(JSON.parse(text));
          } catch {
            reject(new HttpError(400, 'invalid_json'));
          }
        });
      });
      req.on('error', () => {
        finish(() => reject(new HttpError(400, 'invalid_body')));
      });
    });
  }

  private serveStatic(res: ServerResponse, method: string, pathname: string): void {
    if (method !== 'GET' && method !== 'HEAD') {
      res.statusCode = 405;
      res.setHeader('Allow', 'GET, HEAD');
      res.setHeader('Content-Type', 'text/plain; charset=utf-8');
      res.end('Method Not Allowed');
      return;
    }
    let decoded: string;
    try {
      decoded = decodeURIComponent(pathname);
    } catch {
      this.sendText(res, 400, 'Bad Request');
      return;
    }
    if (decoded.includes('\0')) {
      this.sendText(res, 400, 'Bad Request');
      return;
    }

    const root = this.deps.rendererDir;
    const relative = decoded === '/' ? 'index.html' : decoded.replace(/^\/+/, '');
    const resolved = path.resolve(root, relative);
    const rootWithSep = root.endsWith(path.sep) ? root : `${root}${path.sep}`;
    if (resolved !== root && !resolved.startsWith(rootWithSep)) {
      this.sendText(res, 404, 'Not Found');
      return;
    }

    let stat: fs.Stats;
    try {
      stat = fs.statSync(resolved);
    } catch {
      this.sendText(res, 404, 'Not Found');
      return;
    }
    if (!stat.isFile()) {
      this.sendText(res, 404, 'Not Found');
      return;
    }

    const ext = path.extname(resolved).toLowerCase();
    const isHtml = ext === '.html';
    let body: Buffer;
    try {
      body = resolved === this.indexHtmlPath ? Buffer.from(this.indexHtml, 'utf8') : fs.readFileSync(resolved);
    } catch {
      this.sendText(res, 500, 'Internal Server Error');
      return;
    }

    res.statusCode = 200;
    res.setHeader('Content-Type', MIME_TYPES[ext] ?? 'application/octet-stream');
    res.setHeader('Content-Length', String(body.length));
    if (isHtml) {
      res.setHeader('Cache-Control', 'no-store');
      res.setHeader('Content-Security-Policy', this.cspHeader);
    } else if (relative.startsWith('assets/')) {
      res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    } else {
      res.setHeader('Cache-Control', 'no-cache');
    }
    if (method === 'HEAD') res.end();
    else res.end(body);
  }

  private methodNotAllowed(res: ServerResponse, allow: string): void {
    res.setHeader('Allow', allow);
    this.sendJson(res, 405, { error: 'method_not_allowed' });
  }

  private sendJson(res: ServerResponse, status: number, payload: unknown): void {
    const body = Buffer.from(JSON.stringify(payload), 'utf8');
    res.statusCode = status;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Content-Length', String(body.length));
    res.end(body);
  }

  private sendText(res: ServerResponse, status: number, text: string): void {
    const body = Buffer.from(text, 'utf8');
    res.statusCode = status;
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.setHeader('Content-Length', String(body.length));
    res.end(body);
  }
}

export type { DaySegment };
