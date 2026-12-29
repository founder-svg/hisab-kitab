import React, { useCallback, useEffect, useState } from 'react';
import {
  BookOpen,
  Cloud,
  FileText,
  HardDrive,
  Plus,
  Settings,
  Smartphone,
  Users,
  Wallet,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { ledgerService } from './services/ledgerService';
import { authService } from './services/authService';
import { syncService } from './services/syncService';
import AuthScreen from './components/AuthScreen';
import PartiesModule from './components/PartiesModule';
import PartyLedgerDetail from './components/PartyLedgerDetail';
import CashbookModule from './components/CashbookModule';
import BillsModule from './components/BillsModule';
import ReportsAndDriveModule from './components/ReportsAndDriveModule';
import CloudSettingsModal from './components/CloudSettingsModal';
import BottomSheet from './components/BottomSheet';

import { createTranslator, getSavedLanguage, saveLanguage } from './utils/i18n';
import { getSyncBadge } from './utils/syncBadge';

const NAV_ITEMS = [
  { id: 'parties', labelKey: 'navParties', icon: Users },
  { id: 'cashbook', labelKey: 'navCashbook', icon: Wallet },
  { id: 'bills', labelKey: 'navBills', icon: FileText },
  { id: 'reports', labelKey: 'navReports', icon: HardDrive },
];

export default function App() {
  const [user, setUser] = useState(() => authService.getSession());
  const [syncState, setSyncState] = useState(() => syncService.getState());
  const [activeNav, setActiveNav] = useState('parties');
  const [partyTab, setPartyTab] = useState('customer'); // 'customer' | 'supplier'
  const [selectedPartyId, setSelectedPartyId] = useState(null);
  const [showSettings, setShowSettings] = useState(false);
  const [showNewKhata, setShowNewKhata] = useState(false);
  const [newKhataName, setNewKhataName] = useState('');
  const [lang, setLang] = useState(() => getSavedLanguage());
  const [version, setVersion] = useState(0);
  const [toast, setToast] = useState(null);
  const [isOnline, setIsOnline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [installPrompt, setInstallPrompt] = useState(null);

  const refresh = useCallback(() => setVersion((v) => v + 1), []);
  const t = useCallback((key) => createTranslator(lang)(key), [lang]);

  const handleChangeLanguage = (code) => {
    const saved = saveLanguage(code);
    setLang(saved);
  };

  const notify = useCallback((message, type = 'info') => {
    setToast({ message, type });
    window.setTimeout(() => setToast(null), 3200);
  }, []);

  const handleAuthenticated = useCallback((nextUser) => {
    setUser(nextUser);
    setVersion((v) => v + 1);
  }, []);

  const handleLogout = useCallback(() => {
    setShowSettings(false);
    setSelectedPartyId(null);
    setActiveNav('parties');
    authService.logout();
    setUser(null);
  }, []);

  useEffect(() => {
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    const onBeforeInstall = (e) => {
      e.preventDefault();
      setInstallPrompt(e);
    };
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
    };
  }, []);

  // Live sync status for the header badge and settings panel.
  useEffect(() => {
    const unsubscribe = syncService.subscribe(setSyncState);
    return () => unsubscribe();
  }, []);

  // Start GitHub auto-sync only while a user is signed in; stop on logout.
  const userId = user?.id || null;
  useEffect(() => {
    if (!userId) return undefined;
    syncService.initSync();
    return () => syncService.stopSync();
  }, [userId]);

  // Re-render whenever a sync merge imported newer cloud records.
  useEffect(() => {
    if (syncState.dataVersion > 0) refresh();
  }, [syncState.dataVersion, refresh]);

  // --- Auth gate: keep the login screen free of ledger side effects so a new
  // device never creates a phantom default khata before its cloud data loads.
  if (!user) {
    return (
      <AuthScreen
        lang={lang}
        onChangeLanguage={handleChangeLanguage}
        t={t}
        onAuthenticated={handleAuthenticated}
      />
    );
  }

  // Recompute state from ledgerService whenever version changes
  const businesses = ledgerService.getBusinesses();
  const activeBusiness = ledgerService.getActiveBusiness();
  const summary = ledgerService.getBusinessSummary(activeBusiness.id, partyTab);
  const allPartiesSummary = ledgerService.getBusinessSummary(activeBusiness.id, null);
  const allParties = ledgerService.getParties(activeBusiness.id);
  const selectedParty = selectedPartyId
    ? allParties.find((p) => p.id === selectedPartyId) || null
    : null;
  const selectedPartyTxs = selectedParty
    ? ledgerService.getTransactions(activeBusiness.id, selectedParty.id)
    : [];
  const cashbookEntries = ledgerService.getCashbook(activeBusiness.id);
  const bills = ledgerService.getBills(activeBusiness.id);

  // Unused version read to ensure recomputation triggers on every refresh
  void version;

  const inPartyDetail = activeNav === 'parties' && Boolean(selectedParty);
  const syncBadge = getSyncBadge(syncState.status, t);

  const handleInstallApp = async () => {
    if (!installPrompt) return;
    installPrompt.prompt();
    await installPrompt.userChoice;
    setInstallPrompt(null);
  };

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
          {installPrompt && (
            <button
              type="button"
              onClick={handleInstallApp}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-brand-600 px-3 py-2 text-xs font-bold text-white hover:bg-brand-700"
            >
              <Smartphone className="h-4 w-4" />
              {t('installApp')}
            </button>
          )}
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
              {installPrompt && (
                <button
                  type="button"
                  onClick={handleInstallApp}
                  aria-label={t('installApp')}
                  className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-brand-600 text-white active:scale-95 sm:hidden"
                >
                  <Plus className="h-4 w-4" />
                </button>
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
        <main className="main-mobile-pad mx-auto w-full max-w-5xl flex-1 px-3 pt-3 sm:px-6 sm:pt-6">
          {activeNav === 'parties' && !selectedParty && (
            <PartiesModule
              summary={summary}
              partyTab={partyTab}
              setPartyTab={setPartyTab}
              t={t}
              onSelectParty={(id) => setSelectedPartyId(id)}
              onAddParty={(data) => {
                const created = ledgerService.addParty(data);
                refresh();
                notify(`Added ${created.name}`, 'success');
                return created;
              }}
            />
          )}

          {activeNav === 'parties' && selectedParty && (
            <PartyLedgerDetail
              party={selectedParty}
              transactions={selectedPartyTxs}
              business={activeBusiness}
              t={t}
              onBack={() => setSelectedPartyId(null)}
              onAddTransaction={(tx) => {
                ledgerService.addTransaction(tx);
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
                notify('Party archived', 'info');
              }}
              onNotify={notify}
            />
          )}

          {activeNav === 'cashbook' && (
            <CashbookModule
              entries={cashbookEntries}
              t={t}
              onAddEntry={(entry) => {
                ledgerService.addCashbookEntry(entry);
                refresh();
                notify('Cashbook entry saved', 'success');
              }}
              onDeleteEntry={(id) => {
                ledgerService.deleteCashbookEntry(id);
                refresh();
              }}
            />
          )}

          {activeNav === 'bills' && (
            <BillsModule
              bills={bills}
              parties={allParties}
              t={t}
              onAddBill={(bill) => {
                ledgerService.addBill(bill);
                refresh();
                notify('Bill saved!', 'success');
              }}
              onDeleteBill={(id) => {
                ledgerService.deleteBill(id);
                refresh();
              }}
            />
          )}

          {activeNav === 'reports' && (
            <ReportsAndDriveModule
              summary={allPartiesSummary}
              businessId={activeBusiness.id}
              t={t}
              onNotify={notify}
            />
          )}
        </main>
      </div>

      {/* Mobile Bottom Navigation (Android / iOS) — hidden inside party detail
          where the Give/Take action bar takes over. */}
      {!inPartyDetail && (
        <nav
          aria-label="Main navigation"
          className="pb-safe no-print fixed inset-x-0 bottom-0 z-20 grid grid-cols-4 border-t border-slate-200 bg-white/95 shadow-[0_-4px_16px_rgba(15,23,42,0.06)] backdrop-blur sm:hidden"
        >
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeNav === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => goToNav(item.id)}
                aria-current={active ? 'page' : undefined}
                className={`flex min-h-[56px] flex-col items-center justify-center gap-0.5 px-0.5 py-2 text-[10px] font-semibold active:bg-slate-50 min-[360px]:text-[11px] ${
                  active ? 'text-brand-700' : 'text-slate-500'
                }`}
              >
                <span
                  className={`flex h-7 w-12 items-center justify-center rounded-full transition ${
                    active ? 'bg-brand-50' : ''
                  }`}
                >
                  <Icon className="h-[18px] w-[18px]" />
                </span>
                <span className="max-w-full truncate leading-tight">{t(item.labelKey)}</span>
              </button>
            );
          })}
        </nav>
      )}

      {/* Settings Modal */}
      {showSettings && (
        <CloudSettingsModal
          business={activeBusiness}
          lang={lang}
          onChangeLanguage={handleChangeLanguage}
          t={t}
          user={user}
          onSaveBusiness={(bizData) => {
            ledgerService.saveBusiness(bizData);
            refresh();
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
          className="toast-above-nav pointer-events-none fixed left-1/2 z-[60] max-w-[90vw] -translate-x-1/2 rounded-xl bg-slate-900 px-4 py-2.5 text-center text-xs font-semibold text-white shadow-lg"
        >
          {toast.message}
        </div>
      )}
    </div>
  );
}
