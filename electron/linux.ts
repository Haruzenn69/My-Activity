import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
import koffi from 'koffi';
import type { ForegroundWindowInfo } from './win32';
import {
  GNOME_EXTENSION_JS,
  GNOME_EXTENSION_METADATA,
  GNOME_EXTENSION_UUID,
} from './gnomeExtension';

interface ForegroundProvider {
  name: string;
  getForegroundInfo(): ForegroundWindowInfo | null;
}

let provider: ForegroundProvider | null = null;
let loadError: string | null = null;

const COMMAND_TIMEOUT_MS = 1500;
const XA_WINDOW = 33;
const XA_CARDINAL = 6;

function processPath(pid: number): string {
  try {
    const target = fs.readlinkSync(`/proc/${pid}/exe`);
    return target.replace(/ \(deleted\)$/, '');
  } catch {
    // Process may belong to another user or live in a sandbox.
    try {
      const cmdline = fs.readFileSync(`/proc/${pid}/cmdline`, 'utf8');
      const first = cmdline.split('\0')[0] ?? '';
      return first.startsWith('/') ? first : '';
    } catch {
      return '';
    }
  }
}

function toBytes(value: unknown): Buffer | null {
  if (!value) return null;
  if (value instanceof Uint8Array) return Buffer.from(value);
  return null;
}

function runCommand(file: string, args: string[], env?: NodeJS.ProcessEnv): string | null {
  try {
    return execFileSync(file, args, {
      encoding: 'utf8',
      timeout: COMMAND_TIMEOUT_MS,
      stdio: ['ignore', 'pipe', 'ignore'],
      env: env ?? process.env,
      windowsHide: true,
    });
  } catch {
    return null;
  }
}

function binaryExists(file: string): boolean {
  try {
    const result = spawnSync(file, ['--help'], {
      timeout: COMMAND_TIMEOUT_MS,
      stdio: 'ignore',
    });
    return !result.error;
  } catch {
    return false;
  }
}

