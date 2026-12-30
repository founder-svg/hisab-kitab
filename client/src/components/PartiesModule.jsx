import React, { useMemo, useState } from 'react';
import {
  Search,
  UserPlus,
  ArrowDownLeft,
  ArrowUpRight,
  Phone,
  CheckCircle2,
  ChevronRight,
  Users,
  X,
} from 'lucide-react';
import { formatINR, roundMoney } from '../utils/format';
import BottomSheet from './BottomSheet';

const EMPTY_FORM = {
  name: '',
  phone: '',
  party_type: 'customer',
  initial_gave: '',
  initial_got: '',
  address: '',
  gstin: '',
  notes: '',
};

const FILTERS = [
  { id: 'all', labelKey: 'filterAll' },
  { id: 'get', labelKey: 'filterCollect' },
  { id: 'give', labelKey: 'filterPay' },
  { id: 'settled', labelKey: 'filterSettled' },
];

export default function PartiesModule({
  summary,
  t,
  onSelectParty,
  onAddParty,
}) {
  const [search, setSearch] = useState('');
  const [balanceFilter, setBalanceFilter] = useState('all');
  const [showAddModal, setShowAddModal] = useState(false);
  const [form, setForm] = useState({ ...EMPTY_FORM });

  const totalCount = summary?.parties?.length || 0;

  const filteredParties = useMemo(() => {
    return (summary?.parties || []).filter((p) => {
      const q = search.trim().toLowerCase();
      if (q) {
        const matchName = (p.name || '').toLowerCase().includes(q);
        const matchPhone = (p.phone || '').toLowerCase().includes(q);
        if (!matchName && !matchPhone) return false;
      }
      if (balanceFilter === 'get') return p.balance > 0;
      if (balanceFilter === 'give') return p.balance < 0;
      if (balanceFilter === 'settled') return p.balance === 0;
      return true;
    });
  }, [summary, search, balanceFilter]);

  const previewGive = Math.max(0, roundMoney(form.initial_gave));
  const previewGet = Math.max(0, roundMoney(form.initial_got));
  // You Got = You Will Give − You Will Get
  const previewYouGot = roundMoney(previewGive - previewGet);
  const hasInitialAmounts = previewGive > 0 || previewGet > 0;

  const handleOpenAdd = () => {
    setForm({ ...EMPTY_FORM, party_type: 'customer' });
    setShowAddModal(true);
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    const cleanName = form.name.trim();
    if (!cleanName) return;
    const created = onAddParty({
      name: cleanName,
      phone: form.phone,
      party_type: 'customer',
      address: form.address,
      opening_balance: 0,
      initial_gave: previewGive,
      initial_got: previewGet,
    });
    setShowAddModal(false);
    // If initial amounts were entered, stay on the dashboard so the user
    // immediately sees the updated You Will Give / Get / You Got / Net Balance cards.
    if (created && !hasInitialAmounts) onSelectParty(created.id);
  };

  return (
    <div className="space-y-3.5 sm:space-y-4">
      {/* Header + Add Customer button */}
      <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-2">
          <h2 className="text-lg font-bold text-slate-900">{t('customers')}</h2>
          <span className="rounded-full bg-slate-200/80 px-2.5 py-0.5 text-xs font-bold tabular-nums text-slate-700">
            {totalCount}
          </span>
        </div>

        <button
          type="button"
          onClick={handleOpenAdd}
          className="inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-brand-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-brand-700 active:scale-[0.99] sm:w-auto"
        >
          <UserPlus className="h-4 w-4" />
          <span>{t('addCustomer')}</span>
        </button>
      </div>

      {/* Summary Cards: You Will Give, You Will Get, You Got (Give − Get), Net Balance */}
      <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-4 sm:gap-3">
        <div className="rounded-2xl border border-rose-100 bg-white p-3 shadow-sm sm:p-4">
          <div className="flex items-center gap-1.5 text-[11px] font-medium text-slate-500 sm:text-xs">
            <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-rose-50 text-rose-600 sm:h-6 sm:w-6">
              <ArrowUpRight className="h-3 w-3 sm:h-3.5 sm:w-3.5" />
            </span>
            <span className="truncate">{t('youWillGive')}</span>
          </div>
          <p className="mt-1.5 break-words text-lg font-bold tabular-nums text-rose-600 sm:mt-2 sm:text-2xl">
            {formatINR(summary?.youWillGive || 0)}
          </p>
        </div>

        <div className="rounded-2xl border border-emerald-100 bg-white p-3 shadow-sm sm:p-4">
          <div className="flex items-center gap-1.5 text-[11px] font-medium text-slate-500 sm:text-xs">
            <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-emerald-50 text-emerald-600 sm:h-6 sm:w-6">
              <ArrowDownLeft className="h-3 w-3 sm:h-3.5 sm:w-3.5" />
            </span>
            <span className="truncate">{t('youWillGet')}</span>
          </div>
          <p className="mt-1.5 break-words text-lg font-bold tabular-nums text-emerald-600 sm:mt-2 sm:text-2xl">
            {formatINR(summary?.youWillGet || 0)}
          </p>
        </div>

        <div className="rounded-2xl border border-sky-100 bg-white p-3 shadow-sm sm:p-4">
          <div className="flex items-center gap-1.5 text-[11px] font-medium text-slate-500 sm:text-xs">
            <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-sky-50 text-sky-600 sm:h-6 sm:w-6">
              <CheckCircle2 className="h-3 w-3 sm:h-3.5 sm:w-3.5" />
            </span>
            <span className="truncate">{t('youGot')}</span>
          </div>
          <p
            className={`mt-1.5 break-words text-lg font-bold tabular-nums sm:mt-2 sm:text-2xl ${
              (summary?.youGot || 0) < 0 ? 'text-rose-600' : 'text-sky-600'
            }`}
          >
            {(summary?.youGot || 0) < 0 ? '-' : ''}
            {formatINR(summary?.youGot || 0)}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-3 shadow-sm sm:p-4">
          <div className="text-[11px] font-medium text-slate-500 sm:text-xs">
            {t('netBalance')}
          </div>
          <p
            className={`mt-1.5 break-words text-lg font-bold tabular-nums sm:mt-2 sm:text-2xl ${
              (summary?.netBalance || 0) >= 0 ? 'text-emerald-600' : 'text-rose-600'
            }`}
          >
            {(summary?.netBalance || 0) < 0 ? '-' : ''}
            {formatINR(summary?.netBalance || 0)}
          </p>
        </div>
      </div>

      {/* Search & Filter Bar */}
      <div className="flex flex-col gap-2">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            inputMode="search"
            enterKeyHint="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t('searchPlaceholder')}
            aria-label={t('searchPlaceholder')}
            className="min-h-[48px] w-full rounded-xl border border-slate-200 bg-white py-2.5 pl-10 pr-4 text-base outline-none transition focus:border-brand-500 focus:ring-2 focus:ring-brand-100 sm:text-sm"
          />
        </div>

        <div className="grid grid-cols-4 gap-1.5 sm:flex sm:items-center">
          {FILTERS.map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setBalanceFilter(f.id)}
              className={`min-h-[40px] truncate rounded-lg px-1.5 py-2 text-[11px] font-semibold transition sm:min-h-0 sm:px-3 sm:py-1.5 sm:text-xs ${
                balanceFilter === f.id
                  ? 'bg-brand-600 text-white'
                  : 'bg-white text-slate-600 ring-1 ring-slate-200 active:bg-slate-50'
              }`}
            >
              {t(f.labelKey)}
            </button>
          ))}
        </div>
      </div>

      {/* Party List */}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        {filteredParties.length === 0 ? (
          <div className="flex flex-col items-center justify-center px-6 py-12 text-center sm:py-14">
            <div className="flex h-14 w-14 items-center justify-center rounded-full bg-brand-50 text-brand-600">
              <Users className="h-7 w-7" />
            </div>
            <h3 className="mt-4 text-base font-semibold text-slate-900">
              {t('noPartiesTitle')}
            </h3>
            <p className="mt-1 max-w-sm text-sm text-slate-500">
              {t('noPartiesDesc')}
            </p>
            <button
              type="button"
              onClick={handleOpenAdd}
              className="mt-5 inline-flex min-h-[46px] items-center gap-2 rounded-xl bg-brand-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-brand-700"
            >
              <UserPlus className="h-4 w-4" />
              {t('addCustomer')}
            </button>
          </div>
        ) : (
          <ul className="divide-y divide-slate-100">
            {filteredParties.map((party) => {
              const isGet = party.balance > 0;
              const isGive = party.balance < 0;
              const initials = (party.name || '')
                .trim()
                .split(/\s+/)
                .filter(Boolean)
                .slice(0, 2)
                .map((w) => w[0]?.toUpperCase() || '')
                .join('');

              return (
                <li key={party.id}>
                  <button
                    type="button"
                    onClick={() => onSelectParty(party.id)}
                    className="flex min-h-[68px] w-full items-center justify-between gap-2 px-3 py-3 text-left transition active:bg-slate-100 sm:gap-3 sm:px-4 sm:py-3.5 sm:hover:bg-slate-50"
                  >
                    <div className="flex min-w-0 flex-1 items-center gap-2.5 sm:gap-3">
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-brand-50 text-sm font-bold text-brand-700 sm:h-11 sm:w-11">
                        {initials || 'P'}
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold text-slate-900">
                          {party.name}
                        </p>
                        <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-slate-500 sm:text-xs">
                          {party.phone && (
                            <span className="inline-flex shrink-0 items-center gap-1">
                              <Phone className="h-3 w-3" />
                              {party.phone}
                            </span>
                          )}
                          <span className="tabular-nums text-slate-400">
                            {t('youWillGive')}: {formatINR(party.totalGave)} • {t('youWillGet')}:{' '}
                            {formatINR(party.totalGot)}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-1 sm:gap-2">
                      <div className="text-right">
                        <p
                          className={`whitespace-nowrap text-sm font-bold tabular-nums sm:text-base ${
                            isGet
                              ? 'text-sky-600'
                              : isGive
                              ? 'text-rose-600'
                              : 'text-slate-500'
                          }`}
                        >
                          {isGive ? '-' : ''}
                          {formatINR(party.balance)}
                        </p>
                        <p className="text-[10px] font-medium text-slate-400 sm:text-[11px]">
                          {isGet || isGive ? t('youGot') : t('settled')}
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
        <BottomSheet onClose={() => setShowAddModal(false)} className="sm:max-w-md">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <h3 className="text-base font-bold text-slate-900">
              {t('addCustomer')}
            </h3>
            <button
              type="button"
              onClick={() => setShowAddModal(false)}
              aria-label="Close"
              className="-mr-1 flex h-10 w-10 items-center justify-center rounded-xl text-slate-400 active:bg-slate-100"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          <form onSubmit={handleSubmit} className="mt-4 space-y-3.5">
            <div>
              <label className="block text-xs font-semibold text-slate-600" htmlFor="party-name">
                {t('customerNameLabel')}
              </label>
              <input
                id="party-name"
                type="text"
                required
                autoComplete="off"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="e.g. Ramesh Traders"
                className="mt-1 min-h-[48px] w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-base outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-100 sm:text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600" htmlFor="party-phone">
                {t('mobileNumberLabel')}
              </label>
              <input
                id="party-phone"
                type="tel"
                inputMode="tel"
                autoComplete="tel"
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                placeholder="9876543210"
                className="mt-1 min-h-[48px] w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-base outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-100 sm:text-sm"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="min-w-0">
                <label className="block text-xs font-semibold text-rose-600" htmlFor="party-initial-gave">
                  {t('youWillGive')} (₹)
                </label>
                <input
                  id="party-initial-gave"
                  type="number"
                  inputMode="decimal"
                  min="0"
                  step="0.01"
                  value={form.initial_gave}
                  onChange={(e) => setForm({ ...form, initial_gave: e.target.value })}
                  placeholder="0"
                  className="mt-1 min-h-[48px] w-full rounded-xl border border-rose-200 px-3.5 py-2.5 text-base font-semibold tabular-nums outline-none focus:border-rose-500 focus:ring-2 focus:ring-rose-100 sm:text-sm"
                />
              </div>
              <div className="min-w-0">
                <label className="block text-xs font-semibold text-emerald-600" htmlFor="party-initial-got">
                  {t('youWillGet')} (₹)
                </label>
                <input
                  id="party-initial-got"
                  type="number"
                  inputMode="decimal"
                  min="0"
                  step="0.01"
                  value={form.initial_got}
                  onChange={(e) => setForm({ ...form, initial_got: e.target.value })}
                  placeholder="0"
                  className="mt-1 min-h-[48px] w-full rounded-xl border border-emerald-200 px-3.5 py-2.5 text-base font-semibold tabular-nums outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100 sm:text-sm"
                />
              </div>
            </div>

            {hasInitialAmounts && (
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs">
                <div className="grid grid-cols-3 gap-2 text-center">
                  <div>
                    <span className="text-slate-500">{t('youWillGive')}</span>
                    <p className="font-bold tabular-nums text-rose-600">
                      {formatINR(previewGive)}
                    </p>
                  </div>
                  <div>
                    <span className="text-slate-500">{t('youWillGet')}</span>
                    <p className="font-bold tabular-nums text-emerald-600">
                      {formatINR(previewGet)}
                    </p>
                  </div>
                  <div>
                    <span className="text-slate-500">{t('youGot')}</span>
                    <p
                      className={`font-bold tabular-nums ${
                        previewYouGot < 0 ? 'text-rose-600' : 'text-sky-600'
                      }`}
                    >
                      {previewYouGot < 0 ? '-' : ''}
                      {formatINR(previewYouGot)}
                    </p>
                  </div>
                </div>
                <p className="mt-2 border-t border-slate-200 pt-1.5 text-center text-[11px] tabular-nums text-slate-500">
                  {t('youWillGive')} ({formatINR(previewGive)}) − {t('youWillGet')} ({formatINR(previewGet)}) ={' '}
                  <strong className={previewYouGot < 0 ? 'text-rose-600' : 'text-sky-700'}>
                    {previewYouGot < 0 ? '-' : ''}
                    {formatINR(previewYouGot)}
                  </strong>
                </p>
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-slate-600" htmlFor="party-address">
                {t('addressLabel')}
              </label>
              <input
                id="party-address"
                type="text"
                value={form.address}
                onChange={(e) => setForm({ ...form, address: e.target.value })}
                placeholder="Shop/City or GSTIN"
                className="mt-1 min-h-[48px] w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-base outline-none focus:border-brand-500 sm:text-sm"
              />
            </div>

            <div className="flex gap-2 pb-1 pt-1">
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                className="min-h-[48px] flex-1 rounded-xl border border-slate-200 text-sm font-semibold text-slate-600 active:bg-slate-50"
              >
                {t('cancel')}
              </button>
              <button
                type="submit"
                className="min-h-[48px] flex-1 rounded-xl bg-brand-600 text-sm font-bold text-white active:bg-brand-700"
              >
                {t('saveCustomer')}
              </button>
            </div>
          </form>
        </BottomSheet>
      )}
    </div>
  );
}
