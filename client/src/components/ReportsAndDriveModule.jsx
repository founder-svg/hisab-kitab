import React, { useState } from 'react';
import { Download, ExternalLink, HardDrive, Printer, Trash2, Upload } from 'lucide-react';
import { downloadCsv, formatDate, formatINR, todayLocalISODate } from '../utils/format';
import { cloudinaryDriveService } from '../services/cloudinaryDriveService';
import { isCloudinaryConfigured } from '../config/cloudConfig';

export default function ReportsAndDriveModule({ summary, businessId, t, onNotify }) {
  // Re-read on every render so records pulled by GitHub sync appear instantly.
  const [, setDriveTick] = useState(0);
  const driveFiles = cloudinaryDriveService.listFiles(businessId);
  const [uploading, setUploading] = useState(false);
  const refreshDrive = () => setDriveTick((v) => v + 1);

  const stats = cloudinaryDriveService.getStorageStats(businessId);
  const cloudinaryActive = isCloudinaryConfigured();
  const parties = summary?.parties || [];

  const handleExportPartiesCsv = () => {
    const headers = ['Party Name', 'Type', 'Phone', 'You Gave', 'You Got', 'Net Balance', 'Status'];
    const rows = parties.map((p) => [
      p.name,
      p.party_type,
      p.phone || '',
      p.totalGave,
      p.totalGot,
      p.balance,
      p.balance > 0 ? "You'll Get" : p.balance < 0 ? "You'll Give" : 'Settled',
    ]);
    downloadCsv(
      `hisab-kitab-parties-${todayLocalISODate()}.csv`,
      headers,
      rows
    );
  };

  const handleUploadDrive = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploading(true);
    const res = await cloudinaryDriveService.uploadFile(file, {
      businessId,
      category: 'Documents',
      entityType: 'drive',
      title: file.name,
    });
    setUploading(false);
    if (res.error) {
      onNotify?.(res.error, 'error');
    } else {
      refreshDrive();
      onNotify?.('File saved to Drive!', 'success');
    }
  };

  const handleDeleteFile = (id) => {
    cloudinaryDriveService.deleteFile(id);
    refreshDrive();
  };

  return (
    <div className="space-y-4 sm:space-y-5">
      {/* Reports Section */}
      <div className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-sm sm:p-4">
        <div className="flex flex-col gap-2.5 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
          <div>
            <h2 className="text-lg font-bold text-slate-900">{t('partyLedgerReports')}</h2>
            <p className="text-xs text-slate-500">{t('reportsSubtitle')}</p>
          </div>
          <div className="no-print grid grid-cols-2 gap-2 sm:flex">
            <button
              type="button"
              onClick={handleExportPartiesCsv}
              className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-brand-600 px-3.5 py-2 text-xs font-semibold text-white active:bg-brand-700 sm:hover:bg-brand-700"
            >
              <Download className="h-4 w-4" />
              {t('exportCsv')}
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-slate-200 px-3.5 py-2 text-xs font-semibold text-slate-700 active:bg-slate-50 sm:hover:bg-slate-50"
            >
              <Printer className="h-4 w-4" />
              {t('printPdf')}
            </button>
          </div>
        </div>

        {/* Mobile cards */}
        <ul className="mt-3 divide-y divide-slate-100 sm:hidden">
          {parties.length === 0 ? (
            <li className="py-8 text-center text-xs text-slate-500">No party accounts yet.</li>
          ) : (
            parties.map((p) => (
              <li key={p.id} className="py-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-slate-900">{p.name}</p>
                    <p className="mt-0.5 text-[11px] uppercase text-slate-400">{p.party_type}</p>
                  </div>
                  <div className="shrink-0 text-right">
                    <p
                      className={`whitespace-nowrap text-sm font-bold tabular-nums ${
                        p.balance > 0
                          ? 'text-emerald-600'
                          : p.balance < 0
                          ? 'text-rose-600'
                          : 'text-slate-500'
                      }`}
                    >
                      {formatINR(p.balance)}
                    </p>
                    <p className="text-[10px] text-slate-400">
                      {p.balance > 0 ? 'You Will Get' : p.balance < 0 ? 'You Will Give' : 'Settled'}
                    </p>
                  </div>
                </div>
                <div className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 text-[11px] tabular-nums text-slate-500">
                  <span>
                    Gave: <span className="font-semibold text-rose-600">{formatINR(p.totalGave)}</span>
                  </span>
                  <span>
                    Got: <span className="font-semibold text-emerald-600">{formatINR(p.totalGot)}</span>
                  </span>
                </div>
              </li>
            ))
          )}
        </ul>

        {/* Desktop table */}
        <div className="mt-4 hidden overflow-x-auto sm:block">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-slate-500">
                <th className="py-2 pr-3">Party</th>
                <th className="px-2 py-2">Type</th>
                <th className="px-2 py-2 text-right">You Gave</th>
                <th className="px-2 py-2 text-right">You Got</th>
                <th className="py-2 pl-2 text-right">Net Balance</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {parties.map((p) => (
                <tr key={p.id}>
                  <td className="py-2.5 pr-3 font-semibold text-slate-800">{p.name}</td>
                  <td className="px-2 py-2.5 uppercase text-slate-500">{p.party_type}</td>
                  <td className="px-2 py-2.5 text-right tabular-nums text-rose-600">
                    {formatINR(p.totalGave)}
                  </td>
                  <td className="px-2 py-2.5 text-right tabular-nums text-emerald-600">
                    {formatINR(p.totalGot)}
                  </td>
                  <td
                    className={`py-2.5 pl-2 text-right font-bold tabular-nums ${
                      p.balance > 0
                        ? 'text-emerald-600'
                        : p.balance < 0
                        ? 'text-rose-600'
                        : 'text-slate-500'
                    }`}
                  >
                    {formatINR(p.balance)} {p.balance > 0 ? 'Get' : p.balance < 0 ? 'Give' : ''}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Cloudinary Drive Section */}
      <div className="no-print rounded-2xl border border-slate-200 bg-white p-3.5 shadow-sm sm:p-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-600">
              <HardDrive className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <h3 className="text-base font-bold text-slate-900">{t('cloudinaryDrive')}</h3>
              <p className="text-[11px] leading-relaxed text-slate-500 sm:text-xs">
                {stats.fileCount} files • {stats.usedMb} MB used of {stats.quotaGb} GB Free Pool •{' '}
                <span
                  className={
                    cloudinaryActive
                      ? 'font-semibold text-emerald-600'
                      : 'font-semibold text-amber-600'
                  }
                >
                  {cloudinaryActive ? 'Cloudinary Connected' : 'Local Cache Mode'}
                </span>
              </p>
            </div>
          </div>

          <label className="inline-flex min-h-[46px] cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-2.5 text-xs font-semibold text-white active:bg-slate-800 sm:hover:bg-slate-800">
            <Upload className="h-4 w-4" />
            <span>{uploading ? 'Uploading...' : t('uploadFile')}</span>
            <input
              type="file"
              className="sr-only"
              onChange={handleUploadDrive}
              disabled={uploading}
            />
          </label>
        </div>

        <div className="mt-4 divide-y divide-slate-100">
          {driveFiles.length === 0 ? (
            <p className="py-8 text-center text-xs text-slate-500">
              Receipts, bills, and uploaded documents will appear here.
            </p>
          ) : (
            driveFiles.map((f) => (
              <div
                key={f.id}
                className="flex items-center justify-between gap-2 py-2.5 sm:gap-3"
              >
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-slate-800">
                    {f.title || f.file_name}
                  </p>
                  <p className="truncate text-[11px] text-slate-400">
                    {f.folder_category} • {f.file_size_kb} KB •{' '}
                    {f.drive_provider === 'local_cache' ? t('syncBadgeLocal') : f.drive_provider} •{' '}
                    {formatDate(f.created_at)}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-0.5 sm:gap-2">
                  {f.web_view_link ? (
                    <a
                      href={f.web_view_link}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex h-10 w-10 items-center justify-center rounded-lg text-brand-600 active:bg-brand-50 sm:hover:bg-brand-50"
                      title="Open file"
                      aria-label="Open file"
                    >
                      <ExternalLink className="h-4 w-4" />
                    </a>
                  ) : (
                    <span
                      className="rounded-md bg-amber-50 px-1.5 py-0.5 text-[10px] font-semibold text-amber-700"
                      title={t('syncBadgeLocal')}
                    >
                      {t('syncBadgeLocal')}
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      if (window.confirm('Delete this file from drive list?')) handleDeleteFile(f.id);
                    }}
                    className="flex h-10 w-10 items-center justify-center rounded-lg text-slate-400 active:bg-rose-50 active:text-rose-600 sm:hover:text-rose-600"
                    title="Delete file"
                    aria-label="Delete file"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
