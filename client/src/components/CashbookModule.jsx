import React, { useMemo, useState } from 'react';
import { ArrowDownLeft, ArrowUpRight, Trash2, Wallet, X } from 'lucide-react';
import { formatDateTime, formatINR } from '../utils/format';
import BottomSheet from './BottomSheet';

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

  const openModal = (type) => {
    setModalType(type);
    setAmount('');
    setCategory(type === 'in' ? 'Sales' : 'Expense');
    setPaymentMode('Cash');
    setNotes('');
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    const num = Number(amount);
    if (!num || num <= 0) return;
    onAddEntry({
      entry_type: modalType,
      amount: num,
      category: category.trim() || 'General',
      payment_mode: paymentMode,
      notes,
    });
    setModalType(null);
    setAmount('');
    setNotes('');
  };

  return (
    <div className="space-y-3.5 sm:space-y-4">
      <div className="flex flex-col gap-2.5 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
        <div>
          <h2 className="text-lg font-bold text-slate-900">{t('dailyCashbook')}</h2>
          <p className="text-xs text-slate-500">{t('cashbookSubtitle')}</p>
        </div>
        <div className="grid grid-cols-2 gap-2 sm:flex">
          <button
            type="button"
            onClick={() => openModal('in')}
            className="inline-flex min-h-[46px] items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-bold text-white active:bg-emerald-700 sm:hover:bg-emerald-700"
          >
            <ArrowDownLeft className="h-4 w-4" />
            {t('cashIn')}
          </button>
          <button
            type="button"
            onClick={() => openModal('out')}
            className="inline-flex min-h-[46px] items-center justify-center gap-1.5 rounded-xl bg-rose-600 px-3.5 py-2 text-xs font-bold text-white active:bg-rose-700 sm:hover:bg-rose-700"
          >
            <ArrowUpRight className="h-4 w-4" />
            {t('cashOut')}
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 sm:gap-3">
        <div className="rounded-2xl border border-emerald-100 bg-white p-3 shadow-sm sm:p-3.5">
          <p className="text-[11px] font-medium text-slate-500">{t('totalIn')}</p>
          <p className="mt-1 break-words text-base font-bold tabular-nums text-emerald-600 sm:text-xl">
            {formatINR(totals.cashIn)}
          </p>
        </div>
        <div className="rounded-2xl border border-rose-100 bg-white p-3 shadow-sm sm:p-3.5">
          <p className="text-[11px] font-medium text-slate-500">{t('totalOut')}</p>
          <p className="mt-1 break-words text-base font-bold tabular-nums text-rose-600 sm:text-xl">
            {formatINR(totals.cashOut)}
          </p>
        </div>
        <div className="col-span-2 rounded-2xl border border-slate-200 bg-white p-3 shadow-sm sm:col-span-1 sm:p-3.5">
          <p className="text-[11px] font-medium text-slate-500">{t('cashInHand')}</p>
          <p
            className={`mt-1 break-words text-base font-bold tabular-nums sm:text-xl ${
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
              <li
                key={entry.id}
                className="flex items-start justify-between gap-5 px-3.5 py-3 sm:gap-3 sm:px-4"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-sm font-semibold text-slate-900">{entry.category}</span>
                    <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600">
                      {entry.payment_mode}
                    </span>
                  </div>
                  <p className="mt-0.5 break-words text-xs text-slate-500">
                    {formatDateTime(entry.entry_date)}
                    {entry.notes ? ` • ${entry.notes}` : ''}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-1.5 sm:gap-3">
                  <span
                    className={`whitespace-nowrap text-sm font-bold tabular-nums ${
                      entry.entry_type === 'in' ? 'text-emerald-600' : 'text-rose-600'
                    }`}
                  >
                    {entry.entry_type === 'in' ? '+' : '-'}
                    {formatINR(entry.amount)}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      if (window.confirm('Delete this cashbook entry?')) onDeleteEntry(entry.id);
                    }}
                    aria-label="Delete entry"
                    className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-300 active:bg-rose-50 active:text-rose-600 sm:hover:text-rose-600"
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
        <BottomSheet onClose={() => setModalType(null)} className="sm:max-w-md">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <h3
              className={`text-base font-bold ${
                modalType === 'in' ? 'text-emerald-600' : 'text-rose-600'
              }`}
            >
              {modalType === 'in' ? 'Add Cash In' : 'Add Cash Out'}
            </h3>
            <button
              type="button"
              onClick={() => setModalType(null)}
              aria-label="Close"
              className="-mr-1 flex h-10 w-10 items-center justify-center rounded-xl text-slate-400 active:bg-slate-100"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
          <form onSubmit={handleSubmit} className="mt-4 space-y-3.5">
            <div>
              <label className="block text-xs font-semibold text-slate-600" htmlFor="cash-amount">
                Amount (₹) *
              </label>
              <input
                id="cash-amount"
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
                <label className="block text-xs font-semibold text-slate-600" htmlFor="cash-category">
                  Category
                </label>
                <input
                  id="cash-category"
                  type="text"
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="mt-1 min-h-[48px] w-full rounded-xl border border-slate-200 px-3 py-2.5 text-base outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-100 sm:text-sm"
                />
              </div>
              <div className="min-w-0">
                <label className="block text-xs font-semibold text-slate-600" htmlFor="cash-mode">
                  Mode
                </label>
                <select
                  id="cash-mode"
                  value={paymentMode}
                  onChange={(e) => setPaymentMode(e.target.value)}
                  className="mt-1 min-h-[48px] w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-base outline-none focus:border-brand-500 sm:text-sm"
                >
                  <option value="Cash">Cash</option>
                  <option value="UPI">UPI</option>
                  <option value="Bank">Bank</option>
                </select>
              </div>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600" htmlFor="cash-notes">
                Notes
              </label>
              <input
                id="cash-notes"
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Optional remark"
                className="mt-1 min-h-[48px] w-full rounded-xl border border-slate-200 px-3 py-2.5 text-base outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-100 sm:text-sm"
              />
            </div>
            <button
              type="submit"
              className={`min-h-[52px] w-full rounded-xl py-3 text-sm font-bold text-white ${
                modalType === 'in'
                  ? 'bg-emerald-600 active:bg-emerald-700 sm:hover:bg-emerald-700'
                  : 'bg-rose-600 active:bg-rose-700 sm:hover:bg-rose-700'
              }`}
            >
              Save Cash Entry
            </button>
          </form>
        </BottomSheet>
      )}
    </div>
  );
}
