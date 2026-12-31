import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  BookOpen,
  Cloud,
  Settings,
  Users,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { ledgerService } from './services/ledgerService';
import { authService, ownerKeyForEmail } from './services/authService';
import { syncService } from './services/syncService';
import AuthScreen from './components/AuthScreen';
import PartiesModule from './components/PartiesModule';
import PartyLedgerDetail from './components/PartyLedgerDetail';
import CloudSettingsModal from './components/CloudSettingsModal';
import BottomSheet from './components/BottomSheet';

import { createTranslator } from './utils/i18n';
import { getSyncBadge } from './utils/syncBadge';

const NAV_ITEMS = [
  { id: 'parties', labelKey: 'navParties', icon: Users },
];

export default function App() {
  const [user, setUser] = useState(() => authService.getSession());
  const [syncState, setSyncState] = useState(() => syncService.getState());
  const [activeNav, setActiveNav] = useState('parties');
  const [selectedPartyId, setSelectedPartyId] = useState(null);
  const [showSettings, setShowSettings] = useState(false);
  const [showNewKhata, setShowNewKhata] = useState(false);
  const [newKhataName, setNewKhataName] = useState('');
  const [version, setVersion] = useState(0);
  const [toast, setToast] = useState(null);
  const toastTimerRef = useRef(null);
  const [isOnline, setIsOnline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );

  const refresh = useCallback(() => setVersion((v) => v + 1), []);
  const t = useCallback((key) => createTranslator('en')(key), []);

  const notify = useCallback((message, type = 'info') => {
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    setToast({ message, type });
    toastTimerRef.current = window.setTimeout(() => {
      toastTimerRef.current = null;
      setToast(null);
    }, 3200);
  }, []);

  useEffect(() => () => {
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
  }, []);

  const handleAuthenticated = useCallback((nextUser) => {
    const ownerKey = ownerKeyForEmail(nextUser?.email);
    ledgerService.setActiveOwner(ownerKey || null);
    setSelectedPartyId(null);
    setUser(nextUser);
    setVersion((v) => v + 1);
  }, []);

  const handleLogout = useCallback(() => {
    if (toastTimerRef.current) {
      window.clearTimeout(toastTimerRef.current);
      toastTimerRef.current = null;
    }
    setShowSettings(false);
    setShowNewKhata(false);
    setSelectedPartyId(null);
    setToast(null);
    setActiveNav('parties');
    authService.logout();
    ledgerService.setActiveOwner(null);
    setUser(null);
  }, []);

  useEffect(() => {
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  // Live sync status for the header badge and settings panel.
  useEffect(() => {
    const unsubscribe = syncService.subscribe(setSyncState);
    return () => unsubscribe();
  }, []);

  // Activate the signed-in account's isolated storage + cloud sync file.
  const userId = user?.id || null;
  const ownerKey = user?.email ? ownerKeyForEmail(user.email) : null;
  useEffect(() => {
    if (!userId || !ownerKey) return undefined;
    ledgerService.setActiveOwner(ownerKey);
    syncService.initSync(ownerKey);
    return () => syncService.stopSync();
  }, [userId, ownerKey]);

  // Re-render whenever a sync merge imported newer cloud records.
  useEffect(() => {
    if (syncState.dataVersion > 0) refresh();
  }, [syncState.dataVersion, refresh]);

  // --- Auth gate: keep the login screen free of ledger side effects so a new
  // device never creates a phantom default khata before its cloud data loads.
  if (!user) {
    return (
      <AuthScreen
        t={t}
        onAuthenticated={handleAuthenticated}
      />
    );
  }

  // Ensure active owner is set synchronously before reading data during render
  // (covers page reloads where getSession() already returned a logged-in user).
  if (ownerKey && ledgerService.getActiveOwner() !== ownerKey) {
    ledgerService.setActiveOwner(ownerKey);
  }

  // Recompute state from ledgerService whenever version changes
  const businesses = ledgerService.getBusinesses();
  const activeBusiness = ledgerService.getActiveBusiness();
  const summary = ledgerService.getBusinessSummary(activeBusiness.id, null);
  const allParties = summary.parties;
  const selectedParty = selectedPartyId
    ? allParties.find((p) => p.id === selectedPartyId) || null
    : null;
  const selectedPartyTxs = selectedParty
    ? ledgerService.getTransactions(activeBusiness.id, selectedParty.id)
    : [];

  // Unused version read to ensure recomputation triggers on every refresh
  void version;

  const inPartyDetail = activeNav === 'parties' && Boolean(selectedParty);
  const syncBadge = getSyncBadge(syncState.status, t);

  const handleSwitchBusiness = (id) => {
    if (id === '__new__') {
      setNewKhataName('');
      setShowNewKhata(true);
      return;
    }
    ledgerService.setActiveBusiness(id);
    setSelectedPartyId(null);
    refresh();
  };

  const handleCreateKhata = (e) => {
    e.preventDefault();
    const name = newKhataName.trim();
    if (!name) return;
    ledgerService.saveBusiness({ name });
    setShowNewKhata(false);
    setNewKhataName('');
    setSelectedPartyId(null);
    refresh();
    notify(`Created "${name}"`, 'success');
  };

  const goToNav = (id) => {
    setActiveNav(id);
    setSelectedPartyId(null);
  };

  return (
    <div className="app-shell bg-slate-50 text-slate-900 sm:flex">
      {/* Desktop Sidebar (Windows / MacBook) */}
      <aside className="no-print hidden w-64 shrink-0 flex-col border-r border-slate-200 bg-white sm:flex">
        <div className="flex items-center gap-3 border-b border-slate-100 px-5 py-4">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-700 text-lg font-extrabold text-white shadow-sm">
            ₹
          </div>
          <div>
            <h1 className="text-base font-extrabold tracking-tight text-slate-900">
              {t('appName')}
            </h1>
            <p className="text-[11px] font-medium text-slate-400">{t('appSubtitle')}</p>
          </div>
        </div>

        {/* Business Switcher */}
        <div className="border-b border-slate-100 p-3">
          <label className="block px-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
            {t('activeKhata')}
          </label>
          <select
            value={activeBusiness.id}
            onChange={(e) => handleSwitchBusiness(e.target.value)}
            className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-bold text-slate-800 outline-none focus:border-brand-500"
          >
            {businesses.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
            <option value="__new__">{t('addNewKhata')}</option>
          </select>
        </div>

        <nav className="flex-1 space-y-1 p-3">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeNav === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => goToNav(item.id)}
                className={`flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-semibold transition ${
                  active
                    ? 'bg-brand-50 text-brand-700'
                    : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                }`}
              >
                <Icon className="h-4 w-4" />
                {t(item.labelKey)}
              </button>
            );
          })}
        </nav>

        <div className="space-y-2 border-t border-slate-100 p-3">
          <button
            type="button"
            onClick={() => setShowSettings(true)}
            className="flex w-full items-center justify-between rounded-xl border border-slate-200 px-3 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <span className="flex items-center gap-2">
              <Cloud className="h-4 w-4 text-brand-600" />
              {t('cloudSettings')}
            </span>
            <Settings className="h-3.5 w-3.5 text-slate-400" />
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top Bar (Mobile + Desktop status) */}
        <header className="safe-top no-print sticky top-0 z-20 border-b border-slate-200 bg-white/95 backdrop-blur">
          <div className="flex items-center justify-between gap-2 px-3 py-2 sm:px-4 sm:py-3">
            <div className="flex min-w-0 flex-1 items-center gap-2.5 sm:hidden">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-brand-700 text-base font-extrabold text-white">
                ₹
              </div>
              <select
                aria-label={t('activeKhata')}
                value={activeBusiness.id}
                onChange={(e) => handleSwitchBusiness(e.target.value)}
                className="h-10 min-w-0 flex-1 truncate rounded-xl border border-slate-200 bg-slate-50 px-2.5 text-sm font-bold text-slate-800 outline-none focus:border-brand-500"
              >
                {businesses.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
                <option value="__new__">{t('addNewKhata')}</option>
              </select>
            </div>

            <div className="hidden min-w-0 items-center gap-2 sm:flex">
              <BookOpen className="h-4 w-4 shrink-0 text-brand-600" />
              <span className="truncate text-sm font-bold text-slate-800">
                {activeBusiness.name}
              </span>
            </div>

            <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
              {syncState.configured ? (
                <span
                  role="status"
                  title={syncState.lastError || syncBadge.label}
                  aria-label={`${t('syncSection')}: ${syncBadge.label}`}
                  className={`inline-flex items-center gap-1 rounded-full px-2 py-1.5 text-[11px] font-semibold sm:px-2.5 ${syncBadge.tone}`}
                >
                  <syncBadge.Icon
                    className={`h-3 w-3 shrink-0 ${syncBadge.spin ? 'animate-spin' : ''}`}
                  />
                  <span className="whitespace-nowrap">{syncBadge.label}</span>
                </span>
              ) : (
                <span
                  className={`inline-flex items-center gap-1 rounded-full px-2 py-1.5 text-[11px] font-semibold sm:px-2.5 ${
                    isOnline ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700'
                  }`}
                >
                  {isOnline ? <Wifi className="h-3 w-3" /> : <WifiOff className="h-3 w-3" />}
                  <span>{isOnline ? t('online') : t('offline')}</span>
                </span>
              )}
              <button
                type="button"
                onClick={() => setShowSettings(true)}
                className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-50 active:scale-95 sm:hidden"
                aria-label={t('cloudSettings')}
              >
                <Settings className="h-4 w-4" />
              </button>
            </div>
          </div>
        </header>

        {/* Page Body */}
        <main
          className={`mx-auto w-full max-w-5xl flex-1 px-3 pt-3 sm:px-6 sm:pt-6 sm:pb-8 ${
            inPartyDetail ? 'main-mobile-pad' : 'safe-bottom'
          }`}
        >
          {!selectedParty && (
            <PartiesModule
              summary={summary}
              t={t}
              onSelectParty={(id) => setSelectedPartyId(id)}
              onAddParty={(data) => {
                const {
                  initial_gave = 0,
                  initial_got = 0,
                  initial_received = 0,
                  ...partyData
                } = data;
                const created = ledgerService.addParty(partyData);
                const nowMs = Date.now();
                if (initial_gave > 0) {
                  ledgerService.addTransaction({
                    business_id: created.business_id,
                    party_id: created.id,
                    tx_type: 'gave',
                    amount: initial_gave,
                    payment_mode: 'Opening',
                    tx_date: new Date(nowMs).toISOString(),
                    notes: 'Initial You Will Give',
                  });
                }
                if (initial_got > 0) {
                  ledgerService.addTransaction({
                    business_id: created.business_id,
                    party_id: created.id,
                    tx_type: 'got',
                    amount: initial_got,
                    payment_mode: 'Opening',
                    tx_date: new Date(nowMs + 1).toISOString(),
                    notes: 'Initial You Will Get',
                  });
                }
                if (initial_received > 0) {
                  ledgerService.addTransaction({
                    business_id: created.business_id,
                    party_id: created.id,
                    tx_type: 'received',
                    amount: initial_received,
                    payment_mode: 'Opening',
                    tx_date: new Date(nowMs + 2).toISOString(),
                    notes: 'Initial You Got',
                  });
                }
                refresh();
                notify(`Added ${created.name}`, 'success');
                return created;
              }}
            />
          )}

          {selectedParty && (
            <PartyLedgerDetail
              party={selectedParty}
              transactions={selectedPartyTxs}
              business={activeBusiness}
              t={t}
              onBack={() => setSelectedPartyId(null)}
              onUpdateParty={(id, patch) => {
                ledgerService.updateParty(id, patch);
                refresh();
              }}
              onAddTransaction={(tx) => {
                ledgerService.addTransaction(tx);
                refresh();
              }}
              onUpdateTransaction={(id, patch) => {
                ledgerService.updateTransaction(id, patch);
                refresh();
              }}
              onDeleteTransaction={(id) => {
                ledgerService.deleteTransaction(id);
                refresh();
                notify('Entry deleted', 'info');
              }}
              onDeleteParty={(id) => {
                ledgerService.deleteParty(id);
                refresh();
                notify('Customer archived', 'info');
              }}
              onNotify={notify}
            />
          )}
        </main>
      </div>

      {/* Settings Modal */}
      {showSettings && (
        <CloudSettingsModal
          business={activeBusiness}
          businesses={businesses}
          t={t}
          user={user}
          onSaveBusiness={(bizData) => {
            ledgerService.saveBusiness(bizData);
            refresh();
          }}
          onDeleteBusiness={(id) => {
            const res = ledgerService.deleteBusiness(id);
            if (res.ok) {
              setSelectedPartyId(null);
              refresh();
              notify(`Deleted "${res.deletedName}"`, 'info');
            }
            return res;
          }}
          onDatabaseRestored={refresh}
          onLogout={handleLogout}
          onClose={() => setShowSettings(false)}
          onNotify={notify}
        />
      )}

      {/* New Khata Modal (replaces window.prompt which is unreliable on mobile) */}
      {showNewKhata && (
        <BottomSheet onClose={() => setShowNewKhata(false)} className="sm:max-w-md">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <h3 className="text-base font-bold text-slate-900">{t('addNewKhata')}</h3>
          </div>
          <form onSubmit={handleCreateKhata} className="mt-4 space-y-4">
            <div>
              <label className="block text-xs font-semibold text-slate-600" htmlFor="new-khata-name">
                Business / Khata Name *
              </label>
              <input
                id="new-khata-name"
                type="text"
                required
                value={newKhataName}
                onChange={(e) => setNewKhataName(e.target.value)}
                placeholder="e.g. Sharma General Store"
                className="mt-1.5 min-h-[48px] w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-base outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-100 sm:text-sm"
              />
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setShowNewKhata(false)}
                className="min-h-[48px] flex-1 rounded-xl border border-slate-200 text-sm font-semibold text-slate-600 active:bg-slate-50"
              >
                {t('cancel')}
              </button>
              <button
                type="submit"
                className="min-h-[48px] flex-1 rounded-xl bg-brand-600 text-sm font-bold text-white active:bg-brand-700"
              >
                Create Khata
              </button>
            </div>
          </form>
        </BottomSheet>
      )}

      {/* Toast Notification */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className={`pointer-events-none fixed left-1/2 z-[60] max-w-[90vw] -translate-x-1/2 rounded-xl bg-slate-900 px-4 py-2.5 text-center text-xs font-semibold text-white shadow-lg sm:bottom-6 ${
            inPartyDetail ? 'toast-above-nav' : 'bottom-[max(1.25rem,var(--safe-bottom))]'
          }`}
        >
          {toast.message}
        </div>
      )}
    </div>
  );
}
