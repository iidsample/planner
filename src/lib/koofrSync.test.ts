import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { HttpRequest, HttpResponse } from './platform';
import type { SyncDoc, Task } from '../types';
import { emptyDoc } from './merge';

/** In-memory stand-in for the Koofr REST API, following koofr/go-koofrclient. */
class FakeKoofr {
  files = new Map<string, string>();
  dirs = new Set<string>(['/']);
  basicWorks = true;
  /** When set, every request gets HTTP 429 with this Retry-After header. */
  rateLimit: string | null = null;
  log: string[] = [];
  refused = 0;

  handle(req: HttpRequest): HttpResponse {
    const url = new URL(req.url);
    const method = req.method ?? 'GET';
    const path = url.searchParams.get('path') ?? '';
    this.log.push(`${method} ${url.pathname}`);
    const json = (status: number, body: unknown = {}): HttpResponse => ({ status, headers: {}, body: JSON.stringify(body) });
    const auth = req.headers?.Authorization ?? '';
    if (this.rateLimit !== null) return { status: 429, headers: { 'retry-after': this.rateLimit }, body: '' };

    if (url.pathname === '/token' && method === 'POST') {
      const { email, password } = JSON.parse(req.body!);
      return email === 'me@x.com' && password === 'app-pass' ? json(200, { token: 'tok123' }) : { status: 401, headers: {}, body: '' };
    }
    const okAuth = (this.basicWorks && auth === 'Basic ' + btoa('me@x.com:app-pass')) || auth === 'Token token=tok123';
    if (!okAuth) {
      this.refused++;
      return { status: 401, headers: {}, body: '' };
    }

    if (url.pathname === '/api/v2/mounts') return json(200, { mounts: [{ id: 'other', isPrimary: false }, { id: 'm1', isPrimary: true }] });
    if (url.pathname === '/api/v2/mounts/m1/files/info') {
      if (this.dirs.has(path)) return json(200, { name: path.split('/').pop(), type: 'dir', modified: 0, size: 0 });
      if (this.files.has(path)) return json(200, { name: path.split('/').pop(), type: 'file', modified: 0, size: 1 });
      return json(404, { error: 'not found' });
    }
    if (url.pathname === '/api/v2/mounts/m1/files/folder' && method === 'POST') {
      const name = JSON.parse(req.body!).name;
      if (!this.dirs.has(path)) return json(404);
      this.dirs.add((path === '/' ? '' : path) + '/' + name);
      return json(200);
    }
    if (url.pathname === '/content/api/v2/mounts/m1/files/get') {
      return this.files.has(path) ? { status: 200, headers: {}, body: this.files.get(path)! } : json(404);
    }
    if (url.pathname === '/content/api/v2/mounts/m1/files/put' && method === 'POST') {
      const filename = url.searchParams.get('filename')!;
      if (!this.dirs.has(path)) return json(404);
      expect(url.searchParams.get('overwrite')).toBe('true');
      const boundary = /boundary=(.+)$/.exec(req.headers!['Content-Type'])![1];
      const part = req.body!.split(`--${boundary}`)[1];
      expect(part).toContain('name="file"');
      const content = part.slice(part.indexOf('\r\n\r\n') + 4, part.lastIndexOf('\r\n'));
      this.files.set(`${path}/${filename}`, content);
      return json(200, { name: filename, type: 'file', modified: Date.now(), size: content.length });
    }
    return json(404);
  }
}

const server = new FakeKoofr();
vi.mock('./platform', () => ({ apiRequest: async (req: HttpRequest) => server.handle(req) }));

const { syncWithKoofr, resetKoofrClient } = await import('./koofrSync');

const settings = { enabled: true, email: 'me@x.com', password: 'app-pass', folder: 'Planner' };
const task = (id: string, updatedAt: number, extra: Partial<Task> = {}): Task => ({
  id, title: id, notes: '', date: '2026-12-17', time: '09:00', duration: 30, due: null, done: false, color: 'blue', createdAt: 1, updatedAt, ...extra,
});
const doc = (tasks: Task[]): SyncDoc => ({ ...emptyDoc(), tasks });

