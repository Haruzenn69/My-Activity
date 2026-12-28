import path from 'node:path';
import type { ActivityDb } from './db';
import type { AppSettings } from './settings';
import type { ForegroundWindowInfo } from './foreground';

export interface CurrentSession {
  id: number;
  appKey: string;
  appName: string;
  appPath: string;
  title: string;
  startedAt: number;
}

export interface TrackerOptions {
  db: ActivityDb;
  getForeground: () => ForegroundWindowInfo | null;
  getIdleSeconds: () => number;
  getSettings: () => AppSettings;
  paused: boolean;
  now?: () => number;
}

const SKIPPED_EXES = new Set(['lockapp.exe', 'logonui.exe']);

const FRIENDLY_NAMES: Record<string, string> = {
  'code.exe': 'Visual Studio Code',
  'code - insiders.exe': 'Visual Studio Code Insiders',
  'code': 'Visual Studio Code',
  'code-insiders': 'Visual Studio Code Insiders',
  'codium': 'VSCodium',
  'msedge.exe': 'Microsoft Edge',
  'chrome.exe': 'Google Chrome',
  'chrome': 'Google Chrome',
  'google-chrome': 'Google Chrome',
  'google-chrome-stable': 'Google Chrome',
  'chromium': 'Chromium',
  'chromium-browser': 'Chromium',
  'firefox.exe': 'Mozilla Firefox',
  'firefox': 'Mozilla Firefox',
  'firefox-esr': 'Mozilla Firefox',
  'explorer.exe': 'File Explorer',
  'nautilus': 'Files',
  'dolphin': 'Dolphin',
  'thunar': 'Thunar',
  'notepad.exe': 'Notepad',
  'gedit': 'Text Editor',
  'gnome-text-editor': 'Text Editor',
  'kate': 'Kate',
  'windowsterminal.exe': 'Windows Terminal',
  'gnome-terminal-server': 'Terminal',
  'gnome-terminal': 'Terminal',
  'konsole': 'Konsole',
  'xterm': 'XTerm',
  'kitty': 'Kitty',
  'alacritty': 'Alacritty',
  'powershell.exe': 'Windows PowerShell',
  'pwsh.exe': 'PowerShell',
  'pwsh': 'PowerShell',
  'cmd.exe': 'Command Prompt',
  'spotify.exe': 'Spotify',
  'spotify': 'Spotify',
  'whatsapp.exe': 'WhatsApp',
  'telegram.exe': 'Telegram',
  'telegram-desktop': 'Telegram',
  'discord.exe': 'Discord',
  'discord': 'Discord',
  'steam.exe': 'Steam',
  'steam': 'Steam',
  'vlc': 'VLC',
  'mpv': 'mpv',
  'libreoffice': 'LibreOffice',
  'soffice.bin': 'LibreOffice',
  'winword.exe': 'Microsoft Word',
  'excel.exe': 'Microsoft Excel',
  'powerpnt.exe': 'Microsoft PowerPoint',
  'outlook.exe': 'Microsoft Outlook',
  'ms-teams.exe': 'Microsoft Teams',
  'org.gnome.nautilus': 'Files',
  'org.gnome.terminal': 'Terminal',
  'terminal': 'Terminal',
  'org.gnome.texteditor': 'Text Editor',
  'org.gnome.text-editor': 'Text Editor',
  'org.gnome.gedit': 'Text Editor',
  'org.gnome.console': 'Console',
  'com.google.chrome': 'Google Chrome',
  'org.mozilla.firefox': 'Mozilla Firefox',
  'org.mozilla.thunderbird': 'Thunderbird',
  'org.telegram.desktop': 'Telegram',
  'com.spotify.client': 'Spotify',
  'com.discordapp.discord': 'Discord',
  'com.valvesoftware.steam': 'Steam',
  'org.kde.dolphin': 'Dolphin',
  'org.kde.kate': 'Kate',
  'org.kde.konsole': 'Konsole',
};

