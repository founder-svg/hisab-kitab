// GitHub-as-database sync engine.
//
// Every sync is a safe pull -> merge -> push cycle:
//   1. download the JSON database from the configured GitHub repository
//   2. merge it with local data (newest updated_at wins, tombstones propagate)
//   3. upload the merged database back only when the cloud copy is behind
// On a SHA conflict (another device pushed in between) the cycle retries once.
import { getCloudSettings, isGithubSyncConfigured } from '../config/cloudConfig';
import { accountDbPath, githubDbService } from './githubDbService';
import { ledgerService, onLedgerChange } from './ledgerService';
import { onDriveChange } from './cloudinaryDriveService';
import { authService } from './authService';
import {
  cloudDatabasesEqual,
  hasDatabaseContent,
  mergeDatabases,
  toCloudDatabase,
} from '../utils/dbMerge';
import { storage } from '../utils/storage';

const META_KEY = 'hk_sync_meta';
const PUSH_DEBOUNCE_MS = 1500;
const RETRY_INTERVAL_MS = 45000;
const FOCUS_SYNC_COOLDOWN_MS = 30000;

const listeners = new Set();

function readMeta() {
  try {
    return JSON.parse(storage.getItem(META_KEY) || '{}') || {};
  } catch {
    return {};
  }
}

const initialMeta = readMeta();

let state = {
  configured: false,
  autoSync: true,
  status: 'disabled', // disabled | idle | syncing | synced | error | offline
  lastSyncedAt: initialMeta.lastSyncedAt || null,
  lastError: '',
  dataVersion: 0,
  pendingChanges: false,
};

let initialized = false;
let activeRun = null;
let rerunRequested = false;
let debounceTimer = null;
let retryTimer = null;
let changeCounter = 0;
let unsubLedger = null;
let unsubDrive = null;
let onlineHandler = null;
let offlineHandler = null;
let visibilityHandler = null;
let lastFocusSyncAt = 0;
let activeOwnerKey = null;

function getState() {
  return { ...state };
}

function emit() {
  listeners.forEach((listener) => {
    try {
      listener(getState());
    } catch {
      // A broken UI listener must never stop sync.
    }
  });
}

function setState(patch) {
  let changed = false;
  const next = { ...state };
  Object.keys(patch).forEach((key) => {
    if (next[key] !== patch[key]) {
      next[key] = patch[key];
      changed = true;
    }
  });
  if (!changed) return;
  state = next;
  emit();
}

function isOnline() {
  return typeof navigator === 'undefined' || navigator.onLine !== false;
}

function persistMeta(patch) {
  try {
    storage.setItem(META_KEY, JSON.stringify({ ...readMeta(), ...patch }));
  } catch {
    // Sync metadata is non-critical.
  }
}

function refreshConfig() {
  const settings = getCloudSettings();
  const configured = isGithubSyncConfigured();
  const autoSync = settings.autoSyncGithub !== false;
  const patch = { configured, autoSync };
  if (!configured) {
    patch.status = 'disabled';
    patch.lastError = '';
    patch.pendingChanges = false;
  } else if (state.status === 'disabled') {
    patch.status = 'idle';
  }
  setState(patch);
}

function currentLocalDb() {
  return {
    ...ledgerService.exportFullDatabase(),
    auth: authService.exportAuthForCloud(),
  };
}

function buildCloudPayload(cloudDb) {
  return {
    ...cloudDb,
    version: 2,
    auth: { users: cloudDb.auth?.users || [] },
    client_updated_at: new Date().toISOString(),
  };
}

function applyMergedData(mergedData) {
  ledgerService.importFullDatabase(mergedData, {
    preserveActiveBusiness: true,
    silent: true,
  });
  authService.replaceUsers(mergedData.auth?.users || []);
}

function scheduleSync(delay = PUSH_DEBOUNCE_MS) {
  if (typeof window === 'undefined' || typeof window.setTimeout !== 'function') return;
  refreshConfig();
  if (!state.configured || !state.autoSync) return;
  if (debounceTimer) window.clearTimeout(debounceTimer);
  debounceTimer = window.setTimeout(() => {
    debounceTimer = null;
    if (state.configured && state.autoSync) {
      syncNow().catch(() => {});
    }
  }, delay);
}

