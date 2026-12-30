import React, { useEffect, useRef, useState } from 'react';
import {
  ChevronDown,
  Cloud,
  Database,
  Download,
  Github,
  HardDrive,
  Languages,
  LockKeyhole,
  LogOut,
  RefreshCw,
  RotateCcw,
  User,
  X,
} from 'lucide-react';
import { LANGUAGES } from '../utils/i18n';
import { getCloudSettings, saveCloudSettings } from '../config/cloudConfig';
import { AUTH_ERROR_KEYS, authService } from '../services/authService';
import { syncService } from '../services/syncService';
import { ledgerService } from '../services/ledgerService';
import { downloadJson, formatDateTime, todayLocalISODate } from '../utils/format';
import { getSyncBadge } from '../utils/syncBadge';
import BottomSheet from './BottomSheet';

const inputClass =
  'min-h-[48px] w-full rounded-xl border border-slate-200 px-3 py-2.5 text-base outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-100 sm:min-h-0 sm:py-2 sm:text-xs';

function translateAuthError(err, t) {
  if (err?.code && AUTH_ERROR_KEYS[err.code]) {
    return t(AUTH_ERROR_KEYS[err.code]);
  }
  return err?.message || t('authErrGeneric');
}

export default function CloudSettingsModal({
  business,
  lang,
  onChangeLanguage,
  t,
  user,
  onSaveBusiness,
  onDatabaseRestored,
  onLogout,
  onClose,
  onNotify,
}) {
  const [settings, setSettings] = useState(() => getCloudSettings());
  const [syncState, setSyncState] = useState(() => syncService.getState());
  const [bizForm, setBizForm] = useState({
    id: business?.id,
    name: business?.name || 'My Business Khata',
    owner_name: business?.owner_name || '',
    phone: business?.phone || '',
    upi_id: business?.upi_id || '',
    gstin: business?.gstin || '',
  });
  const [syncingNow, setSyncingNow] = useState(false);

  // Account / change password
  const [showChangePw, setShowChangePw] = useState(false);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [pwBusy, setPwBusy] = useState(false);
  const [pwError, setPwError] = useState('');

  const restoreInputRef = useRef(null);

  useEffect(() => {
    const unsubscribe = syncService.subscribe(setSyncState);
    return () => unsubscribe();
  }, []);

  const syncBadge = getSyncBadge(syncState.configured ? syncState.status : 'disabled', t);
  const SyncIcon = syncBadge.Icon;
  const isSyncing = syncingNow || syncState.status === 'syncing';

  const handleSaveAll = () => {
    saveCloudSettings(settings);
    onSaveBusiness({
      ...bizForm,
      name: (bizForm.name || '').trim() || 'My Business Khata',
      owner_name: (bizForm.owner_name || '').trim(),
      phone: (bizForm.phone || '').trim(),
      upi_id: (bizForm.upi_id || '').trim(),
      gstin: (bizForm.gstin || '').trim(),
    });
    syncService.onSettingsChanged();
    onNotify?.('Settings saved!', 'success');
    onClose();
  };

  const handleSyncNow = async () => {
    if (syncingNow) return;
    saveCloudSettings(settings);
    setSyncingNow(true);
    const res = await syncService.syncNow();
    setSyncingNow(false);
    if (res.ok) {
      onNotify?.(t('syncNowDone'), 'success');
    } else if (res.skipped && !res.offline) {
      onNotify?.(t('syncNowNotConfigured'), 'error');
    } else {
      onNotify?.(`${t('syncNowFailed')}: ${res.error || ''}`, 'error');
    }
  };

  const handleChangePassword = async (e) => {
    e.preventDefault();
    if (pwBusy || !user) return;
    setPwError('');
    if (newPassword.length < 6) {
      setPwError(t('authErrPassShort'));
      return;
    }
    if (newPassword !== confirmPassword) {
      setPwError(t('authErrPassMismatch'));
      return;
    }
    setPwBusy(true);
    try {
      await authService.changePassword(user.id, currentPassword, newPassword);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setPwBusy(false);
      setShowChangePw(false);
      onNotify?.(t('passwordChanged'), 'success');
      // Push the updated password hash to the cloud database right away.
      syncService.syncNow().catch(() => {});
    } catch (err) {
      setPwBusy(false);
      setPwError(translateAuthError(err, t));
    }
  };

  const handleLogoutClick = () => {
    if (window.confirm(t('logoutConfirm'))) {
      onLogout?.();
    }
  };

  const handleDownloadJson = () => {
    const data = ledgerService.exportFullDatabase();
    downloadJson(`hisab-kitab-backup-${todayLocalISODate()}.json`, data);
  };

  const handleRestoreFile = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!window.confirm(t('restoreBackupConfirm'))) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const valid =
        parsed &&
        typeof parsed === 'object' &&
        ['businesses', 'parties', 'transactions', 'cashbook', 'bills'].some((key) =>
          Array.isArray(parsed[key])
        );
      if (!valid) {
        onNotify?.(t('backupInvalid'), 'error');
        return;
      }
      // Keep existing login accounts; backup files only contain business data.
      ledgerService.importFullDatabase(parsed, { preserveActiveBusiness: false });
      onDatabaseRestored?.();
      onNotify?.(t('backupRestored'), 'success');
    } catch {
      onNotify?.(t('backupInvalid'), 'error');
    }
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
          className="-mr-1 flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-slate-400 active:bg-slate-100"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      <div className="mt-4 space-y-4 sm:space-y-5">
        {/* Account */}
        <div className="space-y-3 rounded-xl border border-slate-200 p-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h4 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-700">
              <User className="h-4 w-4 text-brand-600" /> {t('accountSection')}
            </h4>
            <button
              type="button"
              onClick={handleLogoutClick}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-rose-200 px-3 py-1.5 text-xs font-bold text-rose-600 active:bg-rose-50"
            >
              <LogOut className="h-3.5 w-3.5" />
              {t('logout')}
            </button>
          </div>
          {user && (
            <div className="min-w-0 rounded-xl bg-slate-50 px-3 py-2.5">
              <p className="truncate text-sm font-bold text-slate-900">{user.name}</p>
              <p className="truncate text-xs text-slate-500">{user.email}</p>
              <p className="mt-0.5 text-[11px] text-slate-400">
                {t('signedInAs')} • {user.role === 'owner' ? 'Owner' : user.role}
              </p>
            </div>
          )}
          <button
            type="button"
            onClick={() => {
              setShowChangePw((v) => !v);
              setPwError('');
            }}
            aria-expanded={showChangePw}
            className="flex min-h-[44px] w-full items-center justify-between rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 active:bg-slate-50"
          >
            <span className="flex items-center gap-1.5">
              <LockKeyhole className="h-4 w-4 text-slate-500" />
              {t('changePassword')}
            </span>
            <ChevronDown
              className={`h-4 w-4 text-slate-400 transition ${showChangePw ? 'rotate-180' : ''}`}
            />
          </button>
          {showChangePw && (
            <form onSubmit={handleChangePassword} className="space-y-2.5">
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-slate-600" htmlFor="pw-current">
                  {t('currentPassword')}
                </label>
                <input
                  id="pw-current"
                  type="password"
                  autoComplete="current-password"
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  className={inputClass}
                />
              </div>
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-slate-600" htmlFor="pw-new">
                    {t('authNewPassword')}
                  </label>
                  <input
                    id="pw-new"
                    type="password"
                    autoComplete="new-password"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-slate-600" htmlFor="pw-confirm">
                    {t('authConfirmPassword')}
                  </label>
                  <input
                    id="pw-confirm"
                    type="password"
                    autoComplete="new-password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    className={inputClass}
                  />
                </div>
              </div>
              {pwError && (
                <p
                  role="alert"
                  className="rounded-xl border border-rose-100 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700"
                >
                  {pwError}
                </p>
              )}
              <button
                type="submit"
                disabled={pwBusy}
                className="inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-brand-600 px-4 py-2.5 text-xs font-bold text-white active:bg-brand-700 disabled:opacity-60"
              >
                {pwBusy ? t('authCreating') : t('updatePassword')}
              </button>
            </form>
          )}
        </div>

        {/* GitHub-as-Database */}
        <div className="space-y-3 rounded-xl border border-slate-200 p-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h4 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-700">
              <Github className="h-4 w-4" /> {t('syncSection')}
            </h4>
            <span
              className={`inline-flex items-center gap-1 rounded-full px-2 py-1 text-[11px] font-semibold ${syncBadge.tone}`}
            >
              <SyncIcon className={`h-3 w-3 ${syncBadge.spin ? 'animate-spin' : ''}`} />
              {syncBadge.label}
            </span>
          </div>
          <p className="text-[11px] leading-relaxed text-slate-500">{t('syncRepoHint')}</p>
          <div className="grid grid-cols-2 gap-2.5">
            <input
              type="text"
              placeholder="founder-svg"
              aria-label={t('ownerLabel')}
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck="false"
              value={settings.githubOwner}
              onChange={(e) => setSettings({ ...settings, githubOwner: e.target.value })}
              className={inputClass}
            />
            <input
              type="text"
              placeholder="hisab-kitab-data"
              aria-label={t('repoLabel')}
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck="false"
              value={settings.githubRepo}
              onChange={(e) => setSettings({ ...settings, githubRepo: e.target.value })}
              className={inputClass}
            />
          </div>
          <div className="grid grid-cols-3 gap-2.5">
            <input
              type="text"
              placeholder="main"
              aria-label={t('branchLabel')}
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck="false"
              value={settings.githubBranch}
              onChange={(e) => setSettings({ ...settings, githubBranch: e.target.value })}
              className={inputClass}
            />
            <input
              type="text"
              placeholder="data/hisab-kitab-db.json"
              aria-label={t('dataPathLabel')}
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck="false"
              value={settings.githubDbPath}
              onChange={(e) => setSettings({ ...settings, githubDbPath: e.target.value })}
              className={`${inputClass} col-span-2`}
            />
          </div>
          <input
            type="password"
            placeholder={t('syncTokenPlaceholder')}
            aria-label={t('tokenLabel')}
            autoComplete="new-password"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck="false"
            value={settings.githubToken}
            onChange={(e) => setSettings({ ...settings, githubToken: e.target.value })}
            className={inputClass}
          />
          <p className="text-[11px] leading-relaxed text-slate-400">{t('syncTokenHint')}</p>
          <label className="flex min-h-[44px] cursor-pointer items-center justify-between gap-2 rounded-xl bg-slate-50 px-3 py-2">
            <span className="text-xs font-semibold text-slate-700">{t('syncAuto')}</span>
            <input
              type="checkbox"
              checked={settings.autoSyncGithub !== false}
              onChange={(e) => setSettings({ ...settings, autoSyncGithub: e.target.checked })}
              className="h-5 w-5 shrink-0 accent-brand-600"
            />
          </label>
          <button
            type="button"
            disabled={isSyncing}
            onClick={handleSyncNow}
            className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-xs font-bold text-white active:bg-slate-800 disabled:opacity-60"
          >
            <RefreshCw className={`h-4 w-4 ${isSyncing ? 'animate-spin' : ''}`} />
            {isSyncing ? t('syncNowBusy') : t('syncNow')}
          </button>
          {syncState.lastError && (
            <p
              role="alert"
              className="rounded-xl border border-rose-100 bg-rose-50 px-3 py-2 text-[11px] font-medium leading-relaxed text-rose-700"
            >
              {syncState.lastError}
            </p>
          )}
          {syncState.lastSyncedAt && (
            <p className="text-[11px] text-slate-400">
              {t('syncLastSynced')}: {formatDateTime(syncState.lastSyncedAt)}
            </p>
          )}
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
              className={inputClass}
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
              className={inputClass}
            />
          </div>
          <p className="text-[11px] leading-relaxed text-slate-400">{t('cloudinaryHint')}</p>
        </div>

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

        {/* Backup & Restore */}
        <div className="space-y-2.5 rounded-xl border border-slate-200 p-3.5">
          <h4 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-700">
            <Database className="h-4 w-4 text-slate-500" /> {t('backupSection')}
          </h4>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <button
              type="button"
              onClick={handleDownloadJson}
              className="inline-flex min-h-[48px] items-center justify-center gap-1.5 rounded-xl border border-slate-200 px-3.5 py-2.5 text-xs font-semibold text-slate-700 active:bg-slate-50 sm:hover:bg-slate-50"
            >
              <Download className="h-4 w-4" />
              {t('downloadBackup')}
            </button>
            <button
              type="button"
              onClick={() => restoreInputRef.current?.click()}
              className="inline-flex min-h-[48px] items-center justify-center gap-1.5 rounded-xl border border-slate-200 px-3.5 py-2.5 text-xs font-semibold text-slate-700 active:bg-slate-50 sm:hover:bg-slate-50"
            >
              <RotateCcw className="h-4 w-4" />
              {t('restoreBackup')}
            </button>
            <input
              ref={restoreInputRef}
              type="file"
              accept="application/json,.json"
              className="sr-only"
              onChange={handleRestoreFile}
            />
          </div>
        </div>

        {/* Supabase Cloud DB (optional, collapsed) */}
        <details className="rounded-xl border border-slate-200 p-3.5">
          <summary className="flex min-h-[44px] cursor-pointer list-none items-center justify-between gap-2 text-xs font-bold uppercase tracking-wider text-slate-700 [&::-webkit-details-marker]:hidden">
            <span className="flex items-center gap-1.5">
              <Database className="h-4 w-4 text-emerald-600" /> {t('supabaseAdvanced')}
            </span>
            <ChevronDown className="h-4 w-4 shrink-0 text-slate-400" />
          </summary>
          <div className="mt-2.5 space-y-2.5">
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
              className={inputClass}
            />
            <input
              type="password"
              placeholder="Supabase Anon Key"
              aria-label="Supabase Anon Key"
              autoComplete="new-password"
              value={settings.supabaseAnonKey}
              onChange={(e) => setSettings({ ...settings, supabaseAnonKey: e.target.value })}
              className={inputClass}
            />
          </div>
        </details>

        <div className="flex flex-col-reverse gap-2.5 pb-1 pt-1 sm:flex-row sm:flex-wrap sm:items-center sm:justify-end">
          <div className="grid grid-cols-2 gap-2 sm:flex">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[48px] rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-600 active:bg-slate-50 sm:min-h-0"
            >
              {t('cancel')}
            </button>
            <button
              type="button"
              onClick={handleSaveAll}
              className="min-h-[48px] rounded-xl bg-brand-600 px-5 py-2.5 text-sm font-bold text-white hover:bg-brand-700 active:bg-brand-700 sm:min-h-0"
            >
              {t('saveSettings')}
            </button>
          </div>
        </div>
      </div>
    </BottomSheet>
  );
}
