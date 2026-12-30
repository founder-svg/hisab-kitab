import { createClient } from '@supabase/supabase-js';
import { storage } from '../utils/storage';

const SETTINGS_KEY = 'hisab_kitab_cloud_settings';
let cachedSupabase = null;
let cachedSupabaseKey = '';

export function getCloudSettings() {
  let saved = {};
  try {
    saved = JSON.parse(storage.getItem(SETTINGS_KEY) || '{}');
  } catch {
    saved = {};
  }

  const env = import.meta.env || {};

  return {
    supabaseUrl: saved.supabaseUrl || env.VITE_SUPABASE_URL || '',
    supabaseAnonKey: saved.supabaseAnonKey || env.VITE_SUPABASE_ANON_KEY || '',
    cloudinaryCloudName: saved.cloudinaryCloudName || env.VITE_CLOUDINARY_CLOUD_NAME || '',
    cloudinaryUploadPreset: saved.cloudinaryUploadPreset || env.VITE_CLOUDINARY_UPLOAD_PRESET || '',
    githubOwner: saved.githubOwner || env.VITE_GITHUB_OWNER || 'founder-svg',
    // The database lives in its own (recommended: PRIVATE) repository so
    // financial records never land in the public GitHub Pages website repo.
    githubRepo:
      saved.githubRepo ||
      env.VITE_GITHUB_DATA_REPO ||
      env.VITE_GITHUB_REPO ||
      'hisab-kitab-data',
    githubBranch: saved.githubBranch || env.VITE_GITHUB_BRANCH || 'main',
    githubToken: saved.githubToken || '',
    githubDbPath:
      saved.githubDbPath || env.VITE_GITHUB_DATA_PATH || 'data/hisab-kitab-db.json',
    autoSyncGithub:
      saved.autoSyncGithub !== undefined ? Boolean(saved.autoSyncGithub) : true,
  };
}

const TRIM_KEYS = [
  'supabaseUrl',
  'supabaseAnonKey',
  'cloudinaryCloudName',
  'cloudinaryUploadPreset',
  'githubOwner',
  'githubRepo',
  'githubBranch',
  'githubToken',
  'githubDbPath',
];

export function saveCloudSettings(partial) {
  const current = getCloudSettings();
  const next = { ...current, ...partial };
  TRIM_KEYS.forEach((key) => {
    if (typeof next[key] === 'string') next[key] = next[key].trim();
  });
  try {
    storage.setItem(SETTINGS_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage failures (e.g. Private Browsing quota)
  }
  cachedSupabase = null;
  cachedSupabaseKey = '';
  return next;
}

export function getSupabaseClient() {
  const { supabaseUrl, supabaseAnonKey } = getCloudSettings();
  if (!supabaseUrl || !supabaseAnonKey || supabaseAnonKey.includes('PASTE_YOUR')) {
    return null;
  }
  if (!/^https:\/\/[^\s]+$/i.test(supabaseUrl)) {
    return null;
  }
  const cacheKey = `${supabaseUrl}|${supabaseAnonKey}`;
  if (cachedSupabase && cachedSupabaseKey === cacheKey) {
    return cachedSupabase;
  }
  try {
    cachedSupabase = createClient(supabaseUrl, supabaseAnonKey);
    cachedSupabaseKey = cacheKey;
    return cachedSupabase;
  } catch {
    return null;
  }
}

export function isCloudinaryConfigured() {
  const { cloudinaryCloudName, cloudinaryUploadPreset } = getCloudSettings();
  return Boolean(cloudinaryCloudName && cloudinaryUploadPreset);
}

export function isGithubSyncConfigured() {
  const { githubOwner, githubRepo, githubToken } = getCloudSettings();
  return Boolean(githubOwner && githubRepo && githubToken);
}
