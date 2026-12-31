import { cloudinaryDriveService } from './cloudinaryDriveService';
import { storage } from '../utils/storage';
import { dateSortValue, roundMoney, todayLocalISODate } from '../utils/format';

const LEGACY_KEYS = {
  businesses: 'hk_businesses',
  activeBusinessId: 'hk_active_business_id',
  parties: 'hk_parties',
  transactions: 'hk_transactions',
  cashbook: 'hk_cashbook',
  bills: 'hk_bills',
};

const LEGACY_CLAIMED_KEY = 'hk_legacy_owner_claimed';
const SCOPED_FIELDS = ['businesses', 'activeBusinessId', 'parties', 'transactions', 'cashbook', 'bills'];

let activeOwnerKey = null;
const changeListeners = new Set();

function storageKey(field) {
  if (!activeOwnerKey) return LEGACY_KEYS[field];
  return `hk_acct_${activeOwnerKey}_${field}`;
}

function migrateLegacyIfNeeded(ownerKey) {
  if (!ownerKey) return;
  const claimedBy = storage.getItem(LEGACY_CLAIMED_KEY);
  if (claimedBy) return;

  const hasLegacyData = ['businesses', 'parties', 'transactions', 'cashbook', 'bills'].some((field) => {
    const raw = storage.getItem(LEGACY_KEYS[field]);
    if (!raw) return false;
    try {
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) && parsed.length > 0;
    } catch {
      return false;
    }
  });

  if (!hasLegacyData) {
    storage.setItem(LEGACY_CLAIMED_KEY, ownerKey);
    return;
  }

  SCOPED_FIELDS.forEach((field) => {
    const scoped = `hk_acct_${ownerKey}_${field}`;
    const existing = storage.getItem(scoped);
    const legacy = storage.getItem(LEGACY_KEYS[field]);
    if (existing === null && legacy !== null) {
      storage.setItem(scoped, legacy);
    }
  });
  storage.setItem(LEGACY_CLAIMED_KEY, ownerKey);
}

// Subscribe to local data mutations (used by the cloud sync engine to
// schedule debounced auto-sync). Returns an unsubscribe function.
export function onLedgerChange(listener) {
  changeListeners.add(listener);
  return () => changeListeners.delete(listener);
}

function emitChange(entity) {
  changeListeners.forEach((listener) => {
    try {
      listener(entity);
    } catch {
      // Ignore listener failures.
    }
  });
}

