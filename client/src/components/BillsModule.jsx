import React, { useState } from 'react';
import { FilePlus2, FileText, Plus, Printer, Trash2, X } from 'lucide-react';
import { formatDate, formatINR } from '../utils/format';

export default function BillsModule({ bills, parties, onAddBill, onDeleteBill }) {
  const [showCreate, setShowCreate] = useState(false);
  const [billType, setBillType] = useState('sale');
  const [partyId, setPartyId] = useState('');
  const [gstPercent, setGstPercent] = useState(0);
  const [paidAmount, setPaidAmount] = useState('');
  const [items, setItems] = useState([{ name: '', qty: 1, rate: '' }]);
  const [postToLedger, setPostToLedger] = useState(true);

  const subtotal = items.reduce(
    (sum, it) => sum + (Number(it.qty) || 0) * (Number(it.rate) || 0),
    0
  );
  const gstAmount = (subtotal * (Number(gstPercent) || 0)) / 100;
  const totalAmount = subtotal + gstAmount;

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
    setItems([{ name: '', qty: 1, rate: '' }]);
    setPaidAmount('');
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-lg font-bold text-slate-900">Bills & Invoices</h2>
          <p className="text-xs text-slate-500">Create bills & auto-update party Khata balance</p>
        </div>
        <button
          type="button"
          onClick={() => setShowCreate(true)}
          className="inline-flex items-center gap-1.5 rounded-xl bg-brand-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-brand-700"
        >
          <FilePlus2 className="h-4 w-4" />
          New Bill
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
              <li key={b.id} className="flex items-center justify-between gap-3 px-4 py-3.5">
                <div>
                  <div className="flex items-center gap-2">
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
                  <p className="mt-0.5 text-xs text-slate-500">
                    {b.party_name} • {formatDate(b.bill_date)} • {b.bill_type.toUpperCase()}
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  <div className="text-right">
                    <p className="text-sm font-bold text-slate-900">{formatINR(b.total_amount)}</p>
                    <p className="text-[11px] text-slate-400">Paid {formatINR(b.paid_amount)}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                    title="Print"
                  >
                    <Printer className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteBill(b.id)}
                    className="rounded-lg p-1.5 text-slate-300 hover:text-rose-600"
                    title="Delete"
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
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/50 p-0 sm:items-center sm:p-4">
          <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-t-2xl bg-white p-5 shadow-xl sm:rounded-2xl">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-base font-bold text-slate-900">Create New Bill</h3>
              <button type="button" onClick={() => setShowCreate(false)} className="p-1 text-slate-400">
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="mt-4 space-y-3.5">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600">Bill Type</label>
                  <select
                    value={billType}
                    onChange={(e) => setBillType(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm"
                  >
                    <option value="sale">Sale Invoice</option>
                    <option value="purchase">Purchase Bill</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600">Party</label>
                  <select
                    value={partyId}
                    onChange={(e) => setPartyId(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm"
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
                  <label className="text-xs font-semibold text-slate-600">Items</label>
                  <button
                    type="button"
                    onClick={() => setItems([...items, { name: '', qty: 1, rate: '' }])}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-brand-600"
                  >
                    <Plus className="h-3.5 w-3.5" /> Add Item
                  </button>
                </div>
                {items.map((it, idx) => (
                  <div key={idx} className="grid grid-cols-12 gap-2">
                    <input
                      type="text"
                      required
                      placeholder="Item name"
                      value={it.name}
                      onChange={(e) => {
                        const next = [...items];
                        next[idx].name = e.target.value;
                        setItems(next);
                      }}
                      className="col-span-6 rounded-xl border border-slate-200 px-3 py-2 text-sm"
                    />
                    <input
                      type="number"
                      min="1"
                      placeholder="Qty"
                      value={it.qty}
                      onChange={(e) => {
                        const next = [...items];
                        next[idx].qty = e.target.value;
                        setItems(next);
                      }}
                      className="col-span-2 rounded-xl border border-slate-200 px-2 py-2 text-sm"
                    />
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      required
                      placeholder="Rate ₹"
                      value={it.rate}
                      onChange={(e) => {
                        const next = [...items];
                        next[idx].rate = e.target.value;
                        setItems(next);
                      }}
                      className="col-span-4 rounded-xl border border-slate-200 px-3 py-2 text-sm"
                    />
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600">GST %</label>
                  <select
                    value={gstPercent}
                    onChange={(e) => setGstPercent(Number(e.target.value))}
                    className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm"
                  >
                    <option value={0}>0% (No GST)</option>
                    <option value={5}>5%</option>
                    <option value={12}>12%</option>
                    <option value={18}>18%</option>
                    <option value={28}>28%</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600">Paid Now (₹)</label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={paidAmount}
                    onChange={(e) => setPaidAmount(e.target.value)}
                    placeholder="0"
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
              </div>

              {partyId && (
                <label className="flex items-center gap-2 text-xs font-medium text-slate-700">
                  <input
                    type="checkbox"
                    checked={postToLedger}
                    onChange={(e) => setPostToLedger(e.target.checked)}
                    className="rounded border-slate-300 text-brand-600"
                  />
                  Auto-add unpaid balance to Party Khata Ledger
                </label>
              )}

              <div className="rounded-xl bg-slate-50 p-3 text-sm">
                <div className="flex justify-between text-slate-600">
                  <span>Subtotal</span>
                  <span>{formatINR(subtotal)}</span>
                </div>
                <div className="flex justify-between text-slate-600">
                  <span>GST ({gstPercent}%)</span>
                  <span>{formatINR(gstAmount)}</span>
                </div>
                <div className="mt-1 flex justify-between border-t border-slate-200 pt-1 font-bold text-slate-900">
                  <span>Total Bill</span>
                  <span>{formatINR(totalAmount)}</span>
                </div>
              </div>

              <button
                type="submit"
                className="w-full rounded-xl bg-brand-600 py-3 text-sm font-bold text-white hover:bg-brand-700"
              >
                Save Bill ({formatINR(totalAmount)})
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
