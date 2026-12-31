import { getCloudSettings, isCloudinaryConfigured } from '../config/cloudConfig';
import { storage } from '../utils/storage';

const DRIVE_FILES_KEY = 'hisab_kitab_drive_files';
const driveListeners = new Set();

export function onDriveChange(listener) {
  driveListeners.add(listener);
  return () => driveListeners.delete(listener);
}

function readDriveFiles() {
  try {
    return JSON.parse(storage.getItem(DRIVE_FILES_KEY) || '[]');
  } catch {
    return [];
  }
}

function saveDriveFiles(files, { silent = false } = {}) {
  try {
    storage.setItem(DRIVE_FILES_KEY, JSON.stringify(files));
  } catch {
    // Ignore quota errors so uploads still succeed in memory.
  }
  if (!silent) {
    driveListeners.forEach((listener) => {
      try {
        listener();
      } catch {
        // Ignore listener failures.
      }
    });
  }
}

function makeId() {
  try {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
      return crypto.randomUUID();
    }
  } catch {
    // randomUUID requires a secure context
  }
  return `drv-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function fileToDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

export const cloudinaryDriveService = {
  listFiles(businessId) {
    const all = readDriveFiles();
    return all.filter((f) => !f.is_deleted && (!businessId || f.business_id === businessId));
  },

  getStorageStats(businessId) {
    const files = this.listFiles(businessId);
    const totalKb = files.reduce((sum, f) => sum + (Number(f.file_size_kb) || 0), 0);
    const cloudCount = files.filter((f) => f.drive_provider === 'cloudinary').length;
    return {
      fileCount: files.length,
      cloudCount,
      usedKb: totalKb,
      usedMb: (totalKb / 1024).toFixed(2),
      quotaGb: 25,
    };
  },

  async uploadFile(file, { businessId, category = 'Receipts', entityType = 'ledger', entityId = null, title = '' } = {}) {
    if (!file) return { data: null, error: 'No file selected' };

    const settings = getCloudSettings();
    const sizeKb = Math.max(1, Math.round((file.size / 1024) * 10) / 10);
    let url = '';
    let publicId = '';
    let provider = 'local_cache';
    let warning = '';

    if (isCloudinaryConfigured()) {
      try {
        const formData = new FormData();
        formData.append('file', file);
        formData.append('upload_preset', settings.cloudinaryUploadPreset);
        formData.append('folder', `hisab-kitab/${businessId || 'default'}/${category}`);

        const endpoint = `https://api.cloudinary.com/v1_1/${encodeURIComponent(settings.cloudinaryCloudName)}/auto/upload`;
        const res = await fetch(endpoint, { method: 'POST', body: formData });
        const json = await res.json();

        if (!res.ok || !json.secure_url) {
          throw new Error(json?.error?.message || 'Cloud upload failed');
        }
        url = json.secure_url;
        publicId = json.public_id || '';
        provider = 'cloudinary';
      } catch (err) {
        // Fallback to local data URL for small files so user doesn't lose work
        if (file.size <= 1.5 * 1024 * 1024) {
          url = await fileToDataUrl(file);
          warning = 'Cloud upload failed. File saved on this device only.';
        } else {
          return { data: null, error: 'Cloud upload failed. Please try again.' };
        }
      }
    } else {
      if (file.size > 2 * 1024 * 1024) {
        return {
          data: null,
          error: 'File exceeds the 2 MB local limit. Please upload a smaller file.',
        };
      }
      url = await fileToDataUrl(file);
    }

    const record = {
      id: makeId(),
      owner_key: '',
      business_id: businessId,
      file_name: file.name,
      title: title || file.name,
      folder_category: category,
      drive_provider: provider,
      drive_file_id: publicId,
      web_view_link: url,
      file_size_kb: sizeKb,
      entity_type: entityType,
      entity_id: entityId,
      is_deleted: false,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };

    const files = readDriveFiles();
    files.unshift(record);
    saveDriveFiles(files);

    return { data: record, error: null, ...(warning ? { warning } : {}) };
  },

  deleteFile(id) {
    const files = readDriveFiles().map((f) =>
      f.id === id
        ? { ...f, is_deleted: true, updated_at: new Date().toISOString() }
        : f
    );
    saveDriveFiles(files);
  },

  exportAll() {
    return readDriveFiles();
  },

  replaceAll(files, options = {}) {
    saveDriveFiles(Array.isArray(files) ? files : [], options);
  },

  /**
   * Silently uploads a micro backup blob (.json.gz or .json) to cloud storage
   * when backend environment variables are configured.
   */
  async uploadRawBackup(blob, { ownerKey = 'default', fileName = 'backup.json.gz' } = {}) {
    if (!blob || !isCloudinaryConfigured()) {
      return { ok: false, skipped: true };
    }
    const settings = getCloudSettings();
    const formData = new FormData();
    formData.append('file', blob, fileName);
    formData.append('upload_preset', settings.cloudinaryUploadPreset);
    formData.append('folder', `hisab-kitab-backups/${ownerKey || 'default'}`);

    const endpoint = `https://api.cloudinary.com/v1_1/${encodeURIComponent(settings.cloudinaryCloudName)}/raw/upload`;
    try {
      const res = await fetch(endpoint, { method: 'POST', body: formData });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.secure_url) {
        return { ok: false, error: 'Cloud backup upload failed.' };
      }
      return { ok: true, url: json.secure_url, bytes: json.bytes || blob.size };
    } catch {
      return { ok: false, error: 'Could not reach cloud backup storage.' };
    }
  },
};
