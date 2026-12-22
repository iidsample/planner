import { Capacitor, CapacitorHttp } from '@capacitor/core';

export interface HttpRequest {
  url: string;
  method?: string;
  headers?: Record<string, string>;
  body?: string;
}

export interface HttpResponse {
  status: number;
  headers: Record<string, string>;
  body: string;
}

declare global {
  interface Window {
    /** Provided by the desktop shell: the native Mac app (WebKit) or the Electron dev shell. */
    plannerNative?: {
      platform: 'webkit' | 'electron';
      os: string;
      http(req: HttpRequest): Promise<HttpResponse>;
      storage?: { get(key: string): string | null; set(key: string, value: string): void };
      saveFile?(name: string, content: string): Promise<boolean>;
      startWindowDrag?(): void;
      zoomWindow?(): void;
      /** Mac app: match the window (dialogs, scrollbars) to the chosen appearance. */
      setAppearance?(appearance: 'system' | 'light' | 'dark'): void;
    };
  }
}

export const isDesktop = typeof window !== 'undefined' && !!window.plannerNative;
export const isNativeMobile = Capacitor.isNativePlatform();
export const platformName: string = isDesktop ? 'desktop' : isNativeMobile ? Capacitor.getPlatform() : 'web';

async function browserFetch(req: HttpRequest): Promise<HttpResponse> {
  const res = await fetch(req.url, {
    method: req.method ?? 'GET',
    headers: req.headers,
    body: req.body,
    cache: 'no-store',
  });
  const headers: Record<string, string> = {};
  res.headers.forEach((v, k) => (headers[k.toLowerCase()] = v));
  return { status: res.status, headers, body: await res.text() };
}

/**
 * Requests to APIs that allow cross-origin calls (Koofr).
 * Electron routes through the main process because its pages load from file://.
 */
export async function apiRequest(req: HttpRequest): Promise<HttpResponse> {
  if (isDesktop) return window.plannerNative!.http(req);
  return browserFetch(req);
}

/** True when this build can read Google's iCal feeds (they don't allow browser access). */
export function canFetchFeeds(proxy: string): boolean {
  return isDesktop || isNativeMobile || proxy.trim().length > 0;
}

export async function feedGet(url: string, proxy: string): Promise<HttpResponse> {
  if (isDesktop) return window.plannerNative!.http({ url, method: 'GET' });
  if (isNativeMobile) {
    const r = await CapacitorHttp.get({ url, responseType: 'text' });
    const headers: Record<string, string> = {};
    for (const [k, v] of Object.entries(r.headers ?? {})) headers[k.toLowerCase()] = String(v);
    return { status: r.status, headers, body: typeof r.data === 'string' ? r.data : JSON.stringify(r.data) };
  }
  const p = proxy.trim();
  const target = p ? (p.includes('{url}') ? p.replace('{url}', encodeURIComponent(url)) : p + encodeURIComponent(url)) : url;
  return browserFetch({ url: target });
}
