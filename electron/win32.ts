import koffi from 'koffi';

export interface ForegroundWindowInfo {
  pid: number;
  appPath: string;
  title: string;
  appId?: string;
}

interface NativeApi {
  getForegroundInfo(): ForegroundWindowInfo | null;
}

let nativeApi: NativeApi | null = null;
let loadError: string | null = null;

function decodeUtf16(buffer: Uint16Array, length: number): string {
  const end = Math.max(0, Math.min(length, buffer.length));
  if (end === 0) return '';
  let result = '';
  const chunk = 512;
  for (let offset = 0; offset < end; offset += chunk) {
    const slice = buffer.subarray(offset, Math.min(end, offset + chunk));
    result += String.fromCharCode.apply(null, slice as unknown as number[]);
  }
  return result;
}

function loadNativeApi(): NativeApi {
  const user32 = koffi.load('user32.dll');
  const kernel32 = koffi.load('kernel32.dll');

  const GetForegroundWindow = user32.func('void * __stdcall GetForegroundWindow()');
  const GetWindowThreadProcessId = user32.func(
    'uint32_t __stdcall GetWindowThreadProcessId(void *hwnd, _Out_ uint32_t *pid)',
  );
  const GetWindowTextW = user32.func(
    'int __stdcall GetWindowTextW(void *hwnd, _Out_ uint16_t *buffer, int maxCount)',
  );
  const OpenProcess = kernel32.func(
    'void * __stdcall OpenProcess(uint32_t access, int inheritHandle, uint32_t processId)',
  );
  const QueryFullProcessImageNameW = kernel32.func(
    'int __stdcall QueryFullProcessImageNameW(void *handle, uint32_t flags, _Out_ uint16_t *buffer, _Inout_ uint32_t *size)',
  );
  const CloseHandle = kernel32.func('int __stdcall CloseHandle(void *handle)');

  const PROCESS_QUERY_LIMITED_INFORMATION = 0x1000;
  const titleBuffer = new Uint16Array(1024);
  const pathBuffer = new Uint16Array(2048);
  const processId = new Uint32Array(1);

  return {
    getForegroundInfo(): ForegroundWindowInfo | null {
      const hwnd = GetForegroundWindow();
      if (!hwnd) return null;

      processId[0] = 0;
      GetWindowThreadProcessId(hwnd, processId);
      const pid = processId[0];
      if (!pid) return null;

      const titleLength = GetWindowTextW(hwnd, titleBuffer, titleBuffer.length);
      const title = titleLength > 0 ? decodeUtf16(titleBuffer, titleLength) : '';

      let appPath = '';
      const handle = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, 0, pid);
      if (handle) {
        try {
          const size = new Uint32Array(1);
          size[0] = pathBuffer.length;
          if (QueryFullProcessImageNameW(handle, 0, pathBuffer, size) && size[0] > 0) {
            appPath = decodeUtf16(pathBuffer, size[0]);
          }
        } finally {
          CloseHandle(handle);
        }
      }

      return { pid, appPath, title };
    },
  };
}

export function initWin32(): void {
  if (process.platform !== 'win32') {
    loadError = 'unsupported-platform';
    return;
  }
  try {
    nativeApi = loadNativeApi();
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

export function getWin32LoadError(): string | null {
  return loadError;
}