function uid(prefix = 'id') {
  try {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
      return crypto.randomUUID();
    }
  } catch {
    // randomUUID requires a secure context (Safari / older browsers)
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function readList(field, fallback = []) {
  try {
    const raw = storage.getItem(storageKey(field));
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function writeList(field, value) {
  storage.setItem(storageKey(field), JSON.stringify(value));
}

function ensureDefaultBusiness() {
  const all = readList('businesses', []);
  const active = all.filter((b) => !b.is_deleted);
  if (active.length === 0) {
    const now = new Date().toISOString();
    const def = {
      id: uid('biz'),
      owner_key: activeOwnerKey || '',
      slug: 'my-business',
      name: 'My Business Khata',
      owner_name: 'Business Owner',
      phone: '',
      upi_id: '',
      gstin: '',
      address: '',
      currency: 'INR',
      is_deleted: false,
      created_at: now,
      updated_at: now,
    };
    const next = [...all, def];
    writeList('businesses', next);
    storage.setItem(storageKey('activeBusinessId'), def.id);
    return [def];
  }
  return active;
}

export const ledgerService = {
  // --- Account Isolation ---
  setActiveOwner(ownerKey) {
    const next = ownerKey ? String(ownerKey).trim() : null;
    if (next) migrateLegacyIfNeeded(next);
    activeOwnerKey = next;
  },

  getActiveOwner() {
    return activeOwnerKey;
  },

  // --- Businesses (Multi-Khata, scoped to active owner) ---
  getBusinesses() {
    return ensureDefaultBusiness();
  },

  getActiveBusinessId() {
    const businesses = ensureDefaultBusiness();
    const key = storageKey('activeBusinessId');
    const saved = storage.getItem(key);
    if (saved && businesses.some((b) => b.id === saved)) return saved;
    storage.setItem(key, businesses[0].id);
    return businesses[0].id;
  },

  getActiveBusiness() {
    const businesses = ensureDefaultBusiness();
    const activeId = this.getActiveBusinessId();
    return businesses.find((b) => b.id === activeId) || businesses[0];
  },

  setActiveBusiness(id) {
    storage.setItem(storageKey('activeBusinessId'), id);
  },

  saveBusiness(businessData) {
    ensureDefaultBusiness();
    const all = readList('businesses', []);
    const now = new Date().toISOString();
    if (businessData.id) {
      const updated = all.map((b) =>
        b.id === businessData.id
          ? {
              ...b,
              ...businessData,
              ...(businessData.name
                ? { slug: String(businessData.name).toLowerCase().replace(/[^a-z0-9]+/g, '-') }
                : {}),
              owner_key: activeOwnerKey || b.owner_key || '',
              updated_at: now,
            }
          : b
      );
      writeList('businesses', updated);
      emitChange('business');
      return updated.find((b) => b.id === businessData.id);
    }
    const created = {
      id: uid('biz'),
      owner_key: activeOwnerKey || '',
      slug: (businessData.name || 'business').toLowerCase().replace(/[^a-z0-9]+/g, '-'),
      currency: 'INR',
      is_deleted: false,
      created_at: now,
      updated_at: now,
      ...businessData,
    };
    all.push(created);
    writeList('businesses', all);
    storage.setItem(storageKey('activeBusinessId'), created.id);
    emitChange('business');
    return created;
  },

  deleteBusiness(id) {
    const active = ensureDefaultBusiness();
    if (active.length <= 1) {
      return { ok: false, error: 'Keep at least one Khata book.' };
    }
    const target = active.find((b) => b.id === id);
    if (!target) {
      return { ok: false, error: 'Khata book not found.' };
    }

    const now = new Date().toISOString();
    const allBusinesses = readList('businesses', []).map((b) =>
      b.id === id ? { ...b, is_deleted: true, updated_at: now } : b
    );
    writeList('businesses', allBusinesses);

    // Soft-delete linked records so they don't linger or reappear during cloud sync.
    writeList(
      'parties',
      readList('parties', []).map((p) =>
        p.business_id === id && !p.is_archived ? { ...p, is_archived: true, updated_at: now } : p
      )
    );
    writeList(
      'transactions',
      readList('transactions', []).map((t) =>
        t.business_id === id && !t.is_deleted ? { ...t, is_deleted: true, updated_at: now } : t
      )
    );
    writeList(
      'cashbook',
      readList('cashbook', []).map((c) =>
        c.business_id === id && !c.is_deleted ? { ...c, is_deleted: true, updated_at: now } : c
      )
    );
    writeList(
      'bills',
      readList('bills', []).map((b) =>
        b.business_id === id && !b.is_deleted ? { ...b, is_deleted: true, updated_at: now } : b
      )
    );

    const remaining = allBusinesses.filter((b) => !b.is_deleted);
    const activeKey = storageKey('activeBusinessId');
    let nextActiveId = storage.getItem(activeKey);
    if (nextActiveId === id || !remaining.some((b) => b.id === nextActiveId)) {
      nextActiveId = remaining[0]?.id || '';
      if (nextActiveId) storage.setItem(activeKey, nextActiveId);
    }

    emitChange('business');
    return { ok: true, deletedName: target.name, nextActiveId };
  },

  // --- Parties (Customers) ---
  getParties(businessId = this.getActiveBusinessId()) {
    return readList('parties', []).filter(
      (p) => p.business_id === businessId && !p.is_archived
    );
  },

  addParty(partyInput) {
    const businessId = partyInput.business_id || this.getActiveBusinessId();
    const now = new Date().toISOString();
    const party = {
      id: uid('pty'),
      owner_key: activeOwnerKey || '',
      business_id: businessId,
      name: String(partyInput.name || '').trim(),
      phone: String(partyInput.phone || '').trim(),
      email: String(partyInput.email || '').trim(),
      party_type: 'customer',
      address: String(partyInput.address || '').trim(),
      gstin: String(partyInput.gstin || '').trim(),
      opening_balance: Math.abs(roundMoney(partyInput.opening_balance)),
      opening_type: partyInput.opening_type === 'got' ? 'got' : 'gave',
      credit_limit: Number(partyInput.credit_limit) || 0,
      reminder_date: partyInput.reminder_date || '',
      notes: String(partyInput.notes || '').trim(),
      is_archived: false,
      created_at: now,
      updated_at: now,
    };

    const all = readList('parties', []);
    all.unshift(party);
    writeList('parties', all);

    emitChange('party');
    return party;
  },

  updateParty(id, patch) {
    const now = new Date().toISOString();
    const all = readList('parties', []).map((p) =>
      p.id === id ? { ...p, ...patch, updated_at: now } : p
    );
    writeList('parties', all);
    emitChange('party');
    return all.find((p) => p.id === id);
  },

  deleteParty(id) {
    const all = readList('parties', []).map((p) =>
      p.id === id ? { ...p, is_archived: true, updated_at: new Date().toISOString() } : p
    );
    writeList('parties', all);
    emitChange('party');
  },

  // --- Ledger Transactions ("You Will Give ₹" / "You Will Get ₹") ---
  getTransactions(businessId = this.getActiveBusinessId(), partyId = null) {
    return readList('transactions', [])
      .filter(
        (t) =>
          !t.is_deleted &&
          t.business_id === businessId &&
          (!partyId || t.party_id === partyId)
      )
      .sort((a, b) => dateSortValue(b.tx_date) - dateSortValue(a.tx_date));
  },

  addTransaction(txInput) {
    const businessId = txInput.business_id || this.getActiveBusinessId();
    const now = new Date().toISOString();
    const allowedTypes = ['gave', 'got', 'received'];
    const txType = allowedTypes.includes(txInput.tx_type) ? txInput.tx_type : 'gave';
    const tx = {
      id: uid('tx'),
      owner_key: activeOwnerKey || '',
      business_id: businessId,
      party_id: txInput.party_id,
      tx_type: txType, // 'gave' = You Will Give | 'got' = You Will Get | 'received' = You Got
      amount: Math.abs(roundMoney(txInput.amount)),
      payment_mode: txInput.payment_mode || 'Cash',
      tx_date: txInput.tx_date || now,
      notes: String(txInput.notes || '').trim(),
      bill_number: String(txInput.bill_number || '').trim(),
      attachment_url: txInput.attachment_url || '',
      attachment_public_id: txInput.attachment_public_id || '',
      ...(txInput.attachment_local_only ? { attachment_local_only: true } : {}),
      is_deleted: false,
      created_at: now,
      updated_at: now,
    };

    const all = readList('transactions', []);
    all.unshift(tx);
    writeList('transactions', all);

    emitChange('transaction');
    return tx;
  },

  updateTransaction(id, patch) {
    const now = new Date().toISOString();
    const allowedTypes = ['gave', 'got', 'received'];
    const all = readList('transactions', []).map((t) => {
      if (t.id !== id) return t;
      const rawType = patch.tx_type ?? t.tx_type;
      return {
        ...t,
        ...patch,
        tx_type: allowedTypes.includes(rawType) ? rawType : 'gave',
        amount:
          patch.amount !== undefined
            ? Math.abs(roundMoney(patch.amount))
            : Math.abs(roundMoney(t.amount)),
        notes: patch.notes !== undefined ? String(patch.notes).trim() : t.notes,
        bill_number:
          patch.bill_number !== undefined ? String(patch.bill_number).trim() : t.bill_number,
        updated_at: now,
      };
    });
    writeList('transactions', all);
    emitChange('transaction');
    return all.find((t) => t.id === id);
  },

  deleteTransaction(id) {
    const all = readList('transactions', []).map((t) =>
      t.id === id ? { ...t, is_deleted: true, updated_at: new Date().toISOString() } : t
    );
    writeList('transactions', all);
    emitChange('transaction');
  },

  // Calculate balances for a party:
  //   You Got     = You Will Give ('gave') − You Will Get ('got')
  //   Net Balance = You Got − Received ('received')
  getPartyBalance(party, transactions = null) {
    if (!party) {
      return { net: 0, youGot: 0, totalGave: 0, totalGot: 0, totalReceived: 0, lastTxDate: null };
    }
    const txs = transactions || this.getTransactions(party.business_id, party.id);

    let totalGave = party.opening_balance > 0 && party.opening_type === 'gave' ? Number(party.opening_balance) : 0;
    let totalGot = party.opening_balance > 0 && party.opening_type === 'got' ? Number(party.opening_balance) : 0;
    let totalReceived = 0;

    txs.forEach((t) => {
      const amt = Number(t.amount) || 0;
      if (t.tx_type === 'gave') totalGave += amt;
      else if (t.tx_type === 'received') totalReceived += amt;
      else totalGot += amt;
    });

    const roundedGave = roundMoney(totalGave);
    const roundedGot = roundMoney(totalGot);
    const roundedReceived = roundMoney(totalReceived);
    const youGot = roundMoney(roundedGave - roundedGot);

    return {
      totalGave: roundedGave,
      totalGot: roundedGot,
      totalReceived: roundedReceived,
      youGot,
      net: roundMoney(youGot - roundedReceived),
      lastTxDate: txs[0]?.tx_date || party.updated_at || party.created_at,
    };
  },

  getBusinessSummary(businessId = this.getActiveBusinessId(), partyTypeFilter = null) {
    const parties = this.getParties(businessId).filter(
      (p) => !partyTypeFilter || p.party_type === partyTypeFilter
    );
    const allTxs = this.getTransactions(businessId);

    let youWillGive = 0;
    let youWillGet = 0;
    let totalReceived = 0;
    let netSum = 0;

    const enrichedParties = parties.map((p) => {
      const pTxs = allTxs.filter((t) => t.party_id === p.id);
      const bal = this.getPartyBalance(p, pTxs);
      youWillGive += bal.totalGave;
      youWillGet += bal.totalGot;
      totalReceived += bal.totalReceived;
      netSum += bal.net;
      return {
        ...p,
        balance: bal.net,
        youGot: bal.youGot,
        totalGave: bal.totalGave,
        totalGot: bal.totalGot,
        totalReceived: bal.totalReceived,
        lastTxDate: bal.lastTxDate,
        txCount: pTxs.length,
      };
    });

    enrichedParties.sort((a, b) => dateSortValue(b.lastTxDate) - dateSortValue(a.lastTxDate));

    const roundedWillGive = roundMoney(youWillGive);
    const roundedWillGet = roundMoney(youWillGet);
    const roundedReceived = roundMoney(totalReceived);
    // You Got = You Will Give − You Will Get
    const youGot = roundMoney(roundedWillGive - roundedWillGet);
    // Net Balance = You Got − Received (total across all customers)
    const netBalance = roundMoney(netSum);

    return {
      youWillGive: roundedWillGive,
      youWillGet: roundedWillGet,
      youGot,
      youGave: roundedWillGive,
      totalReceived: roundedReceived,
      netBalance,
      parties: enrichedParties,
    };
  },

  // --- Cashbook (kept for backward-compatible backups/sync only) ---
  getCashbook(businessId = this.getActiveBusinessId()) {
    return readList('cashbook', [])
      .filter((c) => !c.is_deleted && c.business_id === businessId)
      .sort((a, b) => dateSortValue(b.entry_date) - dateSortValue(a.entry_date));
  },

  addCashbookEntry(entry) {
    const businessId = entry.business_id || this.getActiveBusinessId();
    const now = new Date().toISOString();
    const record = {
      id: uid('cb'),
      owner_key: activeOwnerKey || '',
      business_id: businessId,
      entry_type: entry.entry_type === 'out' ? 'out' : 'in',
      amount: Math.abs(roundMoney(entry.amount)),
      payment_mode: entry.payment_mode || 'Cash',
      category: entry.category || 'General',
      notes: String(entry.notes || '').trim(),
      entry_date: entry.entry_date || now,
      created_at: now,
      updated_at: now,
    };
    const all = readList('cashbook', []);
    all.unshift(record);
    writeList('cashbook', all);
    emitChange('cashbook');
    return record;
  },

  deleteCashbookEntry(id) {
    const all = readList('cashbook', []).map((c) =>
      c.id === id ? { ...c, is_deleted: true, updated_at: new Date().toISOString() } : c
    );
    writeList('cashbook', all);
    emitChange('cashbook');
  },

  // --- Bills (kept for backward-compatible backups/sync only) ---
  getBills(businessId = this.getActiveBusinessId()) {
    return readList('bills', [])
      .filter((b) => !b.is_deleted && b.business_id === businessId)
      .sort(
        (a, b) =>
          dateSortValue(b.bill_date || b.created_at) - dateSortValue(a.bill_date || a.created_at)
      );
  },

  addBill(billInput) {
    const businessId = billInput.business_id || this.getActiveBusinessId();
    const total = Number(billInput.total_amount) || 0;
    const paid = Number(billInput.paid_amount) || 0;
    const status = paid >= total && total > 0 ? 'paid' : paid > 0 ? 'partial' : 'unpaid';

    const bill = {
      id: uid('bill'),
      owner_key: activeOwnerKey || '',
      business_id: businessId,
      party_id: billInput.party_id || null,
      party_name: billInput.party_name || 'Walk-in Customer',
      bill_number: billInput.bill_number || `INV-${Date.now().toString().slice(-6)}`,
      bill_type: billInput.bill_type === 'purchase' ? 'purchase' : 'sale',
      subtotal: Number(billInput.subtotal) || total,
      gst_amount: Number(billInput.gst_amount) || 0,
      total_amount: total,
      paid_amount: paid,
      status,
      items: Array.isArray(billInput.items) ? billInput.items : [],
      bill_date: billInput.bill_date || todayLocalISODate(),
      notes: billInput.notes || '',
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };

    const all = readList('bills', []);
    all.unshift(bill);
    writeList('bills', all);
    emitChange('bill');
    return bill;
  },

  deleteBill(id) {
    const all = readList('bills', []).map((b) =>
      b.id === id ? { ...b, is_deleted: true, updated_at: new Date().toISOString() } : b
    );
    writeList('bills', all);
    emitChange('bill');
  },

  // --- Full Database Export / Import (strictly scoped to active owner) ---
  exportFullDatabase() {
    return {
      version: 3,
      owner_key: activeOwnerKey || '',
      exported_at: new Date().toISOString(),
      businesses: readList('businesses', []),
      parties: readList('parties', []),
      transactions: readList('transactions', []),
      cashbook: readList('cashbook', []),
      bills: readList('bills', []),
      drive_files: cloudinaryDriveService
        .exportAll()
        .filter((f) => !activeOwnerKey || !f.owner_key || f.owner_key === activeOwnerKey),
    };
  },

  importFullDatabase(payload, options = {}) {
    if (!payload || typeof payload !== 'object') return false;
    const { preserveActiveBusiness = true, silent = false } = options;

    const stamp = (list) =>
      list.map((item) => (activeOwnerKey ? { ...item, owner_key: activeOwnerKey } : item));

    if (Array.isArray(payload.businesses) && payload.businesses.length > 0) {
      const nextBusinesses = stamp(payload.businesses);
      writeList('businesses', nextBusinesses);
      const key = storageKey('activeBusinessId');
      const currentActive = storage.getItem(key);
      const keepCurrent =
        preserveActiveBusiness &&
        currentActive &&
        nextBusinesses.some((b) => b.id === currentActive);
      if (!keepCurrent) {
        storage.setItem(key, nextBusinesses[0].id);
      }
    }
    if (Array.isArray(payload.parties)) writeList('parties', stamp(payload.parties));
    if (Array.isArray(payload.transactions)) writeList('transactions', stamp(payload.transactions));
    if (Array.isArray(payload.cashbook)) writeList('cashbook', stamp(payload.cashbook));
    if (Array.isArray(payload.bills)) writeList('bills', stamp(payload.bills));
    if (Array.isArray(payload.drive_files)) {
      const otherOwners = activeOwnerKey
        ? cloudinaryDriveService
            .exportAll()
            .filter((f) => f.owner_key && f.owner_key !== activeOwnerKey)
        : [];
      cloudinaryDriveService.replaceAll([...stamp(payload.drive_files), ...otherOwners], {
        silent: true,
      });
    }
    if (!silent) emitChange('import');
    return true;
  },
};
