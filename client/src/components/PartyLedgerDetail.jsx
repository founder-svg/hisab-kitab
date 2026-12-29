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
import { buildWhatsAppReminderUrl, formatDateTime, formatINR } from '../utils/format';
import { cloudinaryDriveService } from '../services/cloudinaryDriveService';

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
  const [txDate, setTxDate] = useState(() => new Date().toISOString().slice(0, 16));
  const [file, setFile] = useState(null);
  const [uploading, setUploading] = useState(false);

  // Calculate running balance chronologically (oldest -> newest), then display newest first
  const { netBalance, rows } = useMemo(() => {
    const asc = [...transactions].sort((a, b) => new Date(a.tx_date) - new Date(b.tx_date));
    let running =
      party.opening_balance > 0
        ? party.opening_type === 'got'
          ? -Number(party.opening_balance)
          : Number(party.opening_balance)
        : 0;

    const computed = asc.map((tx) => {
      running += tx.tx_type === 'gave' ? Number(tx.amount) : -Number(tx.amount);
      return { ...tx, runningBalance: running };
    });

    return {
      netBalance: running,
      rows: computed.reverse(),
    };
  }, [party, transactions]);

  const openModal = (type) => {
    setEntryModal(type);
    setAmount('');
    setNotes('');
    setBillNumber('');
    setPaymentMode('Cash');
    setTxDate(new Date().toISOString().slice(0, 16));
    setFile(null);
  };

  const handleSaveEntry = async (e) => {
    e.preventDefault();
    const num = Number(amount);
    if (!num || num <= 0) return;

    setUploading(true);
    let attachmentUrl = '';
    let attachmentPublicId = '';

    if (file) {
      const res = await cloudinaryDriveService.uploadFile(file, {
        businessId: business?.id,
        category: 'Receipts',
        entityType: 'ledger',
        entityId: party.id,
        title: `${party.name} - ${entryModal === 'gave' ? 'You Gave' : 'You Got'} ₹${num}`,
      });
      if (res.error) {
        onNotify?.(res.error, 'error');
      } else if (res.data) {
        attachmentUrl = res.data.web_view_link;
        attachmentPublicId = res.data.drive_file_id;
      }
    }

    onAddTransaction({
      party_id: party.id,
      tx_type: entryModal,
      amount: num,
      payment_mode: paymentMode,
      tx_date: new Date(txDate).toISOString(),
      notes,
      bill_number: billNumber,
      attachment_url: attachmentUrl,
      attachment_public_id: attachmentPublicId,
    });

    setUploading(false);
    setEntryModal(null);
    onNotify?.(
      `Saved ${entryModal === 'gave' ? 'You Gave' : 'You Got'} ${formatINR(num)}`,
      'success'
    );
  };

  const isGet = netBalance > 0;
  const isGive = netBalance < 0;

  return (
    <div className="flex flex-col space-y-4 pb-24 sm:pb-6">
      {/* Header */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onBack}
              className="rounded-xl border border-slate-200 p-2 text-slate-600 hover:bg-slate-50"
              aria-label="Back to parties"
            >
              <ArrowLeft className="h-5 w-5" />
            </button>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-lg font-bold text-slate-900">{party.name}</h2>
                <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold uppercase text-slate-600">
                  {party.party_type}
                </span>
              </div>
              <p className="text-xs text-slate-500">
                {party.phone || 'No phone'} {party.address ? `• ${party.address}` : ''}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 no-print">
            {party.phone && (
              <a
                href={`tel:${party.phone}`}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                <Phone className="h-3.5 w-3.5" />
                {t('call')}
              </a>
            )}
            <a
              href={buildWhatsAppReminderUrl({ party, balance: netBalance, business })}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-700 ring-1 ring-emerald-200 hover:bg-emerald-100"
            >
              <MessageCircle className="h-3.5 w-3.5" />
              {t('remind')}
            </a>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <Printer className="h-3.5 w-3.5" />
              {t('print')}
            </button>
            <button
              type="button"
              onClick={() => {
                if (window.confirm(`Archive "${party.name}"?`)) {
                  onDeleteParty(party.id);
                  onBack();
                }
              }}
              className="rounded-xl border border-rose-200 p-2 text-rose-600 hover:bg-rose-50"
              title="Archive party"
            >
              <Trash2 className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Net Balance Banner */}
        <div
          className={`mt-4 flex items-center justify-between rounded-xl p-3.5 ${
            isGet
              ? 'bg-emerald-50 text-emerald-900'
              : isGive
              ? 'bg-rose-50 text-rose-900'
              : 'bg-slate-100 text-slate-700'
          }`}
        >
          <span className="text-sm font-semibold">
            {isGet ? t('youWillGet') : isGive ? t('youWillGive') : t('settled')}
          </span>
          <span className="text-xl font-extrabold">{formatINR(netBalance)}</span>
        </div>
      </div>

      {/* Desktop Action Buttons */}
      <div className="hidden grid-cols-2 gap-3 sm:grid no-print">
        <button
          type="button"
          onClick={() => openModal('gave')}
          className="flex items-center justify-center gap-2 rounded-xl bg-rose-600 py-3 text-sm font-bold text-white shadow-sm hover:bg-rose-700"
        >
          <ArrowUpRight className="h-5 w-5" />
          {t('youGaveBtn')}
        </button>
        <button
          type="button"
          onClick={() => openModal('got')}
          className="flex items-center justify-center gap-2 rounded-xl bg-emerald-600 py-3 text-sm font-bold text-white shadow-sm hover:bg-emerald-700"
        >
          <ArrowDownLeft className="h-5 w-5" />
          {t('youGotBtn')}
        </button>
      </div>

      {/* Ledger Entries Table / Cards */}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="grid grid-cols-12 border-b border-slate-100 bg-slate-50 px-4 py-2.5 text-[11px] font-bold uppercase tracking-wider text-slate-500">
          <div className="col-span-6">{t('entries')}</div>
          <div className="col-span-3 text-right text-rose-600">{t('youGaveCol')}</div>
          <div className="col-span-3 text-right text-emerald-600">{t('youGotCol')}</div>
        </div>

        {rows.length === 0 && !party.opening_balance ? (
          <div className="px-4 py-12 text-center text-sm text-slate-500">
            No transactions yet. Tap <strong>YOU GAVE ₹</strong> or <strong>YOU GOT ₹</strong> below.
          </div>
        ) : (
          <ul className="divide-y divide-slate-100">
            {rows.map((tx) => (
              <li key={tx.id} className="grid grid-cols-12 items-center gap-2 px-4 py-3 hover:bg-slate-50/70">
                <div className="col-span-6 min-w-0">
                  <p className="text-xs font-semibold text-slate-800">
                    {formatDateTime(tx.tx_date)}
                  </p>
                  <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
                    <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-600">
                      {tx.payment_mode}
                    </span>
                    {tx.bill_number && <span>#{tx.bill_number}</span>}
                    {tx.notes && <span className="truncate">{tx.notes}</span>}
                  </div>
                  <div className="mt-1 flex items-center gap-3">
                    <span className="text-[11px] font-medium text-slate-400">
                      Bal: {formatINR(tx.runningBalance)}{' '}
                      {tx.runningBalance >= 0 ? 'Get' : 'Give'}
                    </span>
                    {tx.attachment_url && (
                      <a
                        href={tx.attachment_url}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 text-[11px] font-semibold text-brand-600 hover:underline"
                      >
                        <Paperclip className="h-3 w-3" />
                        Bill
                        <ExternalLink className="h-2.5 w-2.5" />
                      </a>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        if (window.confirm('Delete this entry?')) {
                          onDeleteTransaction(tx.id);
                        }
                      }}
                      className="text-[11px] text-slate-400 hover:text-rose-600 no-print"
                    >
                      Delete
                    </button>
                  </div>
                </div>

                <div className="col-span-3 text-right">
                  {tx.tx_type === 'gave' && (
                    <span className="inline-block rounded-lg bg-rose-50 px-2.5 py-1 text-sm font-bold text-rose-600">
                      {formatINR(tx.amount)}
                    </span>
                  )}
                </div>

                <div className="col-span-3 text-right">
                  {tx.tx_type === 'got' && (
                    <span className="inline-block rounded-lg bg-emerald-50 px-2.5 py-1 text-sm font-bold text-emerald-600">
                      {formatINR(tx.amount)}
                    </span>
                  )}
                </div>
              </li>
            ))}

            {party.opening_balance > 0 && (
              <li className="grid grid-cols-12 items-center bg-slate-50/60 px-4 py-3 text-xs text-slate-600">
                <div className="col-span-6 font-medium">Opening Balance</div>
                <div className="col-span-3 text-right font-bold text-rose-600">
                  {party.opening_type === 'gave' ? formatINR(party.opening_balance) : ''}
                </div>
                <div className="col-span-3 text-right font-bold text-emerald-600">
                  {party.opening_type === 'got' ? formatINR(party.opening_balance) : ''}
                </div>
              </li>
            )}
          </ul>
        )}
      </div>

      {/* Fixed Mobile Bottom Action Bar */}
      <div className="fixed inset-x-0 bottom-16 z-30 border-t border-slate-200 bg-white/95 p-3 backdrop-blur sm:hidden no-print">
        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={() => openModal('gave')}
            className="flex items-center justify-center gap-1.5 rounded-xl bg-rose-600 py-3 text-sm font-bold text-white shadow-sm active:scale-[0.98]"
          >
            <ArrowUpRight className="h-4 w-4" />
            {t('youGaveBtn')}
          </button>
          <button
            type="button"
            onClick={() => openModal('got')}
            className="flex items-center justify-center gap-1.5 rounded-xl bg-emerald-600 py-3 text-sm font-bold text-white shadow-sm active:scale-[0.98]"
          >
            <ArrowDownLeft className="h-4 w-4" />
            {t('youGotBtn')}
          </button>
        </div>
      </div>

      {/* Add Transaction Modal */}
      {entryModal && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/50 p-0 sm:items-center sm:p-4">
          <div className="w-full max-w-md rounded-t-2xl bg-white p-5 shadow-xl sm:rounded-2xl">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3
                className={`text-base font-bold ${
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
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSaveEntry} className="mt-4 space-y-3.5">
              <div>
                <label className="block text-xs font-semibold text-slate-600">Amount (₹) *</label>
                <input
                  type="number"
                  required
                  autoFocus
                  min="0.01"
                  step="0.01"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  placeholder="0.00"
                  className="mt-1 w-full rounded-xl border border-slate-200 px-3.5 py-3 text-xl font-bold outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-100"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600">Payment Mode</label>
                  <select
                    value={paymentMode}
                    onChange={(e) => setPaymentMode(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm outline-none focus:border-brand-500"
                  >
                    <option value="Cash">Cash</option>
                    <option value="UPI">UPI</option>
                    <option value="Bank Transfer">Bank Transfer</option>
                    <option value="Cheque">Cheque</option>
                    <option value="Card">Card</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600">Bill / Ref No.</label>
                  <input
                    type="text"
                    value={billNumber}
                    onChange={(e) => setBillNumber(e.target.value)}
                    placeholder="Optional"
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-brand-500"
                  />
                </div>
              </div>

              <div>
                <label className="flex items-center gap-1 text-xs font-semibold text-slate-600">
                  <Calendar className="h-3.5 w-3.5" /> Date & Time
                </label>
                <input
                  type="datetime-local"
                  value={txDate}
                  onChange={(e) => setTxDate(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-brand-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600">Notes / Details</label>
                <input
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Enter item details or remark"
                  className="mt-1 w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm outline-none focus:border-brand-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600">
                  Attach Bill / Receipt (Cloudinary Drive)
                </label>
                <label className="mt-1 flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-slate-300 bg-slate-50 px-3 py-2.5 text-xs font-semibold text-slate-600 hover:bg-slate-100">
                  <Upload className="h-4 w-4 text-brand-600" />
                  <span>{file ? file.name : 'Choose Photo or PDF'}</span>
                  <input
                    type="file"
                    accept="image/*,.pdf"
                    className="hidden"
                    onChange={(e) => setFile(e.target.files?.[0] || null)}
                  />
                </label>
              </div>

              <button
                type="submit"
                disabled={uploading}
                className={`w-full rounded-xl py-3 text-sm font-bold text-white shadow-sm transition disabled:opacity-60 ${
                  entryModal === 'gave'
                    ? 'bg-rose-600 hover:bg-rose-700'
                    : 'bg-emerald-600 hover:bg-emerald-700'
                }`}
              >
                {uploading ? 'Uploading & Saving...' : 'Save Entry'}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
