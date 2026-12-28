import { app, Menu, Notification, Tray, dialog, nativeImage, powerMonitor, shell } from 'electron';
import fs from 'node:fs';
import path from 'node:path';
import { ActivityDb } from './db';
import { AppServer } from './server';
import {
  formatDurationShort,
  pruneByRetention,
  readSettings,
  resolveLanguage,
  type UiLanguage,
} from './settings';
import { addLocalDays, formatDay, startOfLocalDay } from './time';
import { Tracker } from './tracker';
import { getForegroundInfo, getForegroundLoadError, initForeground } from './foreground';

const APP_USER_MODEL_ID = 'com.myactivity.app';

const TRAY_TEXT: Record<
  UiLanguage,
  { dashboard: string; pause: string; resume: string; quit: string }
> = {
  id: {
    dashboard: 'Buka Dasbor',
    pause: 'Jeda Pelacakan',
    resume: 'Lanjutkan Pelacakan',
    quit: 'Keluar dari My Activity',
  },
  en: {
    dashboard: 'Open Dashboard',
    pause: 'Pause Tracking',
    resume: 'Resume Tracking',
    quit: 'Quit My Activity',
  },
};

let db: ActivityDb | null = null;
let tracker: Tracker | null = null;
let server: AppServer | null = null;
let tray: Tray | null = null;
let checkTimer: NodeJS.Timeout | null = null;
let pruneTimer: NodeJS.Timeout | null = null;
let dashboardUrl = '';
let cleaningUp = false;

function openDashboard(): void {
  if (!dashboardUrl) return;
  shell.openExternal(dashboardUrl).catch((error) => console.error('[dashboard]', error));
}

// Older builds used "MyActivity" as the userData folder name.
function migrateLegacyDataDir(dataDir: string): void {
  if (fs.existsSync(dataDir)) return;
  const legacyDir = path.join(app.getPath('appData'), 'MyActivity');
  if (!fs.existsSync(legacyDir)) return;
  try {
    fs.renameSync(legacyDir, dataDir);
  } catch (error) {
    console.error('[data] could not move legacy data folder', error);
  }
}

function currentLanguage(): UiLanguage {
  const language = db ? readSettings(db).language : 'auto';
  return resolveLanguage(language, app.getLocale());
}

function linuxAutostartPath(): string {
  const configHome = process.env.XDG_CONFIG_HOME || path.join(app.getPath('home'), '.config');
  return path.join(configHome, 'autostart', 'my-activity.desktop');
}

function linuxAutostartExec(): string {
  const exe = process.env.APPIMAGE || process.execPath;
  return `"${exe.replace(/["\\`$]/g, (char) => `\\${char}`)}" --autostart`;
}

function getAutostart(): { supported: boolean; enabled: boolean } {
  if (!app.isPackaged) return { supported: false, enabled: false };
  if (process.platform === 'linux') {
    return { supported: true, enabled: fs.existsSync(linuxAutostartPath()) };
  }
  return {
    supported: true,
    enabled: app.getLoginItemSettings({ path: process.execPath, args: ['--autostart'] }).openAtLogin,
  };
}

function setAutostart(enabled: boolean): void {
  if (process.platform === 'linux') {
    const file = linuxAutostartPath();
    if (enabled) {
      fs.mkdirSync(path.dirname(file), { recursive: true });
      const content = [
        '[Desktop Entry]',
        'Type=Application',
        'Name=My Activity',
        'Comment=Screen time tracker',
        `Exec=${linuxAutostartExec()}`,
        'Terminal=false',
        'X-GNOME-Autostart-enabled=true',
        '',
      ].join('\n');
      fs.writeFileSync(file, content, 'utf8');
    } else {
      fs.rmSync(file, { force: true });
    }
    return;
  }
  app.setLoginItemSettings({
    openAtLogin: enabled,
    path: process.execPath,
    args: ['--autostart'],
  });
}

function togglePause(): void {
  if (!db || !tracker) return;
  const next = !readSettings(db).paused;
  db.setSetting('paused', next ? '1' : '0');
  tracker.setPaused(next);
  updateTrayMenu();
}

function updateTrayMenu(): void {
  if (!tray) return;
  const labels = TRAY_TEXT[currentLanguage()];
  const paused = db ? readSettings(db).paused : false;
  tray.setContextMenu(
    Menu.buildFromTemplate([
      { label: labels.dashboard, click: () => openDashboard() },
      { type: 'separator' },
      { label: paused ? labels.resume : labels.pause, click: () => togglePause() },
      { type: 'separator' },
      {
        label: labels.quit,
        click: () => {
          app.quit();
        },
      },
    ]),
  );
}

function showLimitNotification(
  appName: string,
  usedMs: number,
  limitMs: number,
  lang: UiLanguage,
): void {
  if (!Notification.isSupported()) return;
  const isId = lang === 'id';
  const title = isId ? 'Batas waktu layar tercapai' : 'Screen time limit reached';
  const body = isId
    ? `Hari ini ${appName} sudah dipakai ${formatDurationShort(usedMs, lang)} dari batas ${formatDurationShort(limitMs, lang)}.`
    : `Today ${appName} has been used for ${formatDurationShort(usedMs, lang)} of the ${formatDurationShort(limitMs, lang)} limit.`;
  try {
    const notification = new Notification({ title, body });
    notification.on('click', () => openDashboard());
    notification.show();
  } catch (error) {
    console.error('[notify]', error);
  }
}