function friendlyAppName(appPath: string): string {
  const base = path.basename(appPath);
  const lower = base.toLowerCase();
  if (FRIENDLY_NAMES[lower]) return FRIENDLY_NAMES[lower];
  return base.replace(/\.exe$/i, '') || base;
}

function friendlyAppId(rawId: string): string {
  const id = rawId.trim();
  if (!id) return '';
  const lower = id.toLowerCase();
  if (FRIENDLY_NAMES[lower]) return FRIENDLY_NAMES[lower];
  const withoutDesktop = lower.replace(/\.desktop$/, '');
  if (FRIENDLY_NAMES[withoutDesktop]) return FRIENDLY_NAMES[withoutDesktop];
  const last = withoutDesktop.split('.').pop() ?? withoutDesktop;
  if (FRIENDLY_NAMES[last]) return FRIENDLY_NAMES[last];
  return last || id;
}

export class Tracker {
  private readonly db: ActivityDb;
  private readonly getForeground: () => ForegroundWindowInfo | null;
  private readonly getIdleSeconds: () => number;
  private readonly getSettings: () => AppSettings;
  private readonly now: () => number;

  private paused: boolean;
  private locked = false;
  private current: CurrentSession | null = null;
  private timer: NodeJS.Timeout | null = null;

  constructor(options: TrackerOptions) {
    this.db = options.db;
    this.getForeground = options.getForeground;
    this.getIdleSeconds = options.getIdleSeconds;
    this.getSettings = options.getSettings;
    this.paused = options.paused;
    this.now = options.now ?? (() => Date.now());
  }

  start(): void {
    if (this.timer) return;
    this.timer = setInterval(() => {
      try {
        this.tick();
      } catch (error) {
        console.error('[tracker]', error);
      }
    }, 1000);
  }

  stop(): void {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
    this.endCurrent(this.now());
  }

  setPaused(paused: boolean): void {
    this.paused = paused;
    if (paused) this.endCurrent(this.now());
  }

  onLockScreen(): void {
    this.locked = true;
    this.endCurrent(this.now());
  }

  onUnlockScreen(): void {
    this.locked = false;
  }

  getCurrent(): CurrentSession | null {
    return this.current ? { ...this.current } : null;
  }

  tick(now: number = this.now()): void {
    if (this.paused || this.locked) {
      this.endCurrent(now);
      return;
    }

    const settings = this.getSettings();
    const idleSeconds = Math.max(0, this.getIdleSeconds());
    if (idleSeconds >= settings.idleThresholdS) {
      const lastInput = now - idleSeconds * 1000;
      this.endCurrent(Math.max(lastInput, this.current?.startedAt ?? lastInput));
      return;
    }

    const info = this.getForeground();
    if (!info) {
      this.endCurrent(now);
      return;
    }

    const appPath = info.appPath || '';
    const appId = (info.appId || '').trim();
    const exe = appPath ? path.basename(appPath).toLowerCase() : '';
    if (exe && SKIPPED_EXES.has(exe)) {
      this.endCurrent(now);
      return;
    }

    let appKey: string;
    let appName: string;
    if (appPath) {
      appKey = appPath.toLowerCase();
      appName = friendlyAppName(appPath);
    } else if (appId) {
      appKey = `app:${appId.toLowerCase()}`;
      appName = friendlyAppId(appId);
    } else {
      appKey = `pid:${info.pid}`;
      appName = `PID ${info.pid}`;
    }
    const title = (info.title || '').trim();

    if (this.current && this.current.appKey === appKey) {
      this.current.title = title;
      this.db.touchSession(this.current.id, title, now);
      return;
    }

    this.endCurrent(now);
    const id = this.db.startSession(appKey, appName, appPath, title, now);
    this.current = { id, appKey, appName, appPath, title, startedAt: now };
  }

  private endCurrent(endedAt: number): void {
    if (!this.current) return;
    const current = this.current;
    this.current = null;
    const end = Math.max(current.startedAt, endedAt);
    if (end <= current.startedAt) {
      this.db.deleteSession(current.id);
    } else {
      this.db.endSession(current.id, end);
    }
  }
}
