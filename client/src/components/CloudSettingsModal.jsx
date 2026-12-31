import React, { useRef, useState } from 'react';
import {
  BookOpen,
  Check,
  ChevronDown,
  Database,
  Download,
  FileDown,
  FileText,
  LockKeyhole,
  LogOut,
  Pencil,
  RotateCcw,
  Settings,
  Trash2,
  User,
  X,
} from 'lucide-react';
import { AUTH_ERROR_KEYS, authService } from '../services/authService';
import { syncService } from '../services/syncService';
import { ledgerService } from '../services/ledgerService';
import { cloudinaryDriveService } from '../services/cloudinaryDriveService';
import { downloadBlob, todayLocalISODate } from '../utils/format';
import { exportAccountPdfBackup, exportPayloadPdfBackup } from '../utils/pdfBackup';
import {
  compressToGzipBlob,
  decompressBackupFile,
  formatBytes,
  isValidBackup,
} from '../utils/microBackup';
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
  businesses = [],
  t,
  user,
  onSaveBusiness,
  onDeleteBusiness,
  onDatabaseRestored,
  onLogout,
  onClose,
  onNotify,
}) {
  const [editingKhataId, setEditingKhataId] = useState(null);
  const [editingKhataName, setEditingKhataName] = useState('');

  const khataList = businesses.length > 0 ? businesses : business ? [business] : [];
  const canDeleteKhata = khataList.length > 1;

  // Account / change password
  const [showChangePw, setShowChangePw] = useState(false);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [pwBusy, setPwBusy] = useState(false);
  const [pwError, setPwError] = useState('');

  const restoreInputRef = useRef(null);
  const pdfConvertInputRef = useRef(null);
  const [backupBusy, setBackupBusy] = useState(false);

  const handleSaveAll = () => {
    if (editingKhataId && editingKhataName.trim()) {
      onSaveBusiness({
        id: editingKhataId,
        name: editingKhataName.trim(),
      });
      setEditingKhataId(null);
    }
    syncService.onSettingsChanged();
    onNotify?.('Settings saved!', 'success');
    onClose();
  };

  const handleStartRename = (k) => {
    setEditingKhataId(k.id);
    setEditingKhataName(k.name || '');
  };

  const handleConfirmRename = (id) => {
    const clean = editingKhataName.trim();
    if (!clean) return;
    onSaveBusiness({ id, name: clean });
    setEditingKhataId(null);
    setEditingKhataName('');
    onNotify?.(`Renamed to "${clean}"`, 'success');
  };

  const handleDeleteKhataClick = (k) => {
    if (!canDeleteKhata) {
      onNotify?.('Keep at least one Khata book.', 'error');
      return;
    }
    const ok = window.confirm(
      `Delete "${k.name}" and all its customers & entries? This cannot be undone.`
    );
    if (!ok) return;
    const res = onDeleteBusiness?.(k.id);
    if (res && !res.ok) {
      onNotify?.(res.error || 'Could not delete Khata book.', 'error');
    } else if (editingKhataId === k.id) {
      setEditingKhataId(null);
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

  const handleDownloadMicroBackup = async () => {
    if (backupBusy) return;
    setBackupBusy(true);
    try {
      const data = ledgerService.exportFullDatabase();
      const packed = await compressToGzipBlob(data);
      const fileName = `hisab-kitab-backup-${todayLocalISODate()}.${packed.ext}`;
      downloadBlob(fileName, packed.blob);

      // Silently archive micro backup to cloud storage when configured.
      cloudinaryDriveService
        .uploadRawBackup(packed.blob, {
          ownerKey: ledgerService.getActiveOwner() || 'default',
          fileName,
        })
        .catch(() => {});

      onNotify?.(`Micro backup saved (${formatBytes(packed.compressedBytes)})`, 'success');
    } catch {
      onNotify?.('Could not create backup file.', 'error');
    } finally {
      setBackupBusy(false);
    }
  };

  const handleDownloadPdf = () => {
    const summary = ledgerService.getBusinessSummary(business.id, null);
    exportAccountPdfBackup({ user, business, summary, ledgerService });
  };

  const handleConvertBackupToPdf = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const parsed = await decompressBackupFile(file);
      if (!isValidBackup(parsed)) {
        onNotify?.(t('backupInvalid'), 'error');
        return;
      }
      exportPayloadPdfBackup({ user, payload: parsed });
    } catch {
      onNotify?.(t('backupInvalid'), 'error');
    }
  };

  const handleRestoreFile = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!window.confirm(t('restoreBackupConfirm'))) return;
    try {
      const parsed = await decompressBackupFile(file);
      if (!isValidBackup(parsed)) {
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

        {/* Manage Khata Books (Rename / Delete) */}
        <div className="space-y-2.5 rounded-xl border border-slate-200 p-3.5">
          <div className="flex items-center justify-between gap-2">
            <h4 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-700">
              <BookOpen className="h-4 w-4 text-brand-600" /> Manage Khata Books
            </h4>
            <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-bold tabular-nums text-slate-600">
              {khataList.length}
            </span>
          </div>

          <ul className="space-y-2">
            {khataList.map((k) => {
              const isActive = k.id === business?.id;
              const isEditing = editingKhataId === k.id;
              return (
                <li
                  key={k.id}
                  className={`rounded-xl border px-3 py-2.5 ${
                    isActive ? 'border-brand-200 bg-brand-50/40' : 'border-slate-200 bg-slate-50/60'
                  }`}
                >
                  {isEditing ? (
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        autoFocus
                        value={editingKhataName}
                        onChange={(e) => setEditingKhataName(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            handleConfirmRename(k.id);
                          } else if (e.key === 'Escape') {
                            setEditingKhataId(null);
                          }
                        }}
                        aria-label="Khata name"
                        className="min-h-[40px] min-w-0 flex-1 rounded-lg border border-brand-300 bg-white px-2.5 py-1.5 text-sm font-semibold outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-100"
                      />
                      <button
                        type="button"
                        onClick={() => handleConfirmRename(k.id)}
                        aria-label="Save name"
                        className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-brand-600 text-white active:bg-brand-700"
                      >
                        <Check className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingKhataId(null)}
                        aria-label="Cancel rename"
                        className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-500 active:bg-slate-100"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </div>
                  ) : (
                    <div className="flex items-center justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <p className="truncate text-sm font-bold text-slate-900">{k.name}</p>
                          {isActive && (
                            <span className="shrink-0 rounded-full bg-brand-100 px-2 py-0.5 text-[10px] font-bold uppercase text-brand-700">
                              Active
                            </span>
                          )}
                        </div>
                      </div>
                      <div className="flex shrink-0 items-center gap-1">
                        <button
                          type="button"
                          onClick={() => handleStartRename(k)}
                          title="Rename Khata"
                          aria-label={`Rename ${k.name}`}
                          className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 active:bg-slate-100 sm:hover:text-brand-600"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteKhataClick(k)}
                          disabled={!canDeleteKhata}
                          title={canDeleteKhata ? 'Delete Khata' : 'Keep at least one Khata book'}
                          aria-label={`Delete ${k.name}`}
                          className="flex h-9 w-9 items-center justify-center rounded-lg border border-rose-200 bg-white text-rose-600 active:bg-rose-50 disabled:cursor-not-allowed disabled:opacity-40"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
          {!canDeleteKhata && (
            <p className="text-[11px] text-slate-400">
              Keep at least one Khata book. Create another Khata to delete this one.
            </p>
          )}
        </div>

        {/* Backup & Restore */}
        <div className="space-y-2.5 rounded-xl border border-slate-200 p-3.5">
          <h4 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-700">
            <Database className="h-4 w-4 text-slate-500" /> {t('backupSection')}
          </h4>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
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
              disabled={backupBusy}
              onClick={handleDownloadMicroBackup}
              className="inline-flex min-h-[48px] items-center justify-center gap-1.5 rounded-xl border border-slate-200 px-3.5 py-2.5 text-xs font-semibold text-slate-700 active:bg-slate-50 disabled:opacity-60 sm:hover:bg-slate-50"
            >
              <Download className="h-4 w-4" />
              {backupBusy ? 'Compressing...' : t('downloadBackup')}
            </button>
            <button
              type="button"
              onClick={() => restoreInputRef.current?.click()}
              className="inline-flex min-h-[48px] items-center justify-center gap-1.5 rounded-xl border border-slate-200 px-3.5 py-2.5 text-xs font-semibold text-slate-700 active:bg-slate-50 sm:hover:bg-slate-50"
            >
              <RotateCcw className="h-4 w-4" />
              {t('restoreBackup')}
            </button>
            <button
              type="button"
              onClick={() => pdfConvertInputRef.current?.click()}
              className="inline-flex min-h-[48px] items-center justify-center gap-1.5 rounded-xl border border-slate-200 px-3.5 py-2.5 text-xs font-semibold text-slate-700 active:bg-slate-50 sm:hover:bg-slate-50"
            >
              <FileText className="h-4 w-4" />
              Open Backup as PDF
            </button>
            <input
              ref={restoreInputRef}
              type="file"
              accept=".gz,.json.gz,application/gzip,application/json,.json"
              className="sr-only"
              onChange={handleRestoreFile}
            />
            <input
              ref={pdfConvertInputRef}
              type="file"
              accept=".gz,.json.gz,application/gzip,application/json,.json"
              className="sr-only"
              onChange={handleConvertBackupToPdf}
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