function loadX11Provider(): ForegroundProvider {
  const x11 = koffi.load('libX11.so.6');

  const ErrorHandlerProto = koffi.proto('int XErrorHandler(void *display, void *event)');
  const errorHandler = koffi.register(() => 0, koffi.pointer(ErrorHandlerProto));
  const XSetErrorHandler = x11.func('void * XSetErrorHandler(void *handler)');
  XSetErrorHandler(errorHandler);

  const XOpenDisplay = x11.func('void * XOpenDisplay(const char *displayName)');
  const XDefaultRootWindow = x11.func('unsigned long XDefaultRootWindow(void *display)');
  const XInternAtom = x11.func(
    'unsigned long XInternAtom(void *display, const char *atomName, int onlyIfExists)',
  );
  const XGetWindowProperty = x11.func(
    'int XGetWindowProperty(void *display, unsigned long w, unsigned long property, long offset, long length, int del, unsigned long reqType, _Out_ unsigned long *actualType, _Out_ int *actualFormat, _Out_ unsigned long *nItems, _Out_ unsigned long *bytesAfter, _Out_ void **prop)',
  );
  const XFree = x11.func('int XFree(void *data)');
  const XFetchName = x11.func(
    'int XFetchName(void *display, unsigned long w, _Out_ void **windowName)',
  );

  let display: unknown = null;
  let rootWindow = 0;
  let atomActiveWindow = 0;
  let atomWmName = 0;
  let atomUtf8 = 0;
  let atomPid = 0;

  function openDisplay(): boolean {
    if (display) return true;
    if (!process.env.DISPLAY) return false;
    const handle = XOpenDisplay(null);
    if (!handle) return false;
    display = handle;
    rootWindow = Number(XDefaultRootWindow(handle));
    atomActiveWindow = Number(XInternAtom(handle, '_NET_ACTIVE_WINDOW', 0));
    atomWmName = Number(XInternAtom(handle, '_NET_WM_NAME', 0));
    atomUtf8 = Number(XInternAtom(handle, 'UTF8_STRING', 0));
    atomPid = Number(XInternAtom(handle, '_NET_WM_PID', 0));
    return true;
  }

  function getProperty(
    win: number,
    property: number,
    reqType: number,
  ): { format: number; bytes: Buffer | null; nItems: number } | null {
    if (!display) return null;
    const actualType: unknown[] = [0];
    const actualFormat: unknown[] = [0];
    const nItems: unknown[] = [0];
    const bytesAfter: unknown[] = [0];
    const prop: unknown[] = [null];
    const status = XGetWindowProperty(
      display,
      win,
      property,
      0,
      1024,
      0,
      reqType,
      actualType as never,
      actualFormat as never,
      nItems as never,
      bytesAfter as never,
      prop as never,
    );
    if (status !== 0) return null;
    const format = Number(actualFormat[0]);
    const count = Number(nItems[0]);
    const ptr = prop[0];
    if (!ptr || count === 0) {
      if (ptr) XFree(ptr);
      return null;
    }
    let bytes: Buffer | null = null;
    try {
      const raw = koffi.decode(ptr as never, 'uint8', count * Math.max(1, format / 8));
      bytes = toBytes(raw);
    } catch {
      bytes = null;
    }
    XFree(ptr);
    return { format, bytes, nItems: count };
  }

  function activeWindow(): number {
    if (!display) return 0;
    const actualType: unknown[] = [0];
    const actualFormat: unknown[] = [0];
    const nItems: unknown[] = [0];
    const bytesAfter: unknown[] = [0];
    const prop: unknown[] = [null];
    const status = XGetWindowProperty(
      display,
      rootWindow,
      atomActiveWindow,
      0,
      1,
      0,
      XA_WINDOW,
      actualType as never,
      actualFormat as never,
      nItems as never,
      bytesAfter as never,
      prop as never,
    );
    if (status !== 0) return 0;
    const ptr = prop[0];
    if (!ptr) return 0;
    let win = 0;
    try {
      if (Number(actualFormat[0]) === 32) {
        const raw = koffi.decode(ptr as never, 'uint8', 8);
        const buffer = toBytes(raw);
        if (buffer) win = Number(buffer.readBigUInt64LE(0));
      }
    } catch {
      win = 0;
    } finally {
      XFree(ptr);
    }
    return win;
  }

  function windowTitle(win: number): string {
    const utf8 = getProperty(win, atomWmName, atomUtf8);
    if (utf8?.bytes) {
      const text = utf8.bytes.toString('utf8').replace(/\0+$/, '');
      if (text.trim()) return text;
    }
    if (!display) return '';
    const namePtr: unknown[] = [null];
    let title = '';
    try {
      if (XFetchName(display, win, namePtr as never) && namePtr[0]) {
        title = String(koffi.decode(namePtr[0] as never, 'str') ?? '');
      }
    } catch {
      title = '';
    } finally {
      if (namePtr[0]) XFree(namePtr[0] as never);
    }
    return title;
  }

  return {
    name: 'x11',
    getForegroundInfo(): ForegroundWindowInfo | null {
      if (!openDisplay() || !display) return null;
      const win = activeWindow();
      if (!win) return null;

      const pidProp = getProperty(win, atomPid, XA_CARDINAL);
      let pid = 0;
      if (pidProp?.bytes && pidProp.bytes.length >= 4) {
        pid = pidProp.bytes.readUInt32LE(0);
      }

      const title = windowTitle(win);
      const appPath = pid > 0 ? processPath(pid) : '';
      if (!pid && !appPath && !title) return null;

      return { pid, appPath, title };
    },
  };
}

function createHyprlandProvider(): ForegroundProvider | null {
  if (!binaryExists('hyprctl')) return null;
  return {
    name: 'wayland-hyprland',
    getForegroundInfo(): ForegroundWindowInfo | null {
      const out = runCommand('hyprctl', ['activewindow', '-j']);
      if (!out) return null;
      try {
        const data = JSON.parse(out) as {
          title?: unknown;
          class?: unknown;
          initialClass?: unknown;
          pid?: unknown;
        };
        const title = typeof data.title === 'string' ? data.title : '';
        const appId =
          typeof data.class === 'string' && data.class
            ? data.class
            : typeof data.initialClass === 'string'
              ? data.initialClass
              : '';
        const parsedPid = typeof data.pid === 'number' ? data.pid : Number(data.pid ?? 0);
        const pid = Number.isFinite(parsedPid) ? Math.max(0, Math.trunc(parsedPid)) : 0;
        if (!title && !appId && !pid) return null;
        const appPath = pid > 0 ? processPath(pid) : '';
        return { pid, appPath, title, appId };
      } catch {
        return null;
      }
    },
  };
}