describe('syncWithKoofr (against a fake Koofr)', () => {
  beforeEach(() => {
    server.files.clear();
    server.dirs = new Set(['/']);
    server.basicWorks = true;
    server.rateLimit = null;
    server.log = [];
    server.refused = 0;
    resetKoofrClient();
  });

  it('creates the folder and file on first sync, then two devices converge', async () => {
    const mac = await syncWithKoofr(settings, doc([task('mac-task', 10)]));
    expect(mac.uploaded).toBe(true);
    expect(server.dirs.has('/Planner')).toBe(true);
    expect(JSON.parse(server.files.get('/Planner/planner.json')!).tasks).toHaveLength(1);

    const phone = await syncWithKoofr(settings, doc([task('phone-task', 20)]));
    expect(phone.doc.tasks.map((t) => t.id).sort()).toEqual(['mac-task', 'phone-task']);

    const macAgain = await syncWithKoofr(settings, mac.doc);
    expect(macAgain.doc.tasks.map((t) => t.id).sort()).toEqual(['mac-task', 'phone-task']);
    expect(macAgain.uploaded).toBe(false); // nothing new from the Mac
  });

  it('propagates edits and deletes by newest update', async () => {
    const t0 = Date.now();
    await syncWithKoofr(settings, doc([task('a', t0, { title: 'old' }), task('b', t0)]));
    await syncWithKoofr(settings, doc([task('a', t0 + 30, { title: 'new' }), task('b', t0 + 40, { deleted: true })]));
    const result = await syncWithKoofr(settings, doc([task('a', t0, { title: 'old' }), task('b', t0)]));
    const byId = Object.fromEntries(result.doc.tasks.map((t) => [t.id, t]));
    expect(byId.a.title).toBe('new');
    expect(byId.b.deleted).toBe(true);
  });

  it('falls back to token login when Basic auth is refused', async () => {
    server.basicWorks = false;
    await syncWithKoofr(settings, doc([task('a', 1)]));
    expect(server.log).toContain('POST /token');
    expect(server.files.has('/Planner/planner.json')).toBe(true);
  });

  it('reports a wrong password clearly', async () => {
    await expect(syncWithKoofr({ ...settings, password: 'nope' }, doc([]))).rejects.toThrow(/rejected the email or app password/);
  });

  it('refuses to overwrite a file that is not a Planner file', async () => {
    server.dirs.add('/Planner');
    server.files.set('/Planner/planner.json', '{"something":"else"}');
    await expect(syncWithKoofr(settings, doc([task('a', 1)]))).rejects.toThrow(/not a Planner file/);
    expect(server.files.get('/Planner/planner.json')).toBe('{"something":"else"}');
  });

  it('handles nested folders', async () => {
    await syncWithKoofr({ ...settings, folder: 'Apps/Planner/' }, doc([task('a', 1)]));
    expect(server.files.has('/Apps/Planner/planner.json')).toBe(true);
  });

  it('signs in once and reuses the login for later syncs', async () => {
    const first = await syncWithKoofr(settings, doc([task('a', 1)]));
    await syncWithKoofr(settings, first.doc);
    await syncWithKoofr(settings, first.doc);
    expect(server.log.filter((l) => l === 'GET /api/v2/mounts')).toHaveLength(1);
    expect(first.authMode).toBe('basic');
  });

  it('uses the remembered login method without trying the other one', async () => {
    server.basicWorks = false;
    const r = await syncWithKoofr({ ...settings, authMode: 'token' }, doc([task('a', 1)]));
    expect(server.log[0]).toBe('POST /token');
    expect(server.refused).toBe(0); // no failed Basic attempt first
    expect(r.authMode).toBe('token');
  });

  it('does not fall back to token login when Basic worked before and is now refused', async () => {
    await expect(syncWithKoofr({ ...settings, password: 'changed', authMode: 'basic' }, doc([]))).rejects.toThrow(/rejected/);
    expect(server.log).toEqual(['GET /api/v2/mounts']);
  });

  it('stops at once on HTTP 429 and passes on Retry-After', async () => {
    server.rateLimit = '120';
    const err = await syncWithKoofr(settings, doc([])).catch((e) => e);
    expect(err.status).toBe(429);
    expect(err.retryAfterMs).toBe(120000);
    expect(server.log).toHaveLength(1); // no second login attempt
  });
});