function checkLimits(): void {
  if (!db) return;
  const now = Date.now();
  const todayStart = startOfLocalDay(now);
  const todayEnd = addLocalDays(todayStart, 1);
  const day = formatDay(now);
  const usage = db.getUsageInRange(todayStart, todayEnd);
  const lang = currentLanguage();
  for (const limit of db.getLimits()) {
    if (limit.enabled !== 1) continue;
    const used = usage.get(limit.app_key) ?? 0;
    if (used < limit.daily_limit_ms) continue;
    if (db.hasNotice(limit.app_key, day, 'reached')) continue;
    db.addNotice(limit.app_key, day, 'reached', now);
    showLimitNotification(limit.app_name, used, limit.daily_limit_ms, lang);
  }
}

function cleanup(): void {
  if (cleaningUp) return;
  cleaningUp = true;
  if (checkTimer) {
    clearInterval(checkTimer);
    checkTimer = null;
  }
  if (pruneTimer) {
    clearInterval(pruneTimer);
    pruneTimer = null;
  }
  try {
    tracker?.stop();
  } catch (error) {
    console.error('[tracker]', error);
  }
  try {
    server?.stop();
  } catch (error) {
    console.error('[server]', error);
  }
  try {
    db?.close();
  } catch (error) {
    console.error('[db]', error);
  }
  tracker = null;
  server = null;
  db = null;
}

async function bootstrap(): Promise<void> {
  await app.whenReady();
  if (process.platform === 'win32') app.setAppUserModelId(APP_USER_MODEL_ID);
  Menu.setApplicationMenu(null);

  initForeground();
  const foregroundError = getForegroundLoadError();
  if (foregroundError) console.error('[foreground]', foregroundError);

  const dataDir = app.getPath('userData');
  migrateLegacyDataDir(dataDir);
  fs.mkdirSync(dataDir, { recursive: true });

  const activityDb = new ActivityDb(path.join(dataDir, 'myactivity.db'));
  db = activityDb;

  const settings = readSettings(activityDb);
  pruneByRetention(activityDb, settings.retentionDays, Date.now());

  const activityTracker = new Tracker({
    db: activityDb,
    getForeground: getForegroundInfo,
    getIdleSeconds: () => powerMonitor.getSystemIdleTime(),
    getSettings: () => readSettings(activityDb),
    paused: settings.paused,
  });
  tracker = activityTracker;

  powerMonitor.on('lock-screen', () => activityTracker.onLockScreen());
  powerMonitor.on('unlock-screen', () => activityTracker.onUnlockScreen());
  powerMonitor.on('suspend', () => activityTracker.onLockScreen());
  powerMonitor.on('resume', () => activityTracker.onUnlockScreen());
  powerMonitor.on('shutdown', () => cleanup());

  let trayIcon = nativeImage.createFromPath(path.join(__dirname, 'icon.ico'));
  if (trayIcon.isEmpty()) {
    trayIcon = nativeImage.createFromPath(path.join(__dirname, 'icon.png'));
  }
  tray = new Tray(trayIcon);
  tray.setToolTip('My Activity');
  tray.on('click', () => openDashboard());

  const appServer = new AppServer({
    rendererDir: path.join(app.getAppPath(), 'dist', 'renderer'),
    version: app.getVersion(),
    db: activityDb,
    tracker: activityTracker,
    getAutostart,
    setAutostart,
    openDataFolder: () => shell.openPath(dataDir),
    onSettingsChanged: () => updateTrayMenu(),
    getAppIcon: async (appPath) => {
      const icon = await app.getFileIcon(appPath, { size: 'large' });
      return icon.isEmpty() ? null : icon.toPNG();
    },
  });
  server = appServer;

  await appServer.start();
  dashboardUrl = appServer.getUrl();
  updateTrayMenu();
  activityTracker.start();

  const launchedAtLogin = process.argv.includes('--autostart');
  if (!launchedAtLogin) openDashboard();
  console.log(`My Activity dashboard: ${dashboardUrl}`);

  checkLimits();
  checkTimer = setInterval(() => {
    try {
      checkLimits();
    } catch (error) {
      console.error('[limits]', error);
    }
  }, 15_000);
  pruneTimer = setInterval(
    () => {
      try {
        if (db) pruneByRetention(db, readSettings(db).retentionDays, Date.now());
      } catch (error) {
        console.error('[prune]', error);
      }
    },
    60 * 60 * 1000,
  );
}

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => openDashboard());
  app.on('before-quit', () => cleanup());
  bootstrap().catch((error: unknown) => {
    const message = error instanceof Error ? error.message : String(error);
    console.error('[startup]', error);
    const isId = app.getLocale().toLowerCase().startsWith('id');
    try {
      dialog.showErrorBox(isId ? 'My Activity gagal dimulai' : 'My Activity failed to start', message);
    } catch {
      /* dialog unavailable */
    }
    cleanup();
    app.quit();
  });
}
