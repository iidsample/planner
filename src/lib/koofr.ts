import { apiRequest, type HttpResponse } from './platform';

/**
 * Minimal Koofr REST client (https://app.koofr.net), modelled on koofr/go-koofrclient.
 * Authenticates with the account email + an app password from Koofr's settings.
 */
export class KoofrError extends Error {
  status?: number;
  /** For HTTP 429: how long Koofr asked us to wait, if it said. */
  retryAfterMs?: number;
  constructor(message: string, status?: number, retryAfterMs?: number) {
    super(message);
    this.status = status;
    this.retryAfterMs = retryAfterMs;
  }
}

export type KoofrAuthMode = 'basic' | 'token';

export interface KoofrFileInfo {
  name: string;
  type: string;
  modified: number;
  size: number;
}

const BASE = 'https://app.koofr.net';
const RATE_LIMITED = 'Koofr is limiting sign-in attempts. Wait a few minutes, check the app password, then press Sync now.';
const REJECTED = 'Koofr rejected the email or app password.';

function rateLimited(r: HttpResponse): KoofrError {
  const h = r.headers['retry-after'];
  let ms: number | undefined;
  if (h && /^\d+$/.test(h.trim())) ms = parseInt(h, 10) * 1000;
  else if (h && !isNaN(Date.parse(h))) ms = Math.max(0, Date.parse(h) - Date.now());
  return new KoofrError(RATE_LIMITED, 429, ms);
}

function base64Utf8(s: string): string {
  let bin = '';
  new TextEncoder().encode(s).forEach((b) => (bin += String.fromCharCode(b)));
  return btoa(bin);
}

const enc = encodeURIComponent;

export function normalizeFolder(folder: string): string {
  const parts = folder.split('/').map((p) => p.trim()).filter(Boolean);
  return '/' + (parts.length ? parts.join('/') : 'Planner');
}

export class KoofrClient {
  private auth?: string;
  private mountId?: string;
  private email: string;
  private password: string;
  private base: string;
  private mode?: KoofrAuthMode;

  /** `mode`: the login method that worked before; skips trying the other one (each failed try counts against Koofr's limit). */
  constructor(email: string, password: string, opts: { mode?: KoofrAuthMode; base?: string } = {}) {
    this.email = email.trim();
    this.password = password.trim();
    this.base = opts.base ?? BASE;
    this.mode = opts.mode;
  }

  get authMode(): KoofrAuthMode | undefined {
    return this.mode;
  }

  private async send(method: string, path: string, headers: Record<string, string> = {}, body?: string, auth = true): Promise<HttpResponse> {
    const h: Record<string, string> = { Accept: 'application/json', ...headers };
    if (auth) h.Authorization = await this.authorization();
    try {
      return await apiRequest({ url: this.base + path, method, headers: h, body });
    } catch (e) {
      throw new KoofrError(`Couldn't reach Koofr (${(e as Error).message}). Check your connection.`);
    }
  }

  private check(r: HttpResponse, what: string) {
    if (r.status >= 200 && r.status < 300) return;
    if (r.status === 401 || r.status === 403) {
      this.auth = undefined;
      throw new KoofrError(REJECTED, r.status);
    }
    if (r.status === 429) throw rateLimited(r);
    throw new KoofrError(`Koofr error while ${what} (HTTP ${r.status}).`, r.status);
  }

  private pickMount(body: string) {
    try {
      const mounts: { id: string; isPrimary?: boolean }[] = JSON.parse(body).mounts ?? [];
      const m = mounts.find((x) => x.isPrimary) ?? mounts[0];
      if (m) this.mountId = m.id;
    } catch {
      /* handled by caller */
    }
  }

