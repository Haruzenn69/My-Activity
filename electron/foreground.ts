import type { ForegroundWindowInfo } from './win32';
import * as linux from './linux';
import * as win32 from './win32';

export type { ForegroundWindowInfo };

export function initForeground(): void {
  if (process.platform === 'win32') win32.initWin32();
  else if (process.platform === 'linux') linux.initLinux();
}

export function getForegroundInfo(): ForegroundWindowInfo | null {
  if (process.platform === 'win32') return win32.getForegroundInfo();
  if (process.platform === 'linux') return linux.getForegroundInfo();
  return null;
}

export function getForegroundLoadError(): string | null {
  if (process.platform === 'win32') return win32.getWin32LoadError();
  if (process.platform === 'linux') return linux.getLinuxLoadError();
  return 'unsupported-platform';
}
