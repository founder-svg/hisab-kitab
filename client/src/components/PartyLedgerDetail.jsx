import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowDownLeft,
  ArrowUpRight,
  CheckCircle2,
  Pencil,
  Trash2,
  Paperclip,
  X,
  Upload,
  ExternalLink,
  Calendar,
} from 'lucide-react';
import {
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
  onUpdateParty,
  onAddTransaction,
  onUpdateTransaction,
  onDeleteTransaction,
  onDeleteParty,
  onNotify,
}) {
  const [entryModal, setEntryModal] = useState(null); // 'gave' | 'got' | null
  const [editingTx, setEditingTx] = useState(null);
  const [amount, setAmount] = useState('');
  const [notes, setNotes] = useState('');
  const [billNumber, setBillNumber] = useState('');
  const [paymentMode, setPaymentMode] = useState('Cash');
  const [txDate, setTxDate] = useState(() => toLocalDateTimeInput());
  const [file, setFile] = useState(null);
  const [uploading, setUploading] = useState(false);

  const [showEditParty, setShowEditParty] = useState(false);
  const [partyForm, setPartyForm] = useState({ name: '' });

  // Calculate running balance chronologically (oldest -> newest), then display newest first
  // You Got     = You Will Give − You Will Get
  // Net Balance = You Got − Received
  const { netBalance, youGotValue, totalGive, totalGet, totalReceived, rows } = useMemo(() => {
    const asc = [...transactions].sort((a, b) => dateSortValue(a.tx_date) - dateSortValue(b.tx_date));
    let give = party.opening_balance > 0 && party.opening_type !== 'got' ? Number(party.opening_balance) : 0;
    let get = party.opening_balance > 0 && party.opening_type === 'got' ? Number(party.opening_balance) : 0;
    let received = 0;
    let running = roundMoney(give - get - received);

    const computed = asc.map((tx) => {
      const amt = Number(tx.amount) || 0;
      if (tx.tx_type === 'gave') give += amt;
      else if (tx.tx_type === 'received') received += amt;
      else get += amt;
      running = roundMoney(give - get - received);
      return { ...tx, runningBalance: running };
    });

    const roundedGive = roundMoney(give);
    const roundedGet = roundMoney(get);
    const roundedReceived = roundMoney(received);
    const youGot = roundMoney(roundedGive - roundedGet);
    return {
      totalGive: roundedGive,
      totalGet: roundedGet,
      totalReceived: roundedReceived,
      youGotValue: youGot,
      netBalance: roundMoney(youGot - roundedReceived),
      rows: computed.reverse(),
    };
  }, [party, transactions]);

  const txTypeLabel = (type) =>
    type === 'gave' ? t('youGaveCol') : type === 'received' ? t('youGot') : t('youGotCol');

  const openModal = (type) => {
    setEditingTx(null);
    setEntryModal(type);
    setAmount('');
    setNotes('');
    setBillNumber('');
    setPaymentMode('Cash');
    setTxDate(toLocalDateTimeInput());
    setFile(null);
  };

  const openEditTxModal = (tx) => {
    setEditingTx(tx);
    const validType = ['gave', 'got', 'received'].includes(tx.tx_type) ? tx.tx_type : 'gave';
    setEntryModal(validType);
    setAmount(String(tx.amount ?? ''));
    setNotes(tx.notes || '');
    setBillNumber(tx.bill_number || '');
    setPaymentMode(tx.payment_mode || 'Cash');
    setTxDate(toLocalDateTimeInput(tx.tx_date || new Date()));
    setFile(null);
  };

  const closeEntryModal = () => {
    setEntryModal(null);
    setEditingTx(null);
  };

  const openEditPartyModal = () => {
    setPartyForm({ name: party.name || '' });
    setShowEditParty(true);
  };

  const handleSaveParty = (e) => {
    e.preventDefault();
    const cleanName = partyForm.name.trim();
    if (!cleanName) return;
    onUpdateParty?.(party.id, { name: cleanName });
    setShowEditParty(false);
    onNotify?.(t('customerUpdated'), 'success');
  };

  const handleSaveEntry = async (e) => {
    e.preventDefault();
    const num = roundMoney(amount);
    if (!num || num <= 0 || uploading) return;

    setUploading(true);
    let attachmentUrl = editingTx?.attachment_url || '';
    let attachmentPublicId = editingTx?.attachment_public_id || '';
    let attachmentLocalOnly = Boolean(editingTx?.attachment_local_only);
    let uploadWarning = '';

    if (file) {
      const res = await cloudinaryDriveService.uploadFile(file, {
        businessId: business?.id,
        category: 'Receipts',
        entityType: 'ledger',
        entityId: party.id,
        title: `${party.name} - ${txTypeLabel(entryModal)} ₹${num}`,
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

    const payload = {
      tx_type: entryModal,
      amount: num,
      payment_mode: paymentMode,
      tx_date: parseLocalDateTime(txDate).toISOString(),
      notes,
      bill_number: billNumber,
      attachment_url: attachmentUrl,
      attachment_public_id: attachmentPublicId,
      attachment_local_only: attachmentLocalOnly,
    };

    if (editingTx) {
      onUpdateTransaction?.(editingTx.id, payload);
    } else {
      onAddTransaction({
        party_id: party.id,
        ...payload,
      });
    }

    setUploading(false);
    closeEntryModal();
    if (uploadWarning) {
      onNotify?.(uploadWarning, 'error');
    } else if (editingTx) {
      onNotify?.(t('entryUpdated'), 'success');
    } else {
      onNotify?.(`Saved ${txTypeLabel(entryModal)} ${formatINR(num)}`, 'success');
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
          </div>
          <button
            type="button"
            onClick={openEditPartyModal}
            className="no-print flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-slate-200 text-slate-600 active:bg-slate-50 sm:hover:bg-slate-50"
            title={t('editCustomer')}
            aria-label={t('editCustomer')}
          >
            <Pencil className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => {
              if (window.confirm(`${t('confirmArchiveCustomer')} (${party.name})`)) {
                onDeleteParty(party.id);
                onBack();
              }
            }}
            className="no-print flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-rose-200 text-rose-600 active:bg-rose-50 sm:hover:bg-rose-50"
            title="Archive customer"
            aria-label="Archive customer"
          >
            <Trash2 className="h-4 w-4" />
          </button>
        </div>

        {/* Highlighted Tally Blocks: You Will Give, You Will Get, You Got, Net Balance */}
        <div className="mt-3.5 space-y-2.5">
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 sm:gap-3">
            <div className="rounded-2xl border border-rose-200 bg-rose-50/70 p-3 shadow-sm">
              <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-rose-700">
                <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-rose-100 text-rose-600">
                  <ArrowUpRight className="h-3 w-3" />
                </span>
                <span className="truncate">{t('youWillGive')}</span>
              </div>
              <p className="mt-1.5 break-words text-lg font-extrabold tabular-nums text-rose-700 sm:text-xl">
                {formatINR(totalGive)}
              </p>
            </div>

            <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-3 shadow-sm">
              <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-emerald-700">
                <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-emerald-600">
                  <ArrowDownLeft className="h-3 w-3" />
                </span>
                <span className="truncate">{t('youWillGet')}</span>
              </div>
              <p className="mt-1.5 break-words text-lg font-extrabold tabular-nums text-emerald-700 sm:text-xl">
                {formatINR(totalGet)}
              </p>
            </div>

            <div className="rounded-2xl border border-sky-200 bg-sky-50/70 p-3 shadow-sm">
              <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-sky-700">
                <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-sky-100 text-sky-600">
                  <CheckCircle2 className="h-3 w-3" />
                </span>
                <span className="truncate">{t('youGot')}</span>
              </div>
              <p
                className={`mt-1.5 break-words text-lg font-extrabold tabular-nums sm:text-xl ${
                  youGotValue < 0 ? 'text-rose-700' : 'text-sky-700'
                }`}
              >
                {youGotValue < 0 ? '-' : ''}
                {formatINR(youGotValue)}
              </p>
              {totalReceived > 0 && (
                <p className="mt-0.5 text-[10px] font-semibold tabular-nums text-sky-600">
                  Received: {formatINR(totalReceived)}
                </p>
              )}
            </div>

            <div
              className={`rounded-2xl border-2 p-3 shadow-sm ${
                isGet
                  ? 'border-emerald-400 bg-emerald-50 text-emerald-900'
                  : isGive
                  ? 'border-rose-400 bg-rose-50 text-rose-900'
                  : 'border-slate-300 bg-slate-100 text-slate-800'
              }`}
            >
              <div className="flex items-center justify-between gap-1">
                <span className="truncate text-[10px] font-bold uppercase tracking-wider opacity-80">
                  {isGet || isGive ? t('netBalance') : t('settled')}
                </span>
              </div>
              <p className="mt-1.5 break-words text-xl font-extrabold tabular-nums sm:text-2xl">
                {isGive ? '-' : ''}
                {formatINR(netBalance)}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-x-1.5 gap-y-1 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-[11px] font-semibold tabular-nums text-slate-600">
            <span className="text-rose-700">
              {t('youWillGive')} {formatINR(totalGive)}
            </span>
            <span className="text-slate-400">−</span>
            <span className="text-emerald-700">
              {t('youWillGet')} {formatINR(totalGet)}
            </span>
            <span className="text-slate-400">=</span>
            <span className="text-sky-700">
              {t('youGot')} {youGotValue < 0 ? '-' : ''}
              {formatINR(youGotValue)}
            </span>
            {totalReceived > 0 && (
              <>
                <span className="text-slate-400">−</span>
                <span className="text-sky-700">Received {formatINR(totalReceived)}</span>
                <span className="text-slate-400">=</span>
              </>
            )}
            <span
              className={`rounded-md px-1.5 py-0.5 font-extrabold ${
                isGet
                  ? 'bg-emerald-100 text-emerald-800'
                  : isGive
                  ? 'bg-rose-100 text-rose-800'
                  : 'bg-slate-200 text-slate-800'
              }`}
            >
              {t('netBalance')}: {isGive ? '-' : ''}
              {formatINR(netBalance)}
            </span>
          </div>
        </div>
      </div>

      {/* Desktop Action Buttons */}
      <div className="no-print hidden grid-cols-3 gap-3 sm:grid">
        <button
          type="button"
          onClick={() => openModal('gave')}
          className="flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-rose-600 px-3 py-3 text-sm font-bold text-white shadow-sm hover:bg-rose-700"
        >
          <ArrowUpRight className="h-5 w-5 shrink-0" />
          <span className="truncate">{t('youGaveBtn')}</span>
        </button>
        <button
          type="button"
          onClick={() => openModal('got')}
          className="flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-emerald-600 px-3 py-3 text-sm font-bold text-white shadow-sm hover:bg-emerald-700"
        >
          <ArrowDownLeft className="h-5 w-5 shrink-0" />
          <span className="truncate">{t('youGotBtn')}</span>
        </button>
        <button
          type="button"
          onClick={() => openModal('received')}
          className="flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-sky-600 px-3 py-3 text-sm font-bold text-white shadow-sm hover:bg-sky-700"
        >
          <CheckCircle2 className="h-5 w-5 shrink-0" />
          <span className="truncate">{t('youReceivedBtn')}</span>
        </button>
      </div>

      {/* Ledger Entries */}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="flex items-center justify-between border-b border-slate-100 bg-slate-50 px-3.5 py-2.5 sm:px-4">
          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
            {t('entries')}
          </span>
          <span className="text-[11px] font-semibold text-slate-400">
            {rows.length} {rows.length === 1 ? t('entrySingular') : t('entryPlural')}
          </span>
        </div>

        {rows.length === 0 && !party.opening_balance ? (
          <div className="px-4 py-12 text-center text-sm text-slate-500">
            {t('noTransactionsYet')}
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
                      {t('netBalance')}: {tx.runningBalance < 0 ? '-' : ''}
                      {formatINR(tx.runningBalance)}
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
                      onClick={() => openEditTxModal(tx)}
                      className="no-print inline-flex items-center gap-1 py-0.5 text-slate-400 active:text-brand-600 sm:hover:text-brand-600"
                    >
                      <Pencil className="h-3 w-3" />
                      {t('edit')}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (window.confirm(t('confirmDeleteEntry'))) {
                          onDeleteTransaction(tx.id);
                        }
                      }}
                      className="no-print inline-flex items-center gap-1 py-0.5 text-slate-400 active:text-rose-600"
                    >
                      <Trash2 className="h-3 w-3" />
                      {t('delete')}
                    </button>
                  </div>
                </div>

                <div className="shrink-0 text-right">
                  <span
                    className={`inline-block whitespace-nowrap rounded-lg px-2 py-1 text-sm font-bold tabular-nums sm:px-2.5 ${
                      tx.tx_type === 'gave'
                        ? 'bg-rose-50 text-rose-600'
                        : tx.tx_type === 'received'
                        ? 'bg-sky-50 text-sky-600'
                        : 'bg-emerald-50 text-emerald-600'
                    }`}
                  >
                    {formatINR(tx.amount)}
                  </span>
                  <p className="mt-0.5 text-[10px] font-medium text-slate-400">
                    {txTypeLabel(tx.tx_type)}
                  </p>
                </div>
              </li>
            ))}

            {party.opening_balance > 0 && (
              <li className="flex items-center justify-between gap-3 bg-slate-50/60 px-3.5 py-3 text-xs text-slate-600 sm:px-4">
                <div>
                  <p className="font-medium text-slate-700">{t('openingBalance')}</p>
                  <p className="mt-0.5 text-[11px] text-slate-400">
                    {party.opening_type === 'got' ? t('youWillGet') : t('youWillGive')}
                  </p>
                </div>
                <span
                  className={`shrink-0 font-bold tabular-nums ${
                    party.opening_type === 'got' ? 'text-emerald-600' : 'text-rose-600'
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
      <div className="pb-safe no-print fixed inset-x-0 bottom-0 z-30 border-t border-slate-200 bg-white/95 px-2.5 pt-2.5 shadow-[0_-4px_16px_rgba(15,23,42,0.06)] backdrop-blur sm:hidden">
        <div className="grid grid-cols-3 gap-2">
          <button
            type="button"
            onClick={() => openModal('gave')}
            className="flex min-h-[52px] flex-col items-center justify-center gap-0.5 rounded-xl bg-rose-600 px-1.5 py-2 text-[11px] font-bold leading-tight text-white shadow-sm active:scale-[0.98]"
          >
            <ArrowUpRight className="h-4 w-4 shrink-0" />
            <span className="max-w-full truncate">Give ₹</span>
          </button>
          <button
            type="button"
            onClick={() => openModal('got')}
            className="flex min-h-[52px] flex-col items-center justify-center gap-0.5 rounded-xl bg-emerald-600 px-1.5 py-2 text-[11px] font-bold leading-tight text-white shadow-sm active:scale-[0.98]"
          >
            <ArrowDownLeft className="h-4 w-4 shrink-0" />
            <span className="max-w-full truncate">Get ₹</span>
          </button>
          <button
            type="button"
            onClick={() => openModal('received')}
            className="flex min-h-[52px] flex-col items-center justify-center gap-0.5 rounded-xl bg-sky-600 px-1.5 py-2 text-[11px] font-bold leading-tight text-white shadow-sm active:scale-[0.98]"
          >
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span className="max-w-full truncate">{t('youReceivedBtn')}</span>
          </button>
        </div>
      </div>

      {/* Add / Edit Transaction Modal */}
      {entryModal && (
        <BottomSheet onClose={closeEntryModal} className="sm:max-w-md">
          <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-3">
            <h3
              className={`min-w-0 truncate text-base font-bold ${
                entryModal === 'gave'
                  ? 'text-rose-600'
                  : entryModal === 'received'
                  ? 'text-sky-600'
                  : 'text-emerald-600'
              }`}
            >
              {editingTx
                ? `${t('editEntry')} — ${party.name}`
                : `${txTypeLabel(entryModal)} ₹ — ${party.name}`}
            </h3>
            <button
              type="button"
              onClick={closeEntryModal}
              aria-label="Close"
              className="-mr-1 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-slate-400 active:bg-slate-100"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          <form onSubmit={handleSaveEntry} className="mt-4 space-y-3.5">
            {editingTx && (
              <div className="grid grid-cols-3 gap-1.5 rounded-xl bg-slate-100 p-1">
                <button
                  type="button"
                  onClick={() => setEntryModal('gave')}
                  className={`min-h-[40px] rounded-lg px-1 text-[11px] font-bold transition ${
                    entryModal === 'gave'
                      ? 'bg-rose-600 text-white shadow-sm'
                      : 'text-slate-600'
                  }`}
                >
                  You Will Give
                </button>
                <button
                  type="button"
                  onClick={() => setEntryModal('got')}
                  className={`min-h-[40px] rounded-lg px-1 text-[11px] font-bold transition ${
                    entryModal === 'got'
                      ? 'bg-emerald-600 text-white shadow-sm'
                      : 'text-slate-600'
                  }`}
                >
                  You Will Get
                </button>
                <button
                  type="button"
                  onClick={() => setEntryModal('received')}
                  className={`min-h-[40px] rounded-lg px-1 text-[11px] font-bold transition ${
                    entryModal === 'received'
                      ? 'bg-sky-600 text-white shadow-sm'
                      : 'text-slate-600'
                  }`}
                >
                  You Got
                </button>
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-slate-600" htmlFor="tx-amount">
                {t('amountLabel')}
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
                  {t('paymentModeLabel')}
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
                  <option value="Opening">Opening</option>
                </select>
              </div>
              <div className="min-w-0">
                <label className="block text-xs font-semibold text-slate-600" htmlFor="tx-bill">
                  {t('billRefLabel')}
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
                <Calendar className="h-3.5 w-3.5" /> {t('dateTimeLabel')}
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
                {t('notesLabel')}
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
                {t('attachReceiptLabel')}
              </label>
              <label className="mt-1 flex min-h-[48px] cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-slate-300 bg-slate-50 px-3 py-2.5 text-xs font-semibold text-slate-600 active:bg-slate-100">
                <Upload className="h-4 w-4 shrink-0 text-brand-600" />
                <span className="truncate">{file ? file.name : t('chooseFile')}</span>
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
                  : entryModal === 'received'
                  ? 'bg-sky-600 active:bg-sky-700 sm:hover:bg-sky-700'
                  : 'bg-emerald-600 active:bg-emerald-700 sm:hover:bg-emerald-700'
              }`}
            >
              {uploading ? t('savingEntry') : editingTx ? t('saveChanges') : t('saveEntry')}
            </button>
          </form>
        </BottomSheet>
      )}

      {/* Edit Customer Modal */}
      {showEditParty && (
        <BottomSheet onClose={() => setShowEditParty(false)} className="sm:max-w-md">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <h3 className="text-base font-bold text-slate-900">{t('editCustomer')}</h3>
            <button
              type="button"
              onClick={() => setShowEditParty(false)}
              aria-label="Close"
              className="-mr-1 flex h-10 w-10 items-center justify-center rounded-xl text-slate-400 active:bg-slate-100"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
          <form onSubmit={handleSaveParty} className="mt-4 space-y-3.5">
            <div>
              <label className="block text-xs font-semibold text-slate-600" htmlFor="edit-party-name">
                {t('customerNameLabel')}
              </label>
              <input
                id="edit-party-name"
                type="text"
                required
                autoComplete="off"
                value={partyForm.name}
                onChange={(e) => setPartyForm({ ...partyForm, name: e.target.value })}
                className="mt-1 min-h-[48px] w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-base outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-100 sm:text-sm"
              />
            </div>
            <div className="flex gap-2 pb-1 pt-1">
              <button
                type="button"
                onClick={() => setShowEditParty(false)}
                className="min-h-[48px] flex-1 rounded-xl border border-slate-200 text-sm font-semibold text-slate-600 active:bg-slate-50"
              >
                {t('cancel')}
              </button>
              <button
                type="submit"
                className="min-h-[48px] flex-1 rounded-xl bg-brand-600 text-sm font-bold text-white active:bg-brand-700"
              >
                {t('saveChanges')}
              </button>
            </div>
          </form>
        </BottomSheet>
      )}
    </div>
  );
}
