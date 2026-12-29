import { dateSortValue } from './format';

// Collections stored inside the single JSON database file on GitHub.
export const DB_COLLECTIONS = [
  'businesses',
  'parties',
  'transactions',
  'cashbook',
  'bills',
  'drive_files',
];

function recordTimestamp(record) {
  if (!record) return 0;
  return Math.max(
    dateSortValue(record.updated_at),
    dateSortValue(record.created_at),
    dateSortValue(record.deleted_at)
  );
}

function stableValue(value) {
  if (Array.isArray(value)) return value.map(stableValue);
  if (value && typeof value === 'object') {
    const out = {};
    Object.keys(value)
      .sort()
      .forEach((key) => {
        if (value[key] !== undefined) out[key] = stableValue(value[key]);
      });
    return out;
  }
  return value;
}

function stableStringify(value) {
  return JSON.stringify(stableValue(value));
}

function mergeByKey(localList, remoteList, keyFn) {
  const localMap = new Map();
  (localList || []).forEach((item) => {
    if (!item) return;
    const key = keyFn(item);
    if (key) localMap.set(key, item);
  });
  const remoteMap = new Map();
  (remoteList || []).forEach((item) => {
    if (!item) return;
    const key = keyFn(item);
    if (key) remoteMap.set(key, item);
  });

  const keys = [];
  const seen = new Set();
  [...localMap.keys(), ...remoteMap.keys()].forEach((key) => {
    if (!seen.has(key)) {
      seen.add(key);
      keys.push(key);
    }
  });

  return keys.map((key) => {
    const local = localMap.get(key);
    const remote = remoteMap.get(key);
    if (!local) return remote;
    if (!remote) return local;
    const localTs = recordTimestamp(local);
    const remoteTs = recordTimestamp(remote);
    // Newer edit wins. On a tie keep the local copy so device-only fields
    // (like locally cached file data) are never replaced by an empty remote one.
    if (remoteTs > localTs) return remote;
    return local;
  });
}

function listsEqual(a, b, keyFn) {
  const left = [...(a || [])].sort((x, y) =>
    String(keyFn(x) || '').localeCompare(String(keyFn(y) || ''))
  );
  const right = [...(b || [])].sort((x, y) =>
    String(keyFn(x) || '').localeCompare(String(keyFn(y) || ''))
  );
  if (left.length !== right.length) return false;
  for (let i = 0; i < left.length; i += 1) {
    if (stableStringify(left[i]) !== stableStringify(right[i])) return false;
  }
  return true;
}

const byId = (record) => (record && record.id != null ? String(record.id) : '');
const byEmail = (user) => String(user?.email || user?.id || '').trim().toLowerCase();

export function normalizeDatabase(raw) {
  const src = raw && typeof raw === 'object' ? raw : {};
  const out = { version: 2 };
  DB_COLLECTIONS.forEach((name) => {
    out[name] = Array.isArray(src[name]) ? src[name] : [];
  });
  out.auth = {
    users: Array.isArray(src.auth?.users) ? src.auth.users : [],
  };
  return out;
}

/**
 * Merge the local database with the copy stored on GitHub.
 *
 * - Records are matched by id (users by email) and the newest `updated_at`
 *   wins, so edits and soft-deletions (is_deleted / is_archived tombstones)
 *   propagate across devices instead of being lost.
 * - Returns flags telling the caller whether local storage and/or the cloud
 *   copy need to be rewritten.
 */
export function mergeDatabases(localRaw, remoteRaw) {
  const local = normalizeDatabase(localRaw);
  const remote = normalizeDatabase(remoteRaw);
  const remoteProvided = Boolean(remoteRaw && typeof remoteRaw === 'object');

  const data = normalizeDatabase(null);
  DB_COLLECTIONS.forEach((name) => {
    data[name] = mergeByKey(local[name], remote[name], byId);
  });
  data.auth.users = mergeByKey(local.auth.users, remote.auth.users, byEmail);

  let localChanged = false;
  let remoteChanged = false;
  DB_COLLECTIONS.forEach((name) => {
    if (!listsEqual(local[name], data[name], byId)) localChanged = true;
    if (!listsEqual(remote[name], data[name], byId)) remoteChanged = true;
  });
  if (!listsEqual(local.auth.users, data.auth.users, byEmail)) localChanged = true;
  if (!listsEqual(remote.auth.users, data.auth.users, byEmail)) remoteChanged = true;
  if (!remoteProvided) remoteChanged = true;

  return { data, localChanged, remoteChanged, remoteProvided };
}

export function hasDatabaseContent(raw) {
  const db = normalizeDatabase(raw);
  return (
    db.auth.users.length > 0 ||
    DB_COLLECTIONS.some((name) => db[name].length > 0)
  );
}
