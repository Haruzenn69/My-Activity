import fs from 'node:fs';
import koffi from 'koffi';

export interface ForegroundWindowInfo {
  pid: number;
  appPath: string;
  title: string;
}

interface NativeApi {
  getForegroundInfo(): ForegroundWindowInfo | null;
}

let nativeApi: NativeApi | null = null;
let loadError: string | null = null;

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

function loadX11Api(): NativeApi {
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

export function initLinux(): void {
  if (process.platform !== 'linux') {
    loadError = 'unsupported-platform';
    return;
  }
  if ((process.env.XDG_SESSION_TYPE ?? '').toLowerCase() === 'wayland') {
    // Xlib can still see XWayland windows, but native Wayland windows stay invisible.
    console.warn('[linux] Wayland session detected; only XWayland windows can be tracked');
  }
  try {
    nativeApi = loadX11Api();
    loadError = null;
  } catch (error) {
    nativeApi = null;
    loadError = error instanceof Error ? error.message : String(error);
  }
}

export function getForegroundInfo(): ForegroundWindowInfo | null {
  if (!nativeApi) return null;
  try {
    return nativeApi.getForegroundInfo();
  } catch {
    return null;
  }
}

export function getLinuxLoadError(): string | null {
  return loadError;
}
