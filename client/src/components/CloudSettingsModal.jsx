import React, { useState } from 'react';
import {
  Cloud,
  Database,
  Download,
  Github,
  HardDrive,
  Languages,
  RefreshCw,
  Upload,
  X,
} from 'lucide-react';
import { LANGUAGES } from '../utils/i18n';
import { getCloudSettings, saveCloudSettings } from '../config/cloudConfig';
import { githubDbService } from '../services/githubDbService';
import { ledgerService } from '../services/ledgerService';

export default function CloudSettingsModal({
  business,
  lang,
  onChangeLanguage,
  t,
  onSaveBusiness,
  onDatabaseRestored,
  onClose,
  onNotify,
}) {
  const [settings, setSettings] = useState(() => getCloudSettings());
  const [bizForm, setBizForm] = useState({
    id: business?.id,
    name: business?.name || 'My Business Khata',
    owner_name: business?.owner_name || '',
    phone: business?.phone || '',
    upi_id: business?.upi_id || '',
    gstin: business?.gstin || '',
  });
  const [syncing, setSyncing] = useState(false);

  const handleSaveAll = (e) => {
    e.preventDefault();
    saveCloudSettings(settings);
    onSaveBusiness(bizForm);
    onNotify?.('Settings saved!', 'success');
    onClose();
  };

  const handlePushGithub = async () => {
    saveCloudSettings(settings);
    setSyncing(true);
    const payload = ledgerService.exportFullDatabase();
    const res = await githubDbService.pushDatabase(payload);
    setSyncing(false);
    if (res.ok) {
      onNotify?.('Database pushed to GitHub repository!', 'success');
    } else {
      onNotify?.(res.error || 'GitHub push failed', 'error');
    }
  };

  const handlePullGithub = async () => {
    saveCloudSettings(settings);
    setSyncing(true);
    const res = await githubDbService.pullDatabase();
    setSyncing(false);
    if (res.data) {
      ledgerService.importFullDatabase(res.data);
      onDatabaseRestored?.();
      onNotify?.('Database pulled from GitHub!', 'success');
    } else {
      onNotify?.(res.error || 'GitHub pull failed', 'error');
    }
  };

  const handleDownloadJson = () => {
    const data = ledgerService.exportFullDatabase();
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `hisab-kitab-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/50 p-0 sm:items-center sm:p-4">
      <div className="max-h-[92vh] w-full max-w-xl overflow-y-auto rounded-t-2xl bg-white p-5 shadow-xl sm:rounded-2xl">
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <div className="flex items-center gap-2">
            <Cloud className="h-5 w-5 text-brand-600" />
            <h3 className="text-base font-bold text-slate-900">{t('settingsTitle')}</h3>
          </div>
          <button type="button" onClick={onClose} className="rounded-lg p-1 text-slate-400 hover:bg-slate-100">
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSaveAll} className="mt-4 space-y-5">
          {/* Language Selector (English / Hindi / Gujarati) */}
          <div className="space-y-2.5 rounded-xl border border-brand-100 bg-brand-50/40 p-3.5">
            <h4 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-brand-700">
              <Languages className="h-4 w-4" /> {t('languageLabel')}
            </h4>
            <div className="grid grid-cols-3 gap-2">
              {LANGUAGES.map((item) => (
                <button
                  key={item.code}
                  type="button"
                  onClick={() => onChangeLanguage?.(item.code)}
                  className={`rounded-xl px-3 py-2 text-xs font-bold transition ${
                    lang === item.code
                      ? 'bg-brand-600 text-white shadow-sm'
                      : 'bg-white text-slate-700 ring-1 ring-slate-200 hover:bg-slate-50'
                  }`}
                >
                  {item.nativeLabel}
                </button>
              ))}
            </div>
          </div>

          {/* Business Profile */}
          <div className="space-y-3 rounded-xl border border-slate-200 p-3.5">
            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500">
              {t('businessProfile')}
            </h4>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <input
                type="text"
                placeholder="Business Name"
                value={bizForm.name}
                onChange={(e) => setBizForm({ ...bizForm, name: e.target.value })}
                className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
              <input
                type="text"
                placeholder="UPI ID (for WhatsApp Pay links)"
                value={bizForm.upi_id}
                onChange={(e) => setBizForm({ ...bizForm, upi_id: e.target.value })}
                className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
              <input
                type="tel"
                placeholder="Business Phone"
                value={bizForm.phone}
                onChange={(e) => setBizForm({ ...bizForm, phone: e.target.value })}
                className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
              <input
                type="text"
                placeholder="GSTIN (Optional)"
                value={bizForm.gstin}
                onChange={(e) => setBizForm({ ...bizForm, gstin: e.target.value })}
                className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
            </div>
          </div>

          {/* GitHub-as-Database */}
          <div className="space-y-3 rounded-xl border border-slate-200 p-3.5">
            <div className="flex items-center justify-between">
              <h4 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-700">
                <Github className="h-4 w-4" /> GitHub Repository Database
              </h4>
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={syncing}
                  onClick={handlePullGithub}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${syncing ? 'animate-spin' : ''}`} />
                  Pull
                </button>
                <button
                  type="button"
                  disabled={syncing}
                  onClick={handlePushGithub}
                  className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-2.5 py-1 text-xs font-semibold text-white hover:bg-slate-800"
                >
                  <Upload className="h-3.5 w-3.5" />
                  Push DB
                </button>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <input
                type="text"
                placeholder="Owner (founder-svg)"
                value={settings.githubOwner}
                onChange={(e) => setSettings({ ...settings, githubOwner: e.target.value })}
                className="rounded-xl border border-slate-200 px-3 py-2 text-xs"
              />
              <input
                type="text"
                placeholder="Repo (hisab-kitab)"
                value={settings.githubRepo}
                onChange={(e) => setSettings({ ...settings, githubRepo: e.target.value })}
                className="rounded-xl border border-slate-200 px-3 py-2 text-xs"
              />
              <input
                type="password"
                placeholder="GitHub Personal Access Token (repo scope)"
                value={settings.githubToken}
                onChange={(e) => setSettings({ ...settings, githubToken: e.target.value })}
                className="col-span-2 rounded-xl border border-slate-200 px-3 py-2 text-xs"
              />
            </div>
          </div>

          {/* Cloudinary Drive */}
          <div className="space-y-3 rounded-xl border border-slate-200 p-3.5">
            <h4 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-700">
              <HardDrive className="h-4 w-4 text-brand-600" /> Cloudinary Drive (25 GB Free)
            </h4>
            <div className="grid grid-cols-2 gap-2.5">
              <input
                type="text"
                placeholder="Cloudinary Cloud Name"
                value={settings.cloudinaryCloudName}
                onChange={(e) => setSettings({ ...settings, cloudinaryCloudName: e.target.value })}
                className="rounded-xl border border-slate-200 px-3 py-2 text-xs"
              />
              <input
                type="text"
                placeholder="Unsigned Upload Preset"
                value={settings.cloudinaryUploadPreset}
                onChange={(e) => setSettings({ ...settings, cloudinaryUploadPreset: e.target.value })}
                className="rounded-xl border border-slate-200 px-3 py-2 text-xs"
              />
            </div>
          </div>

          {/* Supabase Cloud DB */}
          <div className="space-y-3 rounded-xl border border-slate-200 p-3.5">
            <h4 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-700">
              <Database className="h-4 w-4 text-emerald-600" /> Supabase PostgreSQL (Optional)
            </h4>
            <div className="space-y-2">
              <input
                type="text"
                placeholder="Supabase Project URL"
                value={settings.supabaseUrl}
                onChange={(e) => setSettings({ ...settings, supabaseUrl: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
              />
              <input
                type="password"
                placeholder="Supabase Anon Key"
                value={settings.supabaseAnonKey}
                onChange={(e) => setSettings({ ...settings, supabaseAnonKey: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <button
              type="button"
              onClick={handleDownloadJson}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3.5 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <Download className="h-4 w-4" />
              {t('downloadBackup')}
            </button>

            <div className="flex gap-2">
              <button
                type="button"
                onClick={onClose}
                className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-600"
              >
                {t('cancel')}
              </button>
              <button
                type="submit"
                className="rounded-xl bg-brand-600 px-5 py-2.5 text-sm font-bold text-white hover:bg-brand-700"
              >
                {t('saveSettings')}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
