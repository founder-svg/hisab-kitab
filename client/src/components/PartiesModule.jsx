import React, { useMemo, useState } from 'react';
import {
  Search,
  UserPlus,
  ArrowDownLeft,
  ArrowUpRight,
  Phone,
  ChevronRight,
  Users,
  Truck,
  Filter,
  X,
} from 'lucide-react';
import { formatDate, formatINR } from '../utils/format';

export default function PartiesModule({
  summary,
  partyTab,
  setPartyTab,
  t,
  onSelectParty,
  onAddParty,
}) {
  const [search, setSearch] = useState('');
  const [balanceFilter, setBalanceFilter] = useState('all'); // 'all' | 'get' | 'give' | 'settled'
  const [showAddModal, setShowAddModal] = useState(false);
  const [form, setForm] = useState({
    name: '',
    phone: '',
    party_type: partyTab,
    opening_balance: '',
    opening_type: 'gave',
    address: '',
    gstin: '',
    notes: '',
  });

  const filteredParties = useMemo(() => {
    return (summary?.parties || []).filter((p) => {
      const q = search.trim().toLowerCase();
      if (q) {
        const matchName = p.name.toLowerCase().includes(q);
        const matchPhone = (p.phone || '').toLowerCase().includes(q);
        if (!matchName && !matchPhone) return false;
      }
      if (balanceFilter === 'get') return p.balance > 0;
      if (balanceFilter === 'give') return p.balance < 0;
      if (balanceFilter === 'settled') return p.balance === 0;
      return true;
    });
  }, [summary, search, balanceFilter]);

  const handleOpenAdd = () => {
    setForm({
      name: '',
      phone: '',
      party_type: partyTab,
      opening_balance: '',
      opening_type: 'gave',
      address: '',
      gstin: '',
      notes: '',
    });
    setShowAddModal(true);
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!form.name.trim()) return;
    const created = onAddParty({
      ...form,
      opening_balance: Number(form.opening_balance) || 0,
    });
    setShowAddModal(false);
    if (created) onSelectParty(created.id);
  };

  return (
    <div className="space-y-4">
      {/* Customers / Suppliers Tabs */}
      <div className="flex items-center justify-between gap-2">
        <div className="inline-flex rounded-xl bg-slate-200/80 p-1">
          <button
            type="button"
            onClick={() => setPartyTab('customer')}
            className={`flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold transition ${
              partyTab === 'customer'
                ? 'bg-white text-brand-700 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Users className="h-4 w-4" />
            {t('customers')}
          </button>
          <button
            type="button"
            onClick={() => setPartyTab('supplier')}
            className={`flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold transition ${
              partyTab === 'supplier'
                ? 'bg-white text-brand-700 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Truck className="h-4 w-4" />
            {t('suppliers')}
          </button>
        </div>

        <button
          type="button"
          onClick={handleOpenAdd}
          className="inline-flex items-center gap-2 rounded-xl bg-brand-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-brand-700 active:scale-[0.98]"
        >
          <UserPlus className="h-4 w-4" />
          <span>{partyTab === 'supplier' ? t('addSupplier') : t('addCustomer')}</span>
        </button>
      </div>

      {/* Khatabook Summary Cards */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        <div className="rounded-2xl border border-emerald-100 bg-white p-4 shadow-sm">
          <div className="flex items-center gap-2 text-xs font-medium text-slate-500">
            <span className="flex h-6 w-6 items-center justify-center rounded-full bg-emerald-50 text-emerald-600">
              <ArrowDownLeft className="h-3.5 w-3.5" />
            </span>
            {t('youWillGet')}
          </div>
          <p className="mt-2 text-xl font-bold text-emerald-600 sm:text-2xl">
            {formatINR(summary?.youWillGet || 0)}
          </p>
        </div>

        <div className="rounded-2xl border border-rose-100 bg-white p-4 shadow-sm">
          <div className="flex items-center gap-2 text-xs font-medium text-slate-500">
            <span className="flex h-6 w-6 items-center justify-center rounded-full bg-rose-50 text-rose-600">
              <ArrowUpRight className="h-3.5 w-3.5" />
            </span>
            {t('youWillGive')}
          </div>
          <p className="mt-2 text-xl font-bold text-rose-600 sm:text-2xl">
            {formatINR(summary?.youWillGive || 0)}
          </p>
        </div>

        <div className="col-span-2 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:col-span-1">
          <div className="text-xs font-medium text-slate-500">{t('netBalance')}</div>
          <p
            className={`mt-2 text-xl font-bold sm:text-2xl ${
              (summary?.netBalance || 0) >= 0 ? 'text-emerald-600' : 'text-rose-600'
            }`}
          >
            {(summary?.netBalance || 0) < 0 ? '-' : ''}
            {formatINR(summary?.netBalance || 0)}
          </p>
        </div>
      </div>

      {/* Search & Filter Bar */}
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t('searchPlaceholder')}
            className="w-full rounded-xl border border-slate-200 bg-white py-2.5 pl-10 pr-4 text-sm outline-none transition focus:border-brand-500 focus:ring-2 focus:ring-brand-100"
          />
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0">
          <Filter className="mr-1 h-4 w-4 shrink-0 text-slate-400" />
          {[
            { id: 'all', label: t('filterAll') },
            { id: 'get', label: t('filterCollect') },
            { id: 'give', label: t('filterPay') },
            { id: 'settled', label: t('filterSettled') },
          ].map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setBalanceFilter(f.id)}
              className={`shrink-0 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                balanceFilter === f.id
                  ? 'bg-brand-600 text-white'
                  : 'bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      {/* Party List */}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        {filteredParties.length === 0 ? (
          <div className="flex flex-col items-center justify-center px-6 py-14 text-center">
            <div className="flex h-14 w-14 items-center justify-center rounded-full bg-brand-50 text-brand-600">
              <Users className="h-7 w-7" />
            </div>
            <h3 className="mt-4 text-base font-semibold text-slate-900">
              No {partyTab === 'supplier' ? 'suppliers' : 'customers'} found
            </h3>
            <p className="mt-1 max-w-sm text-sm text-slate-500">
              Add your first {partyTab} to start tracking money given (Udhar) and money received (Jama).
            </p>
            <button
              type="button"
              onClick={handleOpenAdd}
              className="mt-5 inline-flex items-center gap-2 rounded-xl bg-brand-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-brand-700"
            >
              <UserPlus className="h-4 w-4" />
              Add {partyTab === 'supplier' ? 'Supplier' : 'Customer'}
            </button>
          </div>
        ) : (
          <ul className="divide-y divide-slate-100">
            {filteredParties.map((party) => {
              const isGet = party.balance > 0;
              const isGive = party.balance < 0;
              const initials = party.name
                .split(' ')
                .slice(0, 2)
                .map((w) => w[0]?.toUpperCase() || '')
                .join('');

              return (
                <li key={party.id}>
                  <button
                    type="button"
                    onClick={() => onSelectParty(party.id)}
                    className="flex w-full items-center justify-between gap-3 px-4 py-3.5 text-left transition hover:bg-slate-50 active:bg-slate-100"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-brand-50 text-sm font-bold text-brand-700">
                        {initials || 'P'}
                      </div>
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-slate-900">{party.name}</p>
                        <div className="mt-0.5 flex items-center gap-2 text-xs text-slate-500">
                          {party.phone && (
                            <span className="inline-flex items-center gap-1">
                              <Phone className="h-3 w-3" />
                              {party.phone}
                            </span>
                          )}
                          <span>• {formatDate(party.lastTxDate)}</span>
                        </div>
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-2">
                      <div className="text-right">
                        <p
                          className={`text-sm font-bold sm:text-base ${
                            isGet ? 'text-emerald-600' : isGive ? 'text-rose-600' : 'text-slate-500'
                          }`}
                        >
                          {formatINR(party.balance)}
                        </p>
                        <p className="text-[11px] font-medium text-slate-400">
                          {isGet ? t('youWillGet') : isGive ? t('youWillGive') : t('settled')}
                        </p>
                      </div>
                      <ChevronRight className="h-4 w-4 text-slate-300" />
                    </div>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {/* Add Party Modal */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/50 p-0 sm:items-center sm:p-4">
          <div className="w-full max-w-md rounded-t-2xl bg-white p-5 shadow-xl sm:rounded-2xl">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-base font-bold text-slate-900">
                Add New {form.party_type === 'supplier' ? 'Supplier' : 'Customer'}
              </h3>
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="mt-4 space-y-3.5">
              <div>
                <label className="block text-xs font-semibold text-slate-600">Party Name *</label>
                <input
                  type="text"
                  required
                  autoFocus
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  placeholder="e.g. Ramesh Traders"
                  className="mt-1 w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-100"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600">Mobile Number</label>
                  <input
                    type="tel"
                    value={form.phone}
                    onChange={(e) => setForm({ ...form, phone: e.target.value })}
                    placeholder="9876543210"
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-100"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600">Party Type</label>
                  <select
                    value={form.party_type}
                    onChange={(e) => setForm({ ...form, party_type: e.target.value })}
                    className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm outline-none focus:border-brand-500"
                  >
                    <option value="customer">Customer</option>
                    <option value="supplier">Supplier</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600">Opening Balance (₹)</label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={form.opening_balance}
                    onChange={(e) => setForm({ ...form, opening_balance: e.target.value })}
                    placeholder="0"
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm outline-none focus:border-brand-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600">Balance Type</label>
                  <select
                    value={form.opening_type}
                    onChange={(e) => setForm({ ...form, opening_type: e.target.value })}
                    className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm outline-none focus:border-brand-500"
                  >
                    <option value="gave">You Will Get (Credit)</option>
                    <option value="got">You Will Give (Advance)</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600">Address / GSTIN (Optional)</label>
                <input
                  type="text"
                  value={form.address}
                  onChange={(e) => setForm({ ...form, address: e.target.value })}
                  placeholder="Shop/City or GSTIN"
                  className="mt-1 w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm outline-none focus:border-brand-500"
                />
              </div>

              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="flex-1 rounded-xl border border-slate-200 py-2.5 text-sm font-semibold text-slate-600 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="flex-1 rounded-xl bg-brand-600 py-2.5 text-sm font-semibold text-white hover:bg-brand-700"
                >
                  Save {form.party_type === 'supplier' ? 'Supplier' : 'Customer'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
