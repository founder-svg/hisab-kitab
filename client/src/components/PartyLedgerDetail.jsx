import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowDownLeft,
  ArrowUpRight,
  Phone,
  MessageCircle,
  Printer,
  Trash2,
  Paperclip,
  X,
  Upload,
  ExternalLink,
  Calendar,
} from 'lucide-react';
import {
  buildWhatsAppReminderUrl,
  dateSortValue,
  formatDateTime,
  formatINR,
  parseLocalDateTime,
  roundMoney,
  toLocalDateTimeInput,
} from '../utils/format';
import { cloudinaryDriveService } from '../services/cloudinaryDriveService';
import BottomSheet from './BottomSheet';

export default function PartyLedgerDetail({
  party,
  transactions,
  business,
  t,
  onBack,
  onAddTransaction,
  onDeleteTransaction,
  onDeleteParty,
  onNotify,
}) {
  const [entryModal, setEntryModal] = useState(null); // 'gave' | 'got' | null
  const [amount, setAmount] = useState('');
  const [notes, setNotes] = useState('');
  const [billNumber, setBillNumber] = useState('');
  const [paymentMode, setPaymentMode] = useState('Cash');
  const [txDate, setTxDate] = useState(() => toLocalDateTimeInput());
  const [file, setFile] = useState(null);
  const [uploading, setUploading] = useState(false);

  // Calculate running balance chronologically (oldest -> newest), then display newest first
  const { netBalance, rows } = useMemo(() => {
    const asc = [...transactions].sort((a, b) => dateSortValue(a.tx_date) - dateSortValue(b.tx_date));
    let running =
      party.opening_balance > 0
        ? party.opening_type === 'got'
          ? -Number(party.opening_balance)
          : Number(party.opening_balance)
        : 0;

    const computed = asc.map((tx) => {
      running = roundMoney(
        running + (tx.tx_type === 'gave' ? Number(tx.amount) || 0 : -(Number(tx.amount) || 0))
      );
      return { ...tx, runningBalance: running };
    });

    return {
      netBalance: roundMoney(running),
      rows: computed.reverse(),
    };
  }, [party, transactions]);

  const openModal = (type) => {
    setEntryModal(type);
    setAmount('');
    setNotes('');
    setBillNumber('');
    setPaymentMode('Cash');
    setTxDate(toLocalDateTimeInput());
    setFile(null);
  };

  const handleSaveEntry = async (e) => {
    e.preventDefault();
    const num = roundMoney(amount);
    if (!num || num <= 0 || uploading) return;

    setUploading(true);
    let attachmentUrl = '';
    let attachmentPublicId = '';
    let attachmentLocalOnly = false;
    let uploadWarning = '';

    if (file) {
      const res = await cloudinaryDriveService.uploadFile(file, {
        businessId: business?.id,
        category: 'Receipts',
        entityType: 'ledger',
        entityId: party.id,
        title: `${party.name} - ${entryModal === 'gave' ? 'You Gave' : 'You Got'} ₹${num}`,
      });
      if (res.error) {
        uploadWarning = res.error;
      } else if (res.data) {
        attachmentUrl = res.data.web_view_link;
        attachmentPublicId = res.data.drive_file_id;
        attachmentLocalOnly = res.data.drive_provider === 'local_cache';
        if (res.warning) uploadWarning = res.warning;
      }
    }

    onAddTransaction({
      party_id: party.id,
      tx_type: entryModal,
      amount: num,
      payment_mode: paymentMode,
      tx_date: parseLocalDateTime(txDate).toISOString(),
      notes,
      bill_number: billNumber,
      attachment_url: attachmentUrl,
      attachment_public_id: attachmentPublicId,
      attachment_local_only: attachmentLocalOnly,
    });

    setUploading(false);
    setEntryModal(null);
    if (uploadWarning) {
      onNotify?.(uploadWarning, 'error');
    } else {
      onNotify?.(
        `Saved ${entryModal === 'gave' ? 'You Gave' : 'You Got'} ${formatINR(num)}`,
        'success'
      );
    }
  };

  const isGet = netBalance > 0;
  const isGive = netBalance < 0;

  return (
    <div className="flex flex-col space-y-3.5 sm:space-y-4">
      {/* Header */}
      <div className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-sm sm:p-4">
        <div className="flex items-start gap-2.5 sm:items-center">
          <button
            type="button"
            onClick={onBack}
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-slate-200 text-slate-600 active:bg-slate-50 sm:hover:bg-slate-50"
            aria-label="Back to parties"
          >
            <ArrowLeft className="h-5 w-5" />
          </button>
          <div className="min-w-0 flex-1">
            <h2 className="truncate text-base font-bold text-slate-900 sm:text-lg">{party.name}</h2>
            <p className="truncate text-xs text-slate-500">
              {party.phone || 'No phone'}
              {party.address ? ` • ${party.address}` : ''}
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              if (window.confirm(`Archive "${party.name}"?`)) {
                onDeleteParty(party.id);
                onBack();
              }
            }}
            className="no-print flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-rose-200 text-rose-600 active:bg-rose-50 sm:hover:bg-rose-50"
            title="Archive party"
            aria-label="Archive party"
          >
            <Trash2 className="h-4 w-4" />
          </button>
        </div>

        {/* Action buttons: touch-friendly grid on mobile, inline row on desktop */}
        <div
          className={`no-print mt-3 grid gap-2 sm:flex sm:flex-wrap ${
            party.phone ? 'grid-cols-3' : 'grid-cols-2'
          }`}
        >
          {party.phone && (
            <a
              href={`tel:${party.phone}`}
              className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-slate-200 px-2 py-2 text-xs font-semibold text-slate-700 active:bg-slate-50 sm:px-3 sm:hover:bg-slate-50"
            >
              <Phone className="h-4 w-4 shrink-0" />
              <span className="truncate">{t('call')}</span>
            </a>
          )}
          <a
            href={buildWhatsAppReminderUrl({ party, balance: netBalance, business })}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-emerald-50 px-2 py-2 text-xs font-semibold text-emerald-700 ring-1 ring-emerald-200 active:bg-emerald-100 sm:px-3"
          >
            <MessageCircle className="h-4 w-4 shrink-0" />
            <span className="truncate">{t('remind')}</span>
          </a>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-slate-200 px-2 py-2 text-xs font-semibold text-slate-700 active:bg-slate-50 sm:px-3 sm:hover:bg-slate-50"
          >
            <Printer className="h-4 w-4 shrink-0" />
            <span className="truncate">{t('print')}</span>
          </button>
        </div>

        {/* Net Balance Banner */}
        <div
          className={`mt-3 flex flex-wrap items-center justify-between gap-x-2 gap-y-1 rounded-xl px-3.5 py-3 ${
            isGet
              ? 'bg-emerald-50 text-emerald-900'
              : isGive
              ? 'bg-rose-50 text-rose-900'
              : 'bg-slate-100 text-slate-700'
          }`}
        >
          <span className="text-xs font-semibold sm:text-sm">
            {isGet ? t('youWillGet') : isGive ? t('youWillGive') : t('settled')}
          </span>
          <span className="text-lg font-extrabold tabular-nums sm:text-xl">
            {formatINR(netBalance)}
          </span>
        </div>
      </div>

      {/* Desktop Action Buttons */}
      <div className="no-print hidden grid-cols-2 gap-3 sm:grid">
        <button
          type="button"
          onClick={() => openModal('gave')}
          className="flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-rose-600 py-3 text-sm font-bold text-white shadow-sm hover:bg-rose-700"
        >
          <ArrowUpRight className="h-5 w-5" />
          {t('youGaveBtn')}
        </button>
        <button
          type="button"
          onClick={() => openModal('got')}
          className="flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-emerald-600 py-3 text-sm font-bold text-white shadow-sm hover:bg-emerald-700"
        >
          <ArrowDownLeft className="h-5 w-5" />
          {t('youGotBtn')}
        </button>
      </div>

      {/* Ledger Entries */}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="flex items-center justify-between border-b border-slate-100 bg-slate-50 px-3.5 py-2.5 sm:px-4">
          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
            {t('entries')}
          </span>
          <span className="text-[11px] font-semibold text-slate-400">
            {rows.length} {rows.length === 1 ? 'entry' : 'entries'}
          </span>
        </div>

        {rows.length === 0 && !party.opening_balance ? (
          <div className="px-4 py-12 text-center text-sm text-slate-500">
            No transactions yet. Tap <strong>YOU GAVE ₹</strong> or <strong>YOU GOT ₹</strong>{' '}
            below.
          </div>
        ) : (
          <ul className="divide-y divide-slate-100">
            {rows.map((tx) => (
              <li
                key={tx.id}
                className="flex items-start justify-between gap-2.5 px-3.5 py-3 sm:gap-3 sm:px-4"
              >
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-semibold text-slate-800 sm:text-sm">
                    {formatDateTime(tx.tx_date)}
                  </p>
                  <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500 sm:text-xs">
                    <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-600">
                      {tx.payment_mode}
                    </span>
                    {tx.bill_number && <span>#{tx.bill_number}</span>}
                    {tx.notes && <span className="break-words">{tx.notes}</span>}
                  </div>
                  <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] font-medium text-slate-400">
                    <span className="tabular-nums">
                      Bal: {formatINR(tx.runningBalance)}{' '}
                      {tx.runningBalance >= 0 ? 'Get' : 'Give'}
                    </span>
                    {tx.attachment_url ? (
                      <a
                        href={tx.attachment_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 py-0.5 font-semibold text-brand-600"
                      >
                        <Paperclip className="h-3 w-3" />
                        Bill
                        <ExternalLink className="h-2.5 w-2.5" />
                      </a>
                    ) : tx.attachment_local_only ? (
                      <span
                        className="inline-flex items-center gap-1 rounded bg-amber-50 px-1.5 py-0.5 text-[10px] font-semibold text-amber-700"
                        title={t('syncBadgeLocal')}
                      >
                        <Paperclip className="h-2.5 w-2.5" />
                        {t('syncBadgeLocal')}
                      </span>
                    ) : null}
                    <button
                      type="button"
                      onClick={() => {
                        if (window.confirm('Delete this entry?')) {
                          onDeleteTransaction(tx.id);
                        }
                      }}
                      className="no-print inline-flex items-center gap-1 py-0.5 text-slate-400 active:text-rose-600"
                    >
                      <Trash2 className="h-3 w-3" />
                      Delete
                    </button>
                  </div>
                </div>

                <div className="shrink-0 text-right">
                  <span
                    className={`inline-block whitespace-nowrap rounded-lg px-2 py-1 text-sm font-bold tabular-nums sm:px-2.5 ${
                      tx.tx_type === 'gave'
                        ? 'bg-rose-50 text-rose-600'
                        : 'bg-emerald-50 text-emerald-600'
                    }`}
                  >
                    {formatINR(tx.amount)}
                  </span>
                  <p className="mt-0.5 text-[10px] font-medium text-slate-400">
                    {tx.tx_type === 'gave' ? t('youGaveCol') : t('youGotCol')}
                  </p>
                </div>
              </li>
            ))}

            {party.opening_balance > 0 && (
              <li className="flex items-center justify-between gap-3 bg-slate-50/60 px-3.5 py-3 text-xs text-slate-600 sm:px-4">
                <div>
                  <p className="font-medium text-slate-700">Opening Balance</p>
                  <p className="mt-0.5 text-[11px] text-slate-400">
                    {party.opening_type === 'gave' ? t('youWillGet') : t('youWillGive')}
                  </p>
                </div>
                <span
                  className={`shrink-0 font-bold tabular-nums ${
                    party.opening_type === 'gave' ? 'text-emerald-600' : 'text-rose-600'
                  }`}
                >
                  {formatINR(party.opening_balance)}
                </span>
              </li>
            )}
          </ul>
        )}
      </div>

      {/* Fixed Mobile Bottom Action Bar */}
      <div className="pb-safe no-print fixed inset-x-0 bottom-0 z-30 border-t border-slate-200 bg-white/95 px-3 pt-3 shadow-[0_-4px_16px_rgba(15,23,42,0.06)] backdrop-blur sm:hidden">
        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={() => openModal('gave')}
            className="flex min-h-[52px] items-center justify-center gap-1.5 rounded-xl bg-rose-600 px-2 py-3 text-sm font-bold text-white shadow-sm active:scale-[0.98]"
          >
            <ArrowUpRight className="h-5 w-5 shrink-0" />
            <span className="truncate">{t('youGaveBtn')}</span>
          </button>
          <button
            type="button"
            onClick={() => openModal('got')}
            className="flex min-h-[52px] items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-2 py-3 text-sm font-bold text-white shadow-sm active:scale-[0.98]"
          >
            <ArrowDownLeft className="h-5 w-5 shrink-0" />
            <span className="truncate">{t('youGotBtn')}</span>
          </button>
        </div>
      </div>

      {/* Add Transaction Modal */}
      {entryModal && (
        <BottomSheet onClose={() => setEntryModal(null)} className="sm:max-w-md">
          <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-3">
            <h3
              className={`min-w-0 truncate text-base font-bold ${
                entryModal === 'gave' ? 'text-rose-600' : 'text-emerald-600'
              }`}
            >
              {entryModal === 'gave'
                ? `You Gave ₹ to ${party.name}`
                : `You Got ₹ from ${party.name}`}
            </h3>
            <button
              type="button"
              onClick={() => setEntryModal(null)}
              aria-label="Close"
              className="-mr-1 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-slate-400 active:bg-slate-100"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          <form onSubmit={handleSaveEntry} className="mt-4 space-y-3.5">
            <div>
              <label className="block text-xs font-semibold text-slate-600" htmlFor="tx-amount">
                Amount (₹) *
              </label>
              <input
                id="tx-amount"
                type="number"
                required
                min="0.01"
                step="0.01"
                inputMode="decimal"
                enterKeyHint="done"
                autoFocus
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="0.00"
                className="mt-1 min-h-[56px] w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-2xl font-bold tabular-nums outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-100"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="min-w-0">
                <label className="block text-xs font-semibold text-slate-600" htmlFor="tx-mode">
                  Payment Mode
                </label>
                <select
                  id="tx-mode"
                  value={paymentMode}
                  onChange={(e) => setPaymentMode(e.target.value)}
                  className="mt-1 min-h-[48px] w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-base outline-none focus:border-brand-500 sm:text-sm"
                >
                  <option value="Cash">Cash</option>
                  <option value="UPI">UPI</option>
                  <option value="Bank Transfer">Bank Transfer</option>
                  <option value="Cheque">Cheque</option>
                  <option value="Card">Card</option>
                </select>
              </div>
              <div className="min-w-0">
                <label className="block text-xs font-semibold text-slate-600" htmlFor="tx-bill">
                  Bill / Ref No.
                </label>
                <input
                  id="tx-bill"
                  type="text"
                  value={billNumber}
                  onChange={(e) => setBillNumber(e.target.value)}
                  placeholder="Optional"
                  className="mt-1 min-h-[48px] w-full rounded-xl border border-slate-200 px-3 py-2.5 text-base outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-100 sm:text-sm"
                />
              </div>
            </div>

            <div>
              <label
                className="flex items-center gap-1 text-xs font-semibold text-slate-600"
                htmlFor="tx-date"
              >
                <Calendar className="h-3.5 w-3.5" /> Date &amp; Time
              </label>
              <input
                id="tx-date"
                type="datetime-local"
                value={txDate}
                onChange={(e) => setTxDate(e.target.value)}
                className="mt-1 min-h-[48px] w-full rounded-xl border border-slate-200 px-3 py-2 text-base outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-100 sm:text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600" htmlFor="tx-notes">
                Notes / Details
              </label>
              <input
                id="tx-notes"
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Enter item details or remark"
                className="mt-1 min-h-[48px] w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-base outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-100 sm:text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600">
                Attach Bill / Receipt (Cloudinary Drive)
              </label>
              <label className="mt-1 flex min-h-[48px] cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-slate-300 bg-slate-50 px-3 py-2.5 text-xs font-semibold text-slate-600 active:bg-slate-100">
                <Upload className="h-4 w-4 shrink-0 text-brand-600" />
                <span className="truncate">{file ? file.name : 'Choose Photo or PDF'}</span>
                <input
                  type="file"
                  accept="image/*,.pdf"
                  className="sr-only"
                  onChange={(e) => setFile(e.target.files?.[0] || null)}
                />
              </label>
            </div>

            <button
              type="submit"
              disabled={uploading}
              className={`min-h-[52px] w-full rounded-xl py-3 text-sm font-bold text-white shadow-sm transition disabled:opacity-60 ${
                entryModal === 'gave'
                  ? 'bg-rose-600 active:bg-rose-700 sm:hover:bg-rose-700'
                  : 'bg-emerald-600 active:bg-emerald-700 sm:hover:bg-emerald-700'
              }`}
            >
              {uploading ? 'Uploading & Saving...' : 'Save Entry'}
            </button>
          </form>
        </BottomSheet>
      )}
    </div>
  );
}
