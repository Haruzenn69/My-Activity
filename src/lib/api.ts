export type LanguageSetting = 'auto' | 'id' | 'en';

export interface CurrentSession {
  appKey: string;
  appName: string;
  appPath: string;
  title: string;
  startedAt: number;
}

export interface AutostartState {
  supported: boolean;
  enabled: boolean;
}

export interface StatusResponse {
  version: string;
  platform: string;
  now: number;
  today: string;
  paused: boolean;
  current: CurrentSession | null;
  idleThresholdS: number;
  retentionDays: number;
  language: LanguageSetting;
  autostart: AutostartState;
}

export interface DayApp {
  appKey: string;
  appName: string;
  appPath: string;
  totalMs: number;
}

export interface DaySession {
  id: number;
  appKey: string;
  appName: string;
  appPath: string;
  title: string;
  start: number;
  end: number;
}

export interface DayResponse {
  date: string;
  dayStart: number;
  dayEnd: number;
  now: number;
  totalMs: number;
  apps: DayApp[];
  sessions: DaySession[];
}

export interface HistoryDay {
  date: string;
  totalMs: number;
}

export interface HistoryResponse {
  from: string;
  to: string;
  totalMs: number;
  days: HistoryDay[];
}

export interface LimitItem {
  appKey: string;
  appName: string;
  dailyLimitMs: number;
  enabled: boolean;
  updatedAt: number;
  todayMs: number;
}

export interface TrackedAppItem {
  appKey: string;
  appName: string;
  appPath: string;
  todayMs: number;
  lastSeenAt: number;
}

export interface LimitsResponse {
  limits: LimitItem[];
  apps: TrackedAppItem[];
}

export interface SettingsResponse {
  paused: boolean;
  idleThresholdS: number;
  retentionDays: number;
  language: LanguageSetting;
  autostart: AutostartState;
}

export interface SettingsPatch {
  paused?: boolean;
  idleThresholdS?: number;
  retentionDays?: number;
  language?: LanguageSetting;
  autostart?: boolean;
}

export interface LimitUpdate {
  appKey: string;
  dailyLimitMs: number;
  enabled?: boolean;
}

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly field?: string;

  constructor(status: number, code: string, field?: string) {
    super(code);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.field = field;
  }
}

export function errorCode(error: unknown): string {
  if (error instanceof ApiError) return error.code;
  return 'network';
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  let response: Response;
  try {
    response = await fetch(path, {
      credentials: 'same-origin',
      cache: 'no-store',
      ...init,
      headers: {
        Accept: 'application/json',
        ...(init?.body ? { 'Content-Type': 'application/json' } : {}),
        ...(init?.headers ?? {}),
      },
    });
  } catch {
    throw new ApiError(0, 'network');
  }
  let payload: unknown = null;
  try {
    payload = await response.json();
  } catch {
    payload = null;
  }
  if (!response.ok) {
    const record = (payload ?? {}) as { error?: unknown; field?: unknown };
    const code = typeof record.error === 'string' ? record.error : 'internal_error';
    const field = typeof record.field === 'string' ? record.field : undefined;
    throw new ApiError(response.status, code, field);
  }
  return payload as T;
}

export function appIconUrl(appKey: string): string {
  return `/api/icon?key=${encodeURIComponent(appKey)}`;
}

export const api = {
  getStatus: () => request<StatusResponse>('/api/status'),
  getDay: (date?: string) =>
    request<DayResponse>(
      date ? `/api/day?date=${encodeURIComponent(date)}` : '/api/day',
    ),
  getHistory: (days = 30) => request<HistoryResponse>(`/api/history?days=${days}`),
  getLimits: () => request<LimitsResponse>('/api/limits'),
  saveLimit: (input: LimitUpdate) =>
    request<LimitsResponse & { ok: true }>('/api/limits', {
      method: 'PUT',
      body: JSON.stringify(input),
    }),
  deleteLimit: (appKey: string) =>
    request<LimitsResponse & { ok: true }>(
      `/api/limits?appKey=${encodeURIComponent(appKey)}`,
      { method: 'DELETE' },
    ),
  patchSettings: (patch: SettingsPatch) =>
    request<SettingsResponse & { ok: true }>('/api/settings', {
      method: 'PATCH',
      body: JSON.stringify(patch),
    }),
  openDataFolder: () =>
    request<{ ok: true }>('/api/open-data-folder', { method: 'POST' }),
};
