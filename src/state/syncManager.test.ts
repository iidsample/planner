import { beforeEach, describe, expect, it, vi } from 'vitest';
import { KoofrError } from '../lib/koofr';

const syncMock = vi.fn();
vi.mock('../lib/koofrSync', () => ({ syncWithKoofr: (...args: unknown[]) => syncMock(...args) }));
vi.mock('./calendarManager', () => ({ refreshCalendars: async () => undefined }));

const { loadSettings, settings, updateKoofr } = await import('./settings');
const { loadData, exportDoc } = await import('./data');
const { loadUi, ui } = await import('./ui');
const { syncNow } = await import('./syncManager');

loadSettings(false);
loadData(false);
loadUi(false);

const creds = { enabled: true, email: 'me@x.com', password: 'app-pass', folder: 'Planner' };

describe('sync manager safeguards', () => {
  beforeEach(() => {
    syncMock.mockReset();
    settings.set((s) => ({ ...s, koofr: { ...creds } }));
  });

  it('background syncs never try credentials that have not worked yet', async () => {
    expect(await syncNow()).toBe(false);
    expect(syncMock).not.toHaveBeenCalled();
  });

  it('a manual sync that succeeds marks the credentials as verified', async () => {
    syncMock.mockResolvedValue({ doc: exportDoc(), uploaded: false, authMode: 'basic' });
    expect(await syncNow(true)).toBe(true);
    expect(settings.get().koofr).toMatchObject({ verified: true, authMode: 'basic' });
    expect(await syncNow()).toBe(true); // background syncs now allowed
    expect(syncMock).toHaveBeenCalledTimes(2);
  });

  it('a wrong password stops background syncs', async () => {
    updateKoofr({ verified: true });
    syncMock.mockRejectedValue(new KoofrError('Koofr rejected the email or app password.', 401));
    await syncNow(true);
    expect(settings.get().koofr.verified).toBe(false);
    await syncNow();
    expect(syncMock).toHaveBeenCalledTimes(1);
  });

  it('HTTP 429 starts a cool-down that blocks even manual syncs', async () => {
    syncMock.mockRejectedValue(new KoofrError('limited', 429, 5 * 60000));
    await syncNow(true);
    const until = settings.get().koofr.cooldownUntil!;
    expect(until).toBeGreaterThan(Date.now() + 4 * 60000);
    expect(ui.get().sync.message).toMatch(/available again at/);
    await syncNow(true);
    expect(syncMock).toHaveBeenCalledTimes(1);
  });

  it('uses a 10 minute cool-down when Koofr gives no Retry-After', async () => {
    syncMock.mockRejectedValue(new KoofrError('limited', 429));
    await syncNow(true);
    const wait = settings.get().koofr.cooldownUntil! - Date.now();
    expect(wait).toBeGreaterThan(9 * 60000);
    expect(wait).toBeLessThanOrEqual(10 * 60000);
  });
});
