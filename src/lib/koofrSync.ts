import type { KoofrSettings, SyncDoc } from '../types';
import { KoofrClient, normalizeFolder, type KoofrAuthMode } from './koofr';
import { docsEqual, emptyDoc, mergeDocs, parseSyncDoc } from './merge';

export const SYNC_FILE = 'planner.json';

// One logged-in client per set of credentials, reused across syncs so we sign in once, not every few minutes.
let cached: { key: string; client: KoofrClient } | null = null;

export function resetKoofrClient() {
  cached = null;
}

function clientFor(s: KoofrSettings): KoofrClient {
  const key = `${s.email.trim()}\n${s.password.trim()}`;
  if (!cached || cached.key !== key) cached = { key, client: new KoofrClient(s.email, s.password, { mode: s.authMode }) };
  return cached.client;
}

/**
 * Download the Koofr copy, merge it with ours item by item, upload if anything changed.
 * Returns the merged document, which the caller merges back into local state.
 */
export async function syncWithKoofr(
  settings: KoofrSettings,
  local: SyncDoc,
): Promise<{ doc: SyncDoc; uploaded: boolean; authMode?: KoofrAuthMode }> {
  const client = clientFor(settings);
  const folder = normalizeFolder(settings.folder);
  const text = await client.download(`${folder}/${SYNC_FILE}`);
  const remote = text == null ? null : parseSyncDoc(text);
  const merged = mergeDocs(local, remote ?? emptyDoc());
  if (remote && docsEqual(merged, remote)) return { doc: merged, uploaded: false, authMode: client.authMode };
  if (!remote) await client.ensureFolder(folder);
  await client.upload(folder, SYNC_FILE, JSON.stringify(merged));
  return { doc: merged, uploaded: true, authMode: client.authMode };
}