  /**
   * Logs in once per client. Tries HTTP Basic with the app password (as rclone does) and falls back to
   * Koofr's token login only if no method is known yet. Stops at once on HTTP 429.
   */
  async authorization(): Promise<string> {
    if (this.auth) return this.auth;
    if (!this.email || !this.password) throw new KoofrError('Enter your Koofr email and app password in Settings.');
    const reach = async (req: Parameters<typeof apiRequest>[0]) => {
      try {
        return await apiRequest(req);
      } catch (e) {
        throw new KoofrError(`Couldn't reach Koofr (${(e as Error).message}). Check your connection.`);
      }
    };

    if (this.mode !== 'token') {
      const basic = 'Basic ' + base64Utf8(`${this.email}:${this.password}`);
      const probe = await reach({ url: `${this.base}/api/v2/mounts`, method: 'GET', headers: { Accept: 'application/json', Authorization: basic } });
      if (probe.status === 200) {
        this.auth = basic;
        this.mode = 'basic';
        this.pickMount(probe.body);
        return basic;
      }
      if (probe.status === 429) throw rateLimited(probe);
      if (probe.status !== 401 && probe.status !== 403) throw new KoofrError(`Koofr returned HTTP ${probe.status}.`, probe.status);
      if (this.mode === 'basic') throw new KoofrError(REJECTED, probe.status); // worked before: the password changed, don't try more
    }

    const t = await reach({
      url: `${this.base}/token`,
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ email: this.email, password: this.password }),
    });
    if (t.status === 429) throw rateLimited(t);
    if (t.status !== 200) throw new KoofrError(REJECTED, t.status);
    let token = t.headers['x-koofr-token'];
    if (!token) {
      try {
        const j = JSON.parse(t.body);
        token = j.token ?? j.Token;
      } catch {
        /* no body token */
      }
    }
    if (!token) throw new KoofrError('Koofr signed you in but returned no token.');
    this.auth = `Token token=${token}`;
    this.mode = 'token';
    return this.auth;
  }

  async mount(): Promise<string> {
    if (!this.mountId) await this.authorization();
    if (!this.mountId) {
      const r = await this.send('GET', '/api/v2/mounts');
      this.check(r, 'listing storage');
      this.pickMount(r.body);
    }
    if (!this.mountId) throw new KoofrError('No Koofr storage found on this account.');
    return this.mountId;
  }

  async info(path: string): Promise<KoofrFileInfo | null> {
    const id = await this.mount();
    const r = await this.send('GET', `/api/v2/mounts/${id}/files/info?path=${enc(path)}`);
    if (r.status === 404) return null;
    this.check(r, 'reading file info');
    return JSON.parse(r.body);
  }

  async download(path: string): Promise<string | null> {
    const id = await this.mount();
    const r = await this.send('GET', `/content/api/v2/mounts/${id}/files/get?path=${enc(path)}`);
    if (r.status === 404) return null;
    this.check(r, 'downloading');
    return r.body;
  }

  async ensureFolder(path: string): Promise<void> {
    const id = await this.mount();
    let parent = '';
    for (const name of path.split('/').filter(Boolean)) {
      const current = `${parent}/${name}`;
      const existing = await this.info(current);
      if (!existing) {
        const r = await this.send(
          'POST',
          `/api/v2/mounts/${id}/files/folder?path=${enc(parent || '/')}`,
          { 'Content-Type': 'application/json' },
          JSON.stringify({ name }),
        );
        if (r.status !== 409) this.check(r, `creating folder ${current}`);
      } else if (existing.type !== 'dir') {
        throw new KoofrError(`${current} exists in Koofr but is a file, not a folder.`);
      }
      parent = current;
    }
  }

  async remove(path: string): Promise<void> {
    const id = await this.mount();
    const r = await this.send('DELETE', `/api/v2/mounts/${id}/files/remove?path=${enc(path)}`);
    if (r.status !== 404) this.check(r, 'deleting');
  }

  async upload(dir: string, filename: string, content: string): Promise<KoofrFileInfo> {
    const id = await this.mount();
    const boundary = '----PlannerSync' + Math.random().toString(36).slice(2);
    const body =
      `--${boundary}\r\n` +
      `Content-Disposition: form-data; name="file"; filename="${filename}"\r\n` +
      `Content-Type: application/json\r\n\r\n` +
      content +
      `\r\n--${boundary}--\r\n`;
    const q = `path=${enc(dir)}&filename=${enc(filename)}&info=true&overwrite=true`;
    const r = await this.send('POST', `/content/api/v2/mounts/${id}/files/put?${q}`, { 'Content-Type': `multipart/form-data; boundary=${boundary}` }, body);
    this.check(r, 'uploading');
    let info: KoofrFileInfo | null = null;
    try {
      info = JSON.parse(r.body);
    } catch {
      /* some responses have no body */
    }
    if (info?.name && info.name !== filename) {
      await this.remove(`${dir}/${info.name}`).catch(() => undefined);
      throw new KoofrError(`Koofr saved the upload as "${info.name}" instead of replacing ${filename}.`);
    }
    return info ?? { name: filename, type: 'file', modified: Date.now(), size: content.length };
  }
}
