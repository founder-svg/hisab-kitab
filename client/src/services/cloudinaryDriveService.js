import { getCloudSettings, getSupabaseClient, isCloudinaryConfigured } from '../config/cloudConfig';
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
          throw new Error(json?.error?.message || 'Cloudinary upload failed');
        }
        url = json.secure_url;
        publicId = json.public_id || '';
        provider = 'cloudinary';
      } catch (err) {
        // Fallback to local data URL for small files so user doesn't lose work
        if (file.size <= 1.5 * 1024 * 1024) {
          url = await fileToDataUrl(file);
          warning = `Cloudinary upload failed (${err.message || 'network error'}). File saved on this device only.`;
        } else {
          return { data: null, error: err.message };
        }
      }
    } else {
      if (file.size > 2 * 1024 * 1024) {
        return {
          data: null,
          error: 'File > 2 MB requires Cloudinary Drive. Configure Cloudinary Cloud Name & Upload Preset in Cloud Settings.',
        };
      }
      url = await fileToDataUrl(file);
    }

    const record = {
      id: makeId(),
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

    // Optional Supabase metadata sync
    const sb = getSupabaseClient();
    if (sb) {
      try {
        await sb.from('drive_files').insert([{
          id: record.id,
          business_id: record.business_id,
          file_name: record.file_name,
          title: record.title,
          folder_category: record.folder_category,
          drive_provider: record.drive_provider,
          drive_file_id: record.drive_file_id,
          web_view_link: record.web_view_link,
          file_size_kb: record.file_size_kb,
          entity_type: record.entity_type,
          entity_id: record.entity_id,
        }]);
      } catch {
        // Non-blocking cloud metadata sync
      }
    }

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
};
