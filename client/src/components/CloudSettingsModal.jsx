import React, { useRef, useState } from 'react';
import {
  ChevronDown,
  Database,
  Download,
  FileDown,
  LockKeyhole,
  LogOut,
  RotateCcw,
  Settings,
  User,
  X,
} from 'lucide-react';
import { AUTH_ERROR_KEYS, authService } from '../services/authService';
import { syncService } from '../services/syncService';
import { ledgerService } from '../services/ledgerService';
import { downloadJson, todayLocalISODate } from '../utils/format';
import { exportAccountPdfBackup } from '../utils/pdfBackup';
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
  t,
  user,
  onSaveBusiness,
  onDatabaseRestored,
  onLogout,
  onClose,
  onNotify,
}) {
  const [bizName, setBizName] = useState(business?.name || 'My Business Khata');

  // Account / change password
  const [showChangePw, setShowChangePw] = useState(false);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [pwBusy, setPwBusy] = useState(false);
  const [pwError, setPwError] = useState('');

  const restoreInputRef = useRef(null);

  const handleSaveAll = () => {
    onSaveBusiness({
      id: business?.id,
      name: (bizName || '').trim() || 'My Business Khata',
    });
    syncService.onSettingsChanged();
    onNotify?.('Settings saved!', 'success');
    onClose();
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

  const handleDownloadPdf = () => {
    const summary = ledgerService.getBusinessSummary(business.id, null);
    exportAccountPdfBackup({ user, business, summary, ledgerService });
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
      ledgerService.importFullDatabase(parsed, { preserveActiveBusiness: false });
      onDatabaseRestored?.();
      onNotify?.(t('backupRestored'), 'success');
    } catch {
      onNotify?.(t('backupInvalid'), 'error');
    }
  };

  return (
    <BottomSheet onClose={onClose} className="sm:max-w-lg">
      <div className="sticky top-0 z-10 -mx-1 flex items-center justify-between gap-2 border-b border-slate-100 bg-white px-1 pb-3">
        <div className="flex min-w-0 items-center gap-2">
          <Settings className="h-5 w-5 shrink-0 text-brand-600" />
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

      <div className="mt-4 space-y-4">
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

        {/* Business Name */}
        <div className="space-y-2.5 rounded-xl border border-slate-200 p-3.5">
          <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500">
            {t('businessProfile')}
          </h4>
          <input
            type="text"
            placeholder="Business Name"
            aria-label="Business Name"
            autoComplete="off"
            value={bizName}
            onChange={(e) => setBizName(e.target.value)}
            className={inputClass}
          />
        </div>

        {/* Backup & Restore */}
        <div className="space-y-2.5 rounded-xl border border-slate-200 p-3.5">
          <h4 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-700">
            <Database className="h-4 w-4 text-slate-500" /> {t('backupSection')}
          </h4>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
            <button
              type="button"
              onClick={handleDownloadPdf}
              className="inline-flex min-h-[48px] items-center justify-center gap-1.5 rounded-xl bg-brand-600 px-3.5 py-2.5 text-xs font-semibold text-white active:bg-brand-700 sm:hover:bg-brand-700"
            >
              <FileDown className="h-4 w-4" />
              {t('downloadPdfBackup')}
            </button>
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

        <div className="flex flex-col-reverse gap-2.5 pb-1 pt-1 sm:flex-row sm:items-center sm:justify-end">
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
