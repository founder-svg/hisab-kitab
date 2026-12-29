import React, { useState } from 'react';
import {
  Download,
  ExternalLink,
  HardDrive,
  Printer,
  Trash2,
  Upload,
} from 'lucide-react';
import { downloadCsv, formatDate, formatINR } from '../utils/format';
import { cloudinaryDriveService } from '../services/cloudinaryDriveService';
import { isCloudinaryConfigured } from '../config/cloudConfig';

export default function ReportsAndDriveModule({ summary, businessId, t, onNotify }) {
  const [driveFiles, setDriveFiles] = useState(() => cloudinaryDriveService.listFiles(businessId));
  const [uploading, setUploading] = useState(false);

  const stats = cloudinaryDriveService.getStorageStats(businessId);
  const cloudinaryActive = isCloudinaryConfigured();

  const handleExportPartiesCsv = () => {
    const headers = ['Party Name', 'Type', 'Phone', 'You Gave', 'You Got', 'Net Balance', 'Status'];
    const rows = (summary?.parties || []).map((p) => [
      p.name,
      p.party_type,
      p.phone || '',
      p.totalGave,
      p.totalGot,
      p.balance,
      p.balance > 0 ? "You'll Get" : p.balance < 0 ? "You'll Give" : 'Settled',
    ]);
    downloadCsv(`hisab-kitab-parties-${new Date().toISOString().slice(0, 10)}.csv`, headers, rows);
  };

  const handleUploadDrive = async (e) => {
    const file = e.target.files?.[0];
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
      setDriveFiles(cloudinaryDriveService.listFiles(businessId));
      onNotify?.('File saved to Drive!', 'success');
    }
  };

  const handleDeleteFile = (id) => {
    cloudinaryDriveService.deleteFile(id);
    setDriveFiles(cloudinaryDriveService.listFiles(businessId));
  };

  return (
    <div className="space-y-5">
      {/* Reports Section */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-slate-900">{t('partyLedgerReports')}</h2>
            <p className="text-xs text-slate-500">{t('reportsSubtitle')}</p>
          </div>
          <div className="flex gap-2 no-print">
            <button
              type="button"
              onClick={handleExportPartiesCsv}
              className="inline-flex items-center gap-1.5 rounded-xl bg-brand-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-brand-700"
            >
              <Download className="h-4 w-4" />
              {t('exportCsv')}
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <Printer className="h-4 w-4" />
              {t('printPdf')}
            </button>
          </div>
        </div>

        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-slate-500">
                <th className="py-2 pr-3">Party</th>
                <th className="py-2 px-2">Type</th>
                <th className="py-2 px-2 text-right">You Gave</th>
                <th className="py-2 px-2 text-right">You Got</th>
                <th className="py-2 pl-2 text-right">Net Balance</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {(summary?.parties || []).map((p) => (
                <tr key={p.id}>
                  <td className="py-2.5 pr-3 font-semibold text-slate-800">{p.name}</td>
                  <td className="py-2.5 px-2 uppercase text-slate-500">{p.party_type}</td>
                  <td className="py-2.5 px-2 text-right text-rose-600">{formatINR(p.totalGave)}</td>
                  <td className="py-2.5 px-2 text-right text-emerald-600">{formatINR(p.totalGot)}</td>
                  <td
                    className={`py-2.5 pl-2 text-right font-bold ${
                      p.balance > 0 ? 'text-emerald-600' : p.balance < 0 ? 'text-rose-600' : 'text-slate-500'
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
      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm no-print">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-50 text-brand-600">
              <HardDrive className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900">{t('cloudinaryDrive')}</h3>
              <p className="text-xs text-slate-500">
                {stats.fileCount} files • {stats.usedMb} MB used of {stats.quotaGb} GB Free Pool •{' '}
                <span className={cloudinaryActive ? 'font-semibold text-emerald-600' : 'font-semibold text-amber-600'}>
                  {cloudinaryActive ? 'Cloudinary Connected' : 'Local Cache Mode'}
                </span>
              </p>
            </div>
          </div>

          <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800">
            <Upload className="h-4 w-4" />
            <span>{uploading ? 'Uploading...' : t('uploadFile')}</span>
            <input type="file" className="hidden" onChange={handleUploadDrive} disabled={uploading} />
          </label>
        </div>

        <div className="mt-4 divide-y divide-slate-100">
          {driveFiles.length === 0 ? (
            <p className="py-8 text-center text-xs text-slate-500">
              Receipts, bills, and uploaded documents will appear here.
            </p>
          ) : (
            driveFiles.map((f) => (
              <div key={f.id} className="flex items-center justify-between gap-3 py-2.5">
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-slate-800">{f.title || f.file_name}</p>
                  <p className="text-[11px] text-slate-400">
                    {f.folder_category} • {f.file_size_kb} KB • {f.drive_provider} • {formatDate(f.created_at)}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  {f.web_view_link && (
                    <a
                      href={f.web_view_link}
                      target="_blank"
                      rel="noreferrer"
                      className="rounded-lg p-1.5 text-brand-600 hover:bg-brand-50"
                      title="Open file"
                    >
                      <ExternalLink className="h-4 w-4" />
                    </a>
                  )}
                  <button
                    type="button"
                    onClick={() => handleDeleteFile(f.id)}
                    className="rounded-lg p-1.5 text-slate-400 hover:text-rose-600"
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