function createKdeProvider(): ForegroundProvider | null {
  if (!binaryExists('kdotool')) return null;
  const env = { ...process.env, KDE_SESSION_VERSION: process.env.KDE_SESSION_VERSION || '6' };
  return {
    name: 'wayland-kde',
    getForegroundInfo(): ForegroundWindowInfo | null {
      const out = runCommand(
        'kdotool',
        ['getactivewindow', 'getwindowname', 'getwindowclassname', 'getwindowpid'],
        env,
      );
      if (!out) return null;
      const lines = out.split(/\r?\n/);
      const title = (lines[0] ?? '').trim();
      const appId = (lines[1] ?? '').trim();
      const pidRaw = (lines[2] ?? '').trim();
      const parsedPid = Number.parseInt(pidRaw, 10);
      const pid = Number.isFinite(parsedPid) && parsedPid > 0 ? parsedPid : 0;
      if (!title && !appId && !pid) return null;
      const appPath = pid > 0 ? processPath(pid) : '';
      return { pid, appPath, title, appId };
    },
  };
}

function writeIfChanged(file: string, content: string): void {
  try {
    if (fs.existsSync(file) && fs.readFileSync(file, 'utf8') === content) return;
    fs.writeFileSync(file, content, 'utf8');
  } catch (error) {
    console.warn('[linux] could not write GNOME extension file', file, error);
  }
}

function installGnomeExtension(): void {
  const dataHome = process.env.XDG_DATA_HOME || path.join(os.homedir(), '.local', 'share');
  const dir = path.join(dataHome, 'gnome-shell', 'extensions', GNOME_EXTENSION_UUID);
  try {
    fs.mkdirSync(dir, { recursive: true });
    writeIfChanged(path.join(dir, 'metadata.json'), GNOME_EXTENSION_METADATA);
    writeIfChanged(path.join(dir, 'extension.js'), GNOME_EXTENSION_JS);
  } catch (error) {
    console.warn('[linux] could not install GNOME extension', error);
    return;
  }
  const enable = spawnSync('gnome-extensions', ['enable', GNOME_EXTENSION_UUID], {
    timeout: 2000,
    stdio: 'ignore',
  });
  if (enable.error || enable.status !== 0) {
    console.warn(
      `[linux] GNOME extension ${GNOME_EXTENSION_UUID} is installed at ${dir}; log out and back in to activate it`,
    );
  }
}

function parseGVariantStringTuple(raw: string): string | null {
  const text = raw.trim();
  const start = text.indexOf("'");
  if (start === -1) return null;
  let result = '';
  for (let i = start + 1; i < text.length; i += 1) {
    const ch = text[i];
    if (ch === '\\') {
      const next = text[i + 1];
      i += 1;
      switch (next) {
        case 'n':
          result += '\n';
          break;
        case 't':
          result += '\t';
          break;
        case 'r':
          result += '\r';
          break;
        case "'":
          result += "'";
          break;
        case '\\':
          result += '\\';
          break;
        case 'u': {
          const code = Number.parseInt(text.slice(i + 1, i + 5), 16);
          if (Number.isFinite(code)) {
            result += String.fromCharCode(code);
            i += 4;
          }
          break;
        }
        default:
          if (next !== undefined) result += next;
      }
      continue;
    }
    if (ch === "'") break;
    result += ch;
  }
  return result;
}

interface DbusSource {
  label: string;
  dest: string;
  objectPath: string;
  iface: string;
}

