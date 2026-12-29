import React, { useMemo, useState } from 'react';
import { ArrowDownLeft, ArrowUpRight, Trash2, Wallet, X } from 'lucide-react';
import { formatDateTime, formatINR } from '../utils/format';

export default function CashbookModule({ entries, t, onAddEntry, onDeleteEntry }) {
  const [modalType, setModalType] = useState(null); // 'in' | 'out' | null
  const [amount, setAmount] = useState('');
  const [category, setCategory] = useState('Sales');
  const [paymentMode, setPaymentMode] = useState('Cash');
  const [notes, setNotes] = useState('');

  const totals = useMemo(() => {
    let cashIn = 0;
    let cashOut = 0;
    entries.forEach((e) => {
      if (e.entry_type === 'in') cashIn += Number(e.amount) || 0;
      else cashOut += Number(e.amount) || 0;
    });
    return { cashIn, cashOut, balance: cashIn - cashOut };
  }, [entries]);

  const handleSubmit = (e) => {
    e.preventDefault();
    const num = Number(amount);
    if (!num || num <= 0) return;
    onAddEntry({
      entry_type: modalType,
      amount: num,
      category,
      payment_mode: paymentMode,
      notes,
    });
    setModalType(null);
    setAmount('');
    setNotes('');
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-slate-900">{t('dailyCashbook')}</h2>
          <p className="text-xs text-slate-500">{t('cashbookSubtitle')}</p>
        </div>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => setModalType('in')}
            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-emerald-700"
          >
            <ArrowDownLeft className="h-4 w-4" />
            {t('cashIn')}
          </button>
          <button
            type="button"
            onClick={() => setModalType('out')}
            className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-rose-700"
          >
            <ArrowUpRight className="h-4 w-4" />
            {t('cashOut')}
          </button>
        </div>
      </div>

      <div className="grid grid-cols-3 gap-3">
        <div className="rounded-2xl border border-emerald-100 bg-white p-3.5 shadow-sm">
          <p className="text-[11px] font-medium text-slate-500">{t('totalIn')}</p>
          <p className="mt-1 text-base font-bold text-emerald-600 sm:text-xl">
            {formatINR(totals.cashIn)}
          </p>
        </div>
        <div className="rounded-2xl border border-rose-100 bg-white p-3.5 shadow-sm">
          <p className="text-[11px] font-medium text-slate-500">{t('totalOut')}</p>
          <p className="mt-1 text-base font-bold text-rose-600 sm:text-xl">
            {formatINR(totals.cashOut)}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-sm">
          <p className="text-[11px] font-medium text-slate-500">{t('cashInHand')}</p>
          <p
            className={`mt-1 text-base font-bold sm:text-xl ${
              totals.balance >= 0 ? 'text-brand-700' : 'text-rose-600'
            }`}
          >
            {totals.balance < 0 ? '-' : ''}
            {formatINR(totals.balance)}
          </p>
        </div>
      </div>

      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        {entries.length === 0 ? (
          <div className="flex flex-col items-center py-12 text-center">
            <Wallet className="h-10 w-10 text-slate-300" />
            <p className="mt-2 text-sm font-medium text-slate-600">No cashbook entries yet</p>
          </div>
        ) : (
          <ul className="divide-y divide-slate-100">
            {entries.map((entry) => (
              <li key={entry.id} className="flex items-center justify-between gap-3 px-4 py-3">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-semibold text-slate-900">{entry.category}</span>
                    <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600">
                      {entry.payment_mode}
                    </span>
                  </div>
                  <p className="mt-0.5 text-xs text-slate-500">
                    {formatDateTime(entry.entry_date)}
                    {entry.notes ? ` • ${entry.notes}` : ''}
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  <span
                    className={`text-sm font-bold ${
                      entry.entry_type === 'in' ? 'text-emerald-600' : 'text-rose-600'
                    }`}
                  >
                    {entry.entry_type === 'in' ? '+' : '-'}
                    {formatINR(entry.amount)}
                  </span>
                  <button
                    type="button"
                    onClick={() => onDeleteEntry(entry.id)}
                    className="text-slate-300 hover:text-rose-600"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>

      {modalType && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/50 p-0 sm:items-center sm:p-4">
          <div className="w-full max-w-md rounded-t-2xl bg-white p-5 shadow-xl sm:rounded-2xl">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className={`text-base font-bold ${modalType === 'in' ? 'text-emerald-600' : 'text-rose-600'}`}>
                {modalType === 'in' ? 'Add Cash In' : 'Add Cash Out'}
              </h3>
              <button type="button" onClick={() => setModalType(null)} className="p-1 text-slate-400">
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleSubmit} className="mt-4 space-y-3">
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
                  className="mt-1 w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-lg font-bold outline-none focus:border-brand-500"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600">Category</label>
                  <input
                    type="text"
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-brand-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600">Mode</label>
                  <select
                    value={paymentMode}
                    onChange={(e) => setPaymentMode(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm"
                  >
                    <option value="Cash">Cash</option>
                    <option value="UPI">UPI</option>
                    <option value="Bank">Bank</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600">Notes</label>
                <input
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Optional remark"
                  className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-brand-500"
                />
              </div>
              <button
                type="submit"
                className={`w-full rounded-xl py-2.5 text-sm font-bold text-white ${
                  modalType === 'in' ? 'bg-emerald-600 hover:bg-emerald-700' : 'bg-rose-600 hover:bg-rose-700'
                }`}
              >
                Save Cash Entry
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
