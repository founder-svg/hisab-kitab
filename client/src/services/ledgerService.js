import { getSupabaseClient } from '../config/cloudConfig';
import { cloudinaryDriveService } from './cloudinaryDriveService';
import { storage } from '../utils/storage';
import { dateSortValue, roundMoney, todayLocalISODate } from '../utils/format';

const STORAGE_KEYS = {
  businesses: 'hk_businesses',
  activeBusinessId: 'hk_active_business_id',
  parties: 'hk_parties',
  transactions: 'hk_transactions',
  cashbook: 'hk_cashbook',
  bills: 'hk_bills',
};

const changeListeners = new Set();

// Subscribe to local data mutations (used by the GitHub sync engine to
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

function readList(key, fallback = []) {
  try {
    const raw = storage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function writeList(key, value) {
  storage.setItem(key, JSON.stringify(value));
}

function ensureDefaultBusiness() {
  let businesses = readList(STORAGE_KEYS.businesses, []);
  if (businesses.length === 0) {
    const now = new Date().toISOString();
    const def = {
      id: uid('biz'),
      slug: 'my-business',
      name: 'My Business Khata',
      owner_name: 'Business Owner',
      phone: '',
      upi_id: '',
      gstin: '',
      address: '',
      currency: 'INR',
      created_at: now,
      updated_at: now,
    };
    businesses = [def];
    writeList(STORAGE_KEYS.businesses, businesses);
    storage.setItem(STORAGE_KEYS.activeBusinessId, def.id);
  }
  return businesses;
}

export const ledgerService = {
  // --- Businesses (Multi-Khata) ---
  getBusinesses() {
    return ensureDefaultBusiness();
  },

  getActiveBusinessId() {
    const businesses = ensureDefaultBusiness();
    const saved = storage.getItem(STORAGE_KEYS.activeBusinessId);
    if (saved && businesses.some((b) => b.id === saved)) return saved;
    storage.setItem(STORAGE_KEYS.activeBusinessId, businesses[0].id);
    return businesses[0].id;
  },

  getActiveBusiness() {
    const businesses = ensureDefaultBusiness();
    const activeId = this.getActiveBusinessId();
    return businesses.find((b) => b.id === activeId) || businesses[0];
  },

  setActiveBusiness(id) {
    storage.setItem(STORAGE_KEYS.activeBusinessId, id);
  },

  saveBusiness(businessData) {
    const businesses = ensureDefaultBusiness();
    const now = new Date().toISOString();
    if (businessData.id) {
      const updated = businesses.map((b) =>
        b.id === businessData.id ? { ...b, ...businessData, updated_at: now } : b
      );
      writeList(STORAGE_KEYS.businesses, updated);
      emitChange('business');
      return updated.find((b) => b.id === businessData.id);
    }
    const created = {
      id: uid('biz'),
      slug: (businessData.name || 'business').toLowerCase().replace(/[^a-z0-9]+/g, '-'),
      currency: 'INR',
      created_at: now,
      updated_at: now,
      ...businessData,
    };
    businesses.push(created);
    writeList(STORAGE_KEYS.businesses, businesses);
    storage.setItem(STORAGE_KEYS.activeBusinessId, created.id);
    emitChange('business');
    return created;
  },

  // --- Parties (Customers & Suppliers) ---
  getParties(businessId = this.getActiveBusinessId()) {
    return readList(STORAGE_KEYS.parties, []).filter(
      (p) => p.business_id === businessId && !p.is_archived
    );
  },

  addParty(partyInput) {
    const businessId = partyInput.business_id || this.getActiveBusinessId();
    const now = new Date().toISOString();
    const party = {
      id: uid('pty'),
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

    const all = readList(STORAGE_KEYS.parties, []);
    all.unshift(party);
    writeList(STORAGE_KEYS.parties, all);

    // Optional Supabase sync
    const sb = getSupabaseClient();
    if (sb) {
      sb.from('parties').insert([party]).then(() => {}).catch(() => {});
    }
    emitChange('party');
    return party;
  },

  updateParty(id, patch) {
    const now = new Date().toISOString();
    const all = readList(STORAGE_KEYS.parties, []).map((p) =>
      p.id === id ? { ...p, ...patch, updated_at: now } : p
    );
    writeList(STORAGE_KEYS.parties, all);
    emitChange('party');
    return all.find((p) => p.id === id);
  },

  deleteParty(id) {
    const all = readList(STORAGE_KEYS.parties, []).map((p) =>
      p.id === id ? { ...p, is_archived: true, updated_at: new Date().toISOString() } : p
    );
    writeList(STORAGE_KEYS.parties, all);
    emitChange('party');
  },

  // --- Ledger Transactions ("You Gave ₹" / "You Got ₹") ---
  getTransactions(businessId = this.getActiveBusinessId(), partyId = null) {
    return readList(STORAGE_KEYS.transactions, [])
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
    const tx = {
      id: uid('tx'),
      business_id: businessId,
      party_id: txInput.party_id,
      tx_type: txInput.tx_type === 'got' ? 'got' : 'gave', // 'gave' = You Gave (+), 'got' = You Got (-)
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

    const all = readList(STORAGE_KEYS.transactions, []);
    all.unshift(tx);
    writeList(STORAGE_KEYS.transactions, all);

    const sb = getSupabaseClient();
    if (sb) {
      sb.from('ledger_transactions').insert([tx]).then(() => {}).catch(() => {});
    }
    emitChange('transaction');
    return tx;
  },

  updateTransaction(id, patch) {
    const now = new Date().toISOString();
    const all = readList(STORAGE_KEYS.transactions, []).map((t) => {
      if (t.id !== id) return t;
      const next = {
        ...t,
        ...patch,
        tx_type: (patch.tx_type ?? t.tx_type) === 'got' ? 'got' : 'gave',
        amount:
          patch.amount !== undefined
            ? Math.abs(roundMoney(patch.amount))
            : Math.abs(roundMoney(t.amount)),
        notes: patch.notes !== undefined ? String(patch.notes).trim() : t.notes,
        bill_number:
          patch.bill_number !== undefined ? String(patch.bill_number).trim() : t.bill_number,
        updated_at: now,
      };
      return next;
    });
    writeList(STORAGE_KEYS.transactions, all);
    emitChange('transaction');
    return all.find((t) => t.id === id);
  },

  deleteTransaction(id) {
    const all = readList(STORAGE_KEYS.transactions, []).map((t) =>
      t.id === id ? { ...t, is_deleted: true, updated_at: new Date().toISOString() } : t
    );
    writeList(STORAGE_KEYS.transactions, all);
    emitChange('transaction');
  },

  // Calculate net balance for a party:
  // Positive (+) => "You Will Get ₹" (Green)
  // Negative (-) => "You Will Give ₹" (Red)
  getPartyBalance(party, transactions = null) {
    if (!party) return { net: 0, totalGave: 0, totalGot: 0, lastTxDate: null };
    const txs = transactions || this.getTransactions(party.business_id, party.id);

    let totalGave = party.opening_balance > 0 && party.opening_type === 'gave' ? Number(party.opening_balance) : 0;
    let totalGot = party.opening_balance > 0 && party.opening_type === 'got' ? Number(party.opening_balance) : 0;

    txs.forEach((t) => {
      if (t.tx_type === 'gave') totalGave += Number(t.amount) || 0;
      else totalGot += Number(t.amount) || 0;
    });

    const roundedGave = roundMoney(totalGave);
    const roundedGot = roundMoney(totalGot);

    return {
      totalGave: roundedGave,
      totalGot: roundedGot,
      net: roundMoney(roundedGave - roundedGot),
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
    let netSum = 0;

    const enrichedParties = parties.map((p) => {
      const pTxs = allTxs.filter((t) => t.party_id === p.id);
      const bal = this.getPartyBalance(p, pTxs);
      youWillGive += bal.totalGave;
      youWillGet += bal.totalGot;
      netSum += bal.net;
      return {
        ...p,
        balance: bal.net,
        totalGave: bal.totalGave,
        totalGot: bal.totalGot,
        lastTxDate: bal.lastTxDate,
        txCount: pTxs.length,
      };
    });

    enrichedParties.sort((a, b) => dateSortValue(b.lastTxDate) - dateSortValue(a.lastTxDate));

    const roundedWillGive = roundMoney(youWillGive);
    const roundedWillGet = roundMoney(youWillGet);
    // You Got = You Will Give − You Will Get (exact tally across all customers)
    const youGot = roundMoney(roundedWillGive - roundedWillGet);
    const netBalance = roundMoney(netSum);

    return {
      youWillGive: roundedWillGive,
      youWillGet: roundedWillGet,
      youGot,
      youGave: roundedWillGive,
      netBalance,
      parties: enrichedParties,
    };
  },

  // --- Cashbook (Daily Cash In / Out) ---
  getCashbook(businessId = this.getActiveBusinessId()) {
    return readList(STORAGE_KEYS.cashbook, [])
      .filter((c) => !c.is_deleted && c.business_id === businessId)
      .sort((a, b) => dateSortValue(b.entry_date) - dateSortValue(a.entry_date));
  },

  addCashbookEntry(entry) {
    const businessId = entry.business_id || this.getActiveBusinessId();
    const now = new Date().toISOString();
    const record = {
      id: uid('cb'),
      business_id: businessId,
      entry_type: entry.entry_type === 'out' ? 'out' : 'in',
      amount: Math.abs(Number(entry.amount) || 0),
      payment_mode: entry.payment_mode || 'Cash',
      category: entry.category || 'General',
      notes: String(entry.notes || '').trim(),
      entry_date: entry.entry_date || now,
      created_at: now,
      updated_at: now,
    };
    const all = readList(STORAGE_KEYS.cashbook, []);
    all.unshift(record);
    writeList(STORAGE_KEYS.cashbook, all);
    emitChange('cashbook');
    return record;
  },

  deleteCashbookEntry(id) {
    // Soft delete so the deletion syncs to other devices and never resurrects.
    const all = readList(STORAGE_KEYS.cashbook, []).map((c) =>
      c.id === id ? { ...c, is_deleted: true, updated_at: new Date().toISOString() } : c
    );
    writeList(STORAGE_KEYS.cashbook, all);
    emitChange('cashbook');
  },

  // --- Bills & Invoices ---
  getBills(businessId = this.getActiveBusinessId()) {
    return readList(STORAGE_KEYS.bills, [])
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

    const all = readList(STORAGE_KEYS.bills, []);
    all.unshift(bill);
    writeList(STORAGE_KEYS.bills, all);
    emitChange('bill');

    // Auto-post balance to Party Ledger if linked to a party
    if (bill.party_id && billInput.post_to_ledger !== false) {
      const due = Math.max(0, total - paid);
      if (bill.bill_type === 'sale' && due > 0) {
        this.addTransaction({
          business_id: businessId,
          party_id: bill.party_id,
          tx_type: 'gave',
          amount: due,
          payment_mode: 'Credit Bill',
          bill_number: bill.bill_number,
          notes: `Bill #${bill.bill_number} (Total ₹${total}, Paid ₹${paid})`,
        });
      } else if (bill.bill_type === 'purchase' && due > 0) {
        this.addTransaction({
          business_id: businessId,
          party_id: bill.party_id,
          tx_type: 'got',
          amount: due,
          payment_mode: 'Credit Bill',
          bill_number: bill.bill_number,
          notes: `Purchase #${bill.bill_number} (Total ₹${total}, Paid ₹${paid})`,
        });
      }
    }

    return bill;
  },

  deleteBill(id) {
    // Soft delete so the deletion syncs to other devices and never resurrects.
    const all = readList(STORAGE_KEYS.bills, []).map((b) =>
      b.id === id ? { ...b, is_deleted: true, updated_at: new Date().toISOString() } : b
    );
    writeList(STORAGE_KEYS.bills, all);
    emitChange('bill');
  },

  // --- Full Database Export / Import (for GitHub DB Sync & JSON Backup) ---
  exportFullDatabase() {
    return {
      version: 2,
      exported_at: new Date().toISOString(),
      // Read raw businesses (do not auto-create a default) so a brand-new
      // device syncing from the cloud never injects a phantom khata.
      businesses: readList(STORAGE_KEYS.businesses, []),
      parties: readList(STORAGE_KEYS.parties, []),
      transactions: readList(STORAGE_KEYS.transactions, []),
      cashbook: readList(STORAGE_KEYS.cashbook, []),
      bills: readList(STORAGE_KEYS.bills, []),
      // Include soft-deleted records (tombstones) so deletions sync too.
      drive_files: cloudinaryDriveService.exportAll(),
    };
  },

  importFullDatabase(payload, options = {}) {
    if (!payload || typeof payload !== 'object') return false;
    const { preserveActiveBusiness = true, silent = false } = options;

    if (Array.isArray(payload.businesses) && payload.businesses.length > 0) {
      writeList(STORAGE_KEYS.businesses, payload.businesses);
      const currentActive = storage.getItem(STORAGE_KEYS.activeBusinessId);
      const keepCurrent =
        preserveActiveBusiness &&
        currentActive &&
        payload.businesses.some((b) => b.id === currentActive);
      if (!keepCurrent) {
        storage.setItem(STORAGE_KEYS.activeBusinessId, payload.businesses[0].id);
      }
    }
    if (Array.isArray(payload.parties)) writeList(STORAGE_KEYS.parties, payload.parties);
    if (Array.isArray(payload.transactions)) writeList(STORAGE_KEYS.transactions, payload.transactions);
    if (Array.isArray(payload.cashbook)) writeList(STORAGE_KEYS.cashbook, payload.cashbook);
    if (Array.isArray(payload.bills)) writeList(STORAGE_KEYS.bills, payload.bills);
    if (Array.isArray(payload.drive_files)) {
      // Drive listener is not fired here; a single change event below covers it.
      cloudinaryDriveService.replaceAll(payload.drive_files, { silent: true });
    }
    if (!silent) emitChange('import');
    return true;
  },
};