async function syncAuthRegistry() {
  const settings = getCloudSettings();
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const pull = await githubDbService.pullDatabase(settings);
    if (pull.error && !pull.notFound) return { ok: false, error: pull.error };

    const remoteUsers = pull.notFound ? [] : pull.data?.auth?.users || [];
    const localUsers = authService.exportAuthForCloud().users || [];
    const merged = mergeDatabases({ auth: { users: localUsers } }, { auth: { users: remoteUsers } });

    if (merged.localChanged) {
      authService.replaceUsers(merged.data.auth.users);
    }
    if (!merged.remoteChanged && !pull.notFound) {
      return { ok: true, error: '' };
    }
    const basePayload = pull.notFound || !pull.data ? {} : { ...pull.data };
    const push = await githubDbService.pushDatabase(
      { ...basePayload, version: 3, auth: { users: merged.data.auth.users } },
      { sha: pull.sha, githubDbPath: settings.githubDbPath, message: 'chore(auth): sync accounts' }
    );
    if (push.ok) return { ok: true, error: '' };
    if (push.conflict && attempt < 2) continue;
    return { ok: false, error: push.error || 'Cloud sync failed.' };
  }
  return { ok: true, error: '' };
}

async function performSync() {
  refreshConfig();
  if (!state.configured) return { ok: false, skipped: true, error: '' };
  if (!isOnline()) {
    setState({ status: 'offline' });
    return { ok: false, skipped: true, offline: true, error: 'You are offline.' };
  }

  setState({ status: 'syncing', lastError: '' });
  const counterAtStart = changeCounter;
  const ownerKey = activeOwnerKey || ledgerService.getActiveOwner();
  if (!ownerKey) {
    // Never fall back to writing ledger records into the shared auth registry file.
    setState({ status: 'idle', lastError: '' });
    return { ok: false, skipped: true, error: '' };
  }
  const baseSettings = getCloudSettings();
  const targetDbPath = accountDbPath(baseSettings.githubDbPath, ownerKey);
  const pullSettings = { ...baseSettings, githubDbPath: targetDbPath };
  let lastError = '';

  // 1) Sync auth accounts registry (password hashes only)
  const authRes = await syncAuthRegistry();
  if (!authRes.ok) {
    lastError = authRes.error || 'Cloud sync failed.';
  }

  // 2) Sync ONLY this account's isolated ledger file
  for (let attempt = 0; attempt < 3 && !lastError; attempt += 1) {
    const pull = await githubDbService.pullDatabase(pullSettings);
    if (pull.error && !pull.notFound) {
      lastError = pull.error;
      break;
    }

    const remote = pull.notFound ? null : pull.data;
    const localDb = ledgerService.exportFullDatabase();
    const merged = mergeDatabases(localDb, remote);

    if (merged.localChanged) {
      ledgerService.importFullDatabase(merged.data, {
        preserveActiveBusiness: true,
        silent: true,
      });
      setState({ dataVersion: state.dataVersion + 1 });
    }

    const cloudDb = toCloudDatabase(merged.data);
    // Keep auth registry out of per-account ledger files
    delete cloudDb.auth;
    const remoteLedger = remote ? { ...remote, auth: { users: [] } } : null;
    const needsPush = !remote || !cloudDatabasesEqual({ ...cloudDb, auth: { users: [] } }, remoteLedger);
    if (!needsPush) {
      lastError = '';
      break;
    }

    const push = await githubDbService.pushDatabase(
      { ...cloudDb, version: 3, owner_key: ownerKey || '', client_updated_at: new Date().toISOString() },
      {
        sha: pull.sha,
        githubDbPath: targetDbPath,
        message: 'chore(db): sync account ledger',
      }
    );
    if (push.ok) {
      lastError = '';
      break;
    }
    if (push.conflict && attempt < 2) {
      continue;
    }
    lastError = push.error || 'Cloud sync failed.';
    break;
  }

  if (lastError) {
    setState({
      status: isOnline() ? 'error' : 'offline',
      lastError,
      pendingChanges: changeCounter !== counterAtStart || state.pendingChanges,
    });
    return { ok: false, error: lastError };
  }

  const now = new Date().toISOString();
  persistMeta({ lastSyncedAt: now });
  const changedDuringSync = changeCounter !== counterAtStart;
  setState({
    status: 'synced',
    lastSyncedAt: now,
    lastError: '',
    pendingChanges: changedDuringSync,
  });
  if (changedDuringSync && state.autoSync) scheduleSync(600);
  return { ok: true, error: '' };
}

async function syncNow() {
  refreshConfig();
  if (!state.configured) return { ok: false, skipped: true, error: '' };
  if (activeRun) {
    rerunRequested = true;
    return activeRun;
  }
  activeRun = performSync().finally(() => {
    activeRun = null;
  });
  const result = await activeRun;
  if (rerunRequested) {
    rerunRequested = false;
    if (state.configured && state.autoSync) scheduleSync(500);
  }
  return result;
}

