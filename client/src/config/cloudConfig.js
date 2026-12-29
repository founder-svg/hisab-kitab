import { createClient } from '@supabase/supabase-js';

const SETTINGS_KEY = 'hisab_kitab_cloud_settings';

export function getCloudSettings() {
  let saved = {};
  try {
    saved = JSON.parse(localStorage.getItem(SETTINGS_KEY) || '{}');
  } catch {
    saved = {};
  }

  return {
    supabaseUrl: saved.supabaseUrl || import.meta.env.VITE_SUPABASE_URL || '',
    supabaseAnonKey: saved.supabaseAnonKey || import.meta.env.VITE_SUPABASE_ANON_KEY || '',
    cloudinaryCloudName: saved.cloudinaryCloudName || import.meta.env.VITE_CLOUDINARY_CLOUD_NAME || '',
    cloudinaryUploadPreset: saved.cloudinaryUploadPreset || import.meta.env.VITE_CLOUDINARY_UPLOAD_PRESET || '',
    githubOwner: saved.githubOwner || import.meta.env.VITE_GITHUB_OWNER || 'founder-svg',
    githubRepo: saved.githubRepo || import.meta.env.VITE_GITHUB_REPO || 'hisab-kitab',
    githubBranch: saved.githubBranch || import.meta.env.VITE_GITHUB_BRANCH || 'main',
    githubToken: saved.githubToken || '',
    githubDbPath: saved.githubDbPath || 'data/hisab-kitab-db.json',
    autoSyncGithub: Boolean(saved.autoSyncGithub),
  };
}

export function saveCloudSettings(partial) {
  const current = getCloudSettings();
  const next = { ...current, ...partial };
  localStorage.setItem(SETTINGS_KEY, JSON.stringify(next));
  return next;
}

export function getSupabaseClient() {
  const { supabaseUrl, supabaseAnonKey } = getCloudSettings();
  if (!supabaseUrl || !supabaseAnonKey || supabaseAnonKey.includes('PASTE_YOUR')) {
    return null;
  }
  try {
    return createClient(supabaseUrl, supabaseAnonKey);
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