function dbusGet(source: DbusSource): string | null {
  const out = runCommand('gdbus', [
    'call',
    '--session',
    '--dest',
    source.dest,
    '--object-path',
    source.objectPath,
    '--method',
    `${source.iface}.Get`,
  ]);
  if (out === null) return null;
  return parseGVariantStringTuple(out);
}

function createGnomeProvider(): ForegroundProvider | null {
  if (!binaryExists('gdbus')) return null;
  installGnomeExtension();

  const sources: DbusSource[] = [
    {
      label: 'wayland-gnome',
      dest: 'org.gnome.Shell',
      objectPath: '/org/myactivity/FocusedWindow',
      iface: 'org.myactivity.FocusedWindow',
    },
    {
      label: 'wayland-gnome-dbus',
      dest: 'org.gnome.Shell',
      objectPath: '/org/gnome/shell/extensions/FocusedWindow',
      iface: 'org.gnome.shell.extensions.FocusedWindow',
    },
  ];
  const chosen = sources.find((source) => dbusGet(source) !== null);
  if (!chosen) return null;

  return {
    name: chosen.label,
    getForegroundInfo(): ForegroundWindowInfo | null {
      const out = dbusGet(chosen);
      if (!out) return null;
      try {
        const data = JSON.parse(out) as {
          title?: unknown;
          wm_class?: unknown;
          wm_class_instance?: unknown;
          app_id?: unknown;
          pid?: unknown;
        };
        const title = typeof data.title === 'string' ? data.title : '';
        const firstId = [data.app_id, data.wm_class_instance, data.wm_class].find(
          (value): value is string => typeof value === 'string' && value.trim().length > 0,
        );
        const appId = firstId ? firstId.trim() : '';
        const parsedPid = typeof data.pid === 'number' ? data.pid : Number(data.pid ?? 0);
        const pid = Number.isFinite(parsedPid) ? Math.max(0, Math.trunc(parsedPid)) : 0;
        if (!title && !appId && !pid) return null;
        const appPath = pid > 0 ? processPath(pid) : '';
        return { pid, appPath, title, appId };
      } catch {
        return null;
      }
    },
  };
}

function createWaylandProvider(): ForegroundProvider | null {
  const desktop = (process.env.XDG_CURRENT_DESKTOP ?? '').toLowerCase();
  const isHyprland = Boolean(process.env.HYPRLAND_INSTANCE_SIGNATURE) || desktop.includes('hyprland');
  const isKde = desktop.includes('kde') || desktop.includes('plasma');
  const isGnome = desktop.includes('gnome');

  if (isHyprland) {
    const found = createHyprlandProvider();
    if (found) return found;
  }
  if (isKde) {
    const found = createKdeProvider();
    if (found) return found;
  }
  if (isGnome) {
    const found = createGnomeProvider();
    if (found) return found;
  }
  return null;
}

function isWaylandSession(): boolean {
  const sessionType = (process.env.XDG_SESSION_TYPE ?? '').toLowerCase();
  if (sessionType === 'wayland') return true;
  return !sessionType && Boolean(process.env.WAYLAND_DISPLAY);
}

export function initLinux(): void {
  if (process.platform !== 'linux') {
    loadError = 'unsupported-platform';
    return;
  }

  let x11: ForegroundProvider | null = null;
  let x11Error: string | null = null;
  try {
    x11 = loadX11Provider();
  } catch (error) {
    x11Error = error instanceof Error ? error.message : String(error);
  }

  let wayland: ForegroundProvider | null = null;
  if (isWaylandSession()) {
    wayland = createWaylandProvider();
    if (!wayland) {
      console.warn('[linux] No Wayland window provider is available; falling back to X11/XWayland');
    }
  }

  provider = wayland ?? x11;
  loadError = provider ? null : (x11Error ?? 'no-window-provider');
  if (provider) console.log(`[linux] active-window provider: ${provider.name}`);
}

export function getForegroundInfo(): ForegroundWindowInfo | null {
  if (!provider) return null;
  try {
    return provider.getForegroundInfo();
  } catch {
    return null;
  }
}

export function getLinuxLoadError(): string | null {
  return loadError;
}
