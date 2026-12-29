import React, { useState } from 'react';
import { FilePlus2, FileText, Plus, Printer, Trash2, X } from 'lucide-react';
import { formatDate, formatINR } from '../utils/format';
import BottomSheet from './BottomSheet';

const EMPTY_ITEM = () => ({ name: '', qty: 1, rate: '' });

export default function BillsModule({ bills, parties, t, onAddBill, onDeleteBill }) {
  const [showCreate, setShowCreate] = useState(false);
  const [billType, setBillType] = useState('sale');
  const [partyId, setPartyId] = useState('');
  const [gstPercent, setGstPercent] = useState(0);
  const [paidAmount, setPaidAmount] = useState('');
  const [items, setItems] = useState([EMPTY_ITEM()]);
  const [postToLedger, setPostToLedger] = useState(true);

  const subtotal = items.reduce(
    (sum, it) => sum + (Number(it.qty) || 0) * (Number(it.rate) || 0),
    0
  );
  const gstAmount = (subtotal * (Number(gstPercent) || 0)) / 100;
  const totalAmount = subtotal + gstAmount;

  const resetForm = () => {
    setBillType('sale');
    setPartyId('');
    setGstPercent(0);
    setPaidAmount('');
    setItems([EMPTY_ITEM()]);
    setPostToLedger(true);
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    if (totalAmount <= 0) return;
    const selectedParty = parties.find((p) => p.id === partyId);
    onAddBill({
      bill_type: billType,
      party_id: partyId || null,
      party_name: selectedParty?.name || 'Walk-in Party',
      subtotal,
      gst_amount: gstAmount,
      total_amount: totalAmount,
      paid_amount: Number(paidAmount) || 0,
      items: items.filter((i) => i.name.trim()),
      post_to_ledger: postToLedger,
    });
    setShowCreate(false);
    resetForm();
  };

  return (
    <div className="space-y-3.5 sm:space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div>
          <h2 className="text-lg font-bold text-slate-900">{t('billsInvoices')}</h2>
          <p className="text-xs text-slate-500">{t('billsSubtitle')}</p>
        </div>
        <button
          type="button"
          onClick={() => setShowCreate(true)}
          className="inline-flex min-h-[46px] items-center justify-center gap-1.5 rounded-xl bg-brand-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-brand-700 active:scale-[0.99]"
        >
          <FilePlus2 className="h-4 w-4" />
          {t('newBill')}
        </button>
      </div>

      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        {bills.length === 0 ? (
          <div className="flex flex-col items-center py-12 text-center">
            <FileText className="h-10 w-10 text-slate-300" />
            <p className="mt-2 text-sm font-medium text-slate-600">No bills created yet</p>
          </div>
        ) : (
          <ul className="divide-y divide-slate-100">
            {bills.map((b) => (
              <li
                key={b.id}
                className="flex items-start justify-between gap-2 py-3 pl-3.5 pr-2 sm:items-center sm:gap-3 sm:px-4 sm:py-3.5"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-sm font-bold text-slate-900">{b.bill_number}</span>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                        b.status === 'paid'
                          ? 'bg-emerald-50 text-emerald-700'
                          : b.status === 'partial'
                          ? 'bg-amber-50 text-amber-700'
                          : 'bg-rose-50 text-rose-700'
                      }`}
                    >
                      {b.status}
                    </span>
                  </div>
                  <p className="mt-0.5 truncate text-[11px] text-slate-500 sm:text-xs">
                    {b.party_name} • {formatDate(b.bill_date || b.created_at)} •{' '}
                    {b.bill_type.toUpperCase()}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-0.5 sm:gap-2">
                  <div className="text-right">
                    <p className="whitespace-nowrap text-sm font-bold tabular-nums text-slate-900">
                      {formatINR(b.total_amount)}
                    </p>
                    <p className="whitespace-nowrap text-[10px] text-slate-400 sm:text-[11px]">
                      Paid {formatINR(b.paid_amount)}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-400 active:bg-slate-100 active:text-slate-700 sm:hover:bg-slate-100"
                    title="Print"
                    aria-label="Print bill"
                  >
                    <Printer className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (window.confirm(`Delete bill ${b.bill_number}?`)) onDeleteBill(b.id);
                    }}
                    className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-300 active:bg-rose-50 active:text-rose-600 sm:hover:text-rose-600"
                    title="Delete"
                    aria-label="Delete bill"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>

      {showCreate && (
        <BottomSheet onClose={() => setShowCreate(false)} className="sm:max-w-lg">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <h3 className="text-base font-bold text-slate-900">Create New Bill</h3>
            <button
              type="button"
              onClick={() => setShowCreate(false)}
              aria-label="Close"
              className="-mr-1 flex h-10 w-10 items-center justify-center rounded-xl text-slate-400 active:bg-slate-100"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          <form onSubmit={handleSubmit} className="mt-4 space-y-3.5">
            <div className="grid grid-cols-2 gap-3">
              <div className="min-w-0">
                <label className="block text-xs font-semibold text-slate-600" htmlFor="bill-type">
                  Bill Type
                </label>
                <select
                  id="bill-type"
                  value={billType}
                  onChange={(e) => setBillType(e.target.value)}
                  className="mt-1 min-h-[48px] w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-base outline-none focus:border-brand-500 sm:text-sm"
                >
                  <option value="sale">Sale Invoice</option>
                  <option value="purchase">Purchase Bill</option>
                </select>
              </div>
              <div className="min-w-0">
                <label className="block text-xs font-semibold text-slate-600" htmlFor="bill-party">
                  Party
                </label>
                <select
                  id="bill-party"
                  value={partyId}
                  onChange={(e) => setPartyId(e.target.value)}
                  className="mt-1 min-h-[48px] w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-base outline-none focus:border-brand-500 sm:text-sm"
                >
                  <option value="">Walk-in Party</option>
                  {parties.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-600">Items</span>
                <button
                  type="button"
                  onClick={() => setItems([...items, EMPTY_ITEM()])}
                  className="inline-flex min-h-[36px] items-center gap-1 rounded-lg px-2 text-xs font-semibold text-brand-600 active:bg-brand-50"
                >
                  <Plus className="h-3.5 w-3.5" /> Add Item
                </button>
              </div>
              {items.map((it, idx) => (
                <div
                  key={idx}
                  className="grid grid-cols-12 gap-2 rounded-xl bg-slate-50 p-2 sm:bg-transparent sm:p-0"
                >
                  <input
                    type="text"
                    required
                    placeholder="Item name"
                    aria-label="Item name"
                    value={it.name}
                    onChange={(e) => {
                      const next = [...items];
                      next[idx] = { ...next[idx], name: e.target.value };
                      setItems(next);
                    }}
                    className="col-span-12 min-h-[46px] rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-base outline-none focus:border-brand-500 sm:col-span-6 sm:min-h-0 sm:py-2 sm:text-sm"
                  />
                  <input
                    type="number"
                    min="1"
                    inputMode="numeric"
                    placeholder="Qty"
                    aria-label="Quantity"
                    value={it.qty}
                    onChange={(e) => {
                      const next = [...items];
                      next[idx] = { ...next[idx], qty: e.target.value };
                      setItems(next);
                    }}
                    className="col-span-4 min-h-[46px] rounded-xl border border-slate-200 bg-white px-2.5 py-2.5 text-base outline-none focus:border-brand-500 sm:col-span-2 sm:min-h-0 sm:px-2 sm:py-2 sm:text-sm"
                  />
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    inputMode="decimal"
                    required
                    placeholder="Rate ₹"
                    aria-label="Rate in rupees"
                    value={it.rate}
                    onChange={(e) => {
                      const next = [...items];
                      next[idx] = { ...next[idx], rate: e.target.value };
                      setItems(next);
                    }}
                    className="col-span-8 min-h-[46px] rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-base outline-none focus:border-brand-500 sm:col-span-4 sm:min-h-0 sm:py-2 sm:text-sm"
                  />
                </div>
              ))}
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="min-w-0">
                <label className="block text-xs font-semibold text-slate-600" htmlFor="bill-gst">
                  GST %
                </label>
                <select
                  id="bill-gst"
                  value={gstPercent}
                  onChange={(e) => setGstPercent(Number(e.target.value))}
                  className="mt-1 min-h-[48px] w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-base outline-none focus:border-brand-500 sm:text-sm"
                >
                  <option value={0}>0% (No GST)</option>
                  <option value={5}>5%</option>
                  <option value={12}>12%</option>
                  <option value={18}>18%</option>
                  <option value={28}>28%</option>
                </select>
              </div>
              <div className="min-w-0">
                <label className="block text-xs font-semibold text-slate-600" htmlFor="bill-paid">
                  Paid Now (₹)
                </label>
                <input
                  id="bill-paid"
                  type="number"
                  min="0"
                  step="0.01"
                  inputMode="decimal"
                  value={paidAmount}
                  onChange={(e) => setPaidAmount(e.target.value)}
                  placeholder="0"
                  className="mt-1 min-h-[48px] w-full rounded-xl border border-slate-200 px-3 py-2.5 text-base outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-100 sm:text-sm"
                />
              </div>
            </div>

            {partyId && (
              <label className="flex cursor-pointer items-center gap-2.5 rounded-xl border border-slate-200 p-3 text-xs font-medium text-slate-700 active:bg-slate-50">
                <input
                  type="checkbox"
                  checked={postToLedger}
                  onChange={(e) => setPostToLedger(e.target.checked)}
                  className="h-5 w-5 shrink-0 rounded border-slate-300 text-brand-600 accent-brand-600"
                />
                <span>Auto-add unpaid balance to Party Khata Ledger</span>
              </label>
            )}

            <div className="rounded-xl bg-slate-50 p-3 text-sm">
              <div className="flex justify-between text-slate-600">
                <span>Subtotal</span>
                <span className="tabular-nums">{formatINR(subtotal)}</span>
              </div>
              <div className="flex justify-between text-slate-600">
                <span>GST ({gstPercent}%)</span>
                <span className="tabular-nums">{formatINR(gstAmount)}</span>
              </div>
              <div className="mt-1 flex justify-between border-t border-slate-200 pt-1 font-bold text-slate-900">
                <span>Total Bill</span>
                <span className="tabular-nums">{formatINR(totalAmount)}</span>
              </div>
            </div>

            <button
              type="submit"
              className="min-h-[52px] w-full rounded-xl bg-brand-600 py-3 text-sm font-bold text-white hover:bg-brand-700 active:bg-brand-700"
            >
              Save Bill ({formatINR(totalAmount)})
            </button>
          </form>
        </BottomSheet>
      )}
    </div>
  );
}
