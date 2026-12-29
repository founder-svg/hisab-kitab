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
import { downloadJson, todayLocalISODate } from '../utils/format';
import BottomSheet from './BottomSheet';

const inputClass =
  'min-h-[48px] w-full rounded-xl border border-slate-200 px-3 py-2.5 text-base outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-100 sm:min-h-0 sm:py-2 sm:text-xs';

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
    if (syncing) return;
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
    if (syncing) return;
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
    downloadJson(`hisab-kitab-backup-${todayLocalISODate()}.json`, data);
  };

  return (
    <BottomSheet onClose={onClose} className="sm:max-w-xl">
      <div className="sticky top-0 z-10 -mx-1 flex items-center justify-between gap-2 border-b border-slate-100 bg-white px-1 pb-3">
        <div className="flex min-w-0 items-center gap-2">
          <Cloud className="h-5 w-5 shrink-0 text-brand-600" />
          <h3 className="truncate text-base font-bold text-slate-900">{t('settingsTitle')}</h3>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          className="-mr-1 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-slate-400 active:bg-slate-100"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      <form onSubmit={handleSaveAll} className="mt-4 space-y-4 sm:space-y-5">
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
                className={`min-h-[44px] rounded-xl px-2 py-2 text-xs font-bold transition ${
                  lang === item.code
                    ? 'bg-brand-600 text-white shadow-sm'
                    : 'bg-white text-slate-700 ring-1 ring-slate-200 active:bg-slate-50'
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
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 sm:gap-3">
            <input
              type="text"
              placeholder="Business Name"
              aria-label="Business Name"
              autoComplete="off"
              value={bizForm.name}
              onChange={(e) => setBizForm({ ...bizForm, name: e.target.value })}
              className={inputClass}
            />
            <input
              type="text"
              placeholder="UPI ID (for WhatsApp Pay links)"
              aria-label="UPI ID"
              autoComplete="off"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck="false"
              value={bizForm.upi_id}
              onChange={(e) => setBizForm({ ...bizForm, upi_id: e.target.value })}
              className={inputClass}
            />
            <input
              type="tel"
              inputMode="tel"
              placeholder="Business Phone"
              aria-label="Business Phone"
              autoComplete="off"
              value={bizForm.phone}
              onChange={(e) => setBizForm({ ...bizForm, phone: e.target.value })}
              className={inputClass}
            />
            <input
              type="text"
              placeholder="GSTIN (Optional)"
              aria-label="GSTIN"
              autoComplete="off"
              autoCapitalize="characters"
              value={bizForm.gstin}
              onChange={(e) => setBizForm({ ...bizForm, gstin: e.target.value })}
              className={inputClass}
            />
          </div>
        </div>

        {/* GitHub-as-Database */}
        <div className="space-y-3 rounded-xl border border-slate-200 p-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h4 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-700">
              <Github className="h-4 w-4" /> GitHub Repository Database
            </h4>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={syncing}
                onClick={handlePullGithub}
                className="inline-flex min-h-[40px] items-center justify-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-slate-700 active:bg-slate-50 disabled:opacity-60"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${syncing ? 'animate-spin' : ''}`} />
                Pull
              </button>
              <button
                type="button"
                disabled={syncing}
                onClick={handlePushGithub}
                className="inline-flex min-h-[40px] items-center justify-center gap-1 rounded-lg bg-slate-900 px-2.5 py-1.5 text-xs font-semibold text-white active:bg-slate-800 disabled:opacity-60"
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
              aria-label="GitHub owner"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck="false"
              value={settings.githubOwner}
              onChange={(e) => setSettings({ ...settings, githubOwner: e.target.value })}
              className={`${inputClass} text-base sm:text-xs`}
            />
            <input
              type="text"
              placeholder="Repo (hisab-kitab)"
              aria-label="GitHub repository"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck="false"
              value={settings.githubRepo}
              onChange={(e) => setSettings({ ...settings, githubRepo: e.target.value })}
              className={`${inputClass} text-base sm:text-xs`}
            />
            <input
              type="password"
              placeholder="GitHub Personal Access Token (repo scope)"
              aria-label="GitHub token"
              autoComplete="new-password"
              value={settings.githubToken}
              onChange={(e) => setSettings({ ...settings, githubToken: e.target.value })}
              className={`${inputClass} col-span-2`}
            />
          </div>
        </div>

        {/* Cloudinary Drive */}
        <div className="space-y-3 rounded-xl border border-slate-200 p-3.5">
          <h4 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-700">
            <HardDrive className="h-4 w-4 text-brand-600" /> Cloudinary Drive (25 GB Free)
          </h4>
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            <input
              type="text"
              placeholder="Cloudinary Cloud Name"
              aria-label="Cloudinary Cloud Name"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck="false"
              value={settings.cloudinaryCloudName}
              onChange={(e) => setSettings({ ...settings, cloudinaryCloudName: e.target.value })}
              className={`${inputClass} text-base sm:text-xs`}
            />
            <input
              type="text"
              placeholder="Unsigned Upload Preset"
              aria-label="Cloudinary Upload Preset"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck="false"
              value={settings.cloudinaryUploadPreset}
              onChange={(e) => setSettings({ ...settings, cloudinaryUploadPreset: e.target.value })}
              className={`${inputClass} text-base sm:text-xs`}
            />
          </div>
        </div>

        {/* Supabase Cloud DB */}
        <div className="space-y-3 rounded-xl border border-slate-200 p-3.5">
          <h4 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-700">
            <Database className="h-4 w-4 text-emerald-600" /> Supabase PostgreSQL (Optional)
          </h4>
          <div className="space-y-2.5">
            <input
              type="url"
              inputMode="url"
              placeholder="Supabase Project URL"
              aria-label="Supabase Project URL"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck="false"
              value={settings.supabaseUrl}
              onChange={(e) => setSettings({ ...settings, supabaseUrl: e.target.value })}
              className={`${inputClass} text-base sm:text-xs`}
            />
            <input
              type="password"
              placeholder="Supabase Anon Key"
              aria-label="Supabase Anon Key"
              autoComplete="new-password"
              value={settings.supabaseAnonKey}
              onChange={(e) => setSettings({ ...settings, supabaseAnonKey: e.target.value })}
              className={`${inputClass} text-base sm:text-xs`}
            />
          </div>
        </div>

        <div className="flex flex-col-reverse gap-2.5 pb-1 pt-1 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
          <button
            type="button"
            onClick={handleDownloadJson}
            className="inline-flex min-h-[48px] items-center justify-center gap-1.5 rounded-xl border border-slate-200 px-3.5 py-2.5 text-xs font-semibold text-slate-700 active:bg-slate-50 sm:min-h-0 sm:hover:bg-slate-50"
          >
            <Download className="h-4 w-4" />
            {t('downloadBackup')}
          </button>

          <div className="grid grid-cols-2 gap-2 sm:flex">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[48px] rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-600 active:bg-slate-50 sm:min-h-0"
            >
              {t('cancel')}
            </button>
            <button
              type="submit"
              className="min-h-[48px] rounded-xl bg-brand-600 px-5 py-2.5 text-sm font-bold text-white hover:bg-brand-700 active:bg-brand-700 sm:min-h-0"
            >
              {t('saveSettings')}
            </button>
          </div>
        </div>
      </form>
    </BottomSheet>
  );
}
