import { storage } from '../utils/storage';

const SETTINGS_KEY = 'hisab_kitab_cloud_settings';

const TRIM_KEYS = [
  'cloudinaryCloudName',
  'cloudinaryUploadPreset',
  'githubOwner',
  'githubRepo',
  'githubBranch',
  'githubToken',
  'githubDbPath',
];

export function getCloudSettings() {
  let saved = {};
  try {
    saved = JSON.parse(storage.getItem(SETTINGS_KEY) || '{}');
  } catch {
    saved = {};
  }

  const env = import.meta.env || {};

  return {
    cloudinaryCloudName: saved.cloudinaryCloudName || env.VITE_CLOUDINARY_CLOUD_NAME || '',
    cloudinaryUploadPreset: saved.cloudinaryUploadPreset || env.VITE_CLOUDINARY_UPLOAD_PRESET || '',
    githubOwner: saved.githubOwner || env.VITE_GITHUB_OWNER || 'founder-svg',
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
  return next;
}

export function isCloudinaryConfigured() {
  const { cloudinaryCloudName, cloudinaryUploadPreset } = getCloudSettings();
  return Boolean(cloudinaryCloudName && cloudinaryUploadPreset);
}

export function isGithubSyncConfigured() {
  const { githubOwner, githubRepo, githubToken } = getCloudSettings();
  return Boolean(githubOwner && githubRepo && githubToken);
}