/**
 * Download + merge the cloud database WITHOUT pushing. Used on the login
 * screen (new device) before an account exists locally.
 */
async function pullOnly() {
  refreshConfig();
  if (!state.configured) {
    return { ok: false, error: 'Cloud sync is not configured.' };
  }
  if (!isOnline()) {
    return { ok: false, error: 'You are offline. Connect to the internet and try again.' };
  }

  setState({ status: 'syncing', lastError: '' });
  const pull = await githubDbService.pullDatabase();
  if (pull.error && !pull.notFound) {
    setState({
      status: isOnline() ? 'error' : 'offline',
      lastError: pull.error,
    });
    return { ok: false, error: pull.error };
  }
  if (pull.notFound || !pull.data) {
    setState({ status: 'idle', lastError: '' });
    return { ok: true, found: false, localChanged: false, hasUsers: authService.hasAnyUser() };
  }

  const merged = mergeDatabases(currentLocalDb(), pull.data);
  if (merged.localChanged) {
    applyMergedData(merged.data);
    setState({ dataVersion: state.dataVersion + 1 });
  }
  const now = new Date().toISOString();
  persistMeta({ lastSyncedAt: now });
  setState({ status: 'synced', lastSyncedAt: now, lastError: '' });
  return {
    ok: true,
    found: true,
    localChanged: merged.localChanged,
    hasUsers: authService.hasAnyUser(),
    hasContent: hasDatabaseContent(pull.data),
  };
}

function handleLocalDataChange() {
  changeCounter += 1;
  if (!state.configured) return;
  setState({ pendingChanges: true });
  if (state.autoSync) scheduleSync(PUSH_DEBOUNCE_MS);
}

function initSync(ownerKey = null) {
  activeOwnerKey = ownerKey || ledgerService.getActiveOwner() || null;
  refreshConfig();
  if (typeof window === 'undefined') return;
  if (!initialized) {
    initialized = true;
    unsubLedger = onLedgerChange(handleLocalDataChange);
    unsubDrive = onDriveChange(handleLocalDataChange);
    onlineHandler = () => {
      if (!state.configured) return;
      setState({ status: state.lastSyncedAt ? 'synced' : 'idle' });
      if (state.autoSync) scheduleSync(300);
    };
    offlineHandler = () => {
      if (state.configured) setState({ status: 'offline' });
    };
    visibilityHandler = () => {
      if (document.visibilityState !== 'visible') return;
      if (!state.configured || !state.autoSync || !isOnline()) return;
      const now = Date.now();
      if (now - lastFocusSyncAt < FOCUS_SYNC_COOLDOWN_MS) return;
      lastFocusSyncAt = now;
      scheduleSync(300);
    };
    window.addEventListener('online', onlineHandler);
    window.addEventListener('offline', offlineHandler);
    document.addEventListener('visibilitychange', visibilityHandler);
    retryTimer = window.setInterval(() => {
      if (
        state.configured &&
        state.autoSync &&
        isOnline() &&
        (state.pendingChanges || state.lastError)
      ) {
        syncNow().catch(() => {});
      }
    }, RETRY_INTERVAL_MS);
  }
  if (state.configured && state.autoSync) scheduleSync(150);
}

function stopSync() {
  if (typeof window !== 'undefined') {
    if (debounceTimer) window.clearTimeout(debounceTimer);
    if (retryTimer) window.clearInterval(retryTimer);
    if (onlineHandler) window.removeEventListener('online', onlineHandler);
    if (offlineHandler) window.removeEventListener('offline', offlineHandler);
    if (visibilityHandler) document.removeEventListener('visibilitychange', visibilityHandler);
  }
  debounceTimer = null;
  retryTimer = null;
  onlineHandler = null;
  offlineHandler = null;
  visibilityHandler = null;
  if (unsubLedger) unsubLedger();
  if (unsubDrive) unsubDrive();
  unsubLedger = null;
  unsubDrive = null;
  initialized = false;
  rerunRequested = false;
  activeOwnerKey = null;
}

function onSettingsChanged() {
  refreshConfig();
  if (state.configured && state.autoSync) scheduleSync(100);
}

function subscribe(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export const syncService = {
  getState,
  subscribe,
  initSync,
  stopSync,
  syncNow,
  pullOnly,
  onSettingsChanged,
  scheduleSync,
};
