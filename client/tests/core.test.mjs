import test from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';

// Resolve extensionless relative imports (used by Vite) and stub browser-only config.
registerHooks({
  resolve(specifier, context, next) {
    if (specifier.startsWith('.')) {
      if (specifier.endsWith('/cloudConfig')) {
        return next(
          'data:text/javascript,export function getCloudSettings(){return {};} export function isCloudinaryConfigured(){return false;}',
          context
        );
      }
      if (!specifier.endsWith('.js')) return next(`${specifier}.js`, context);
    }
    return next(specifier, context);
  },
});

const store = new Map();
globalThis.window = {
  localStorage: {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: (k) => store.delete(k),
  },
};

const format = await import('../src/utils/format.js');
const dbMerge = await import('../src/utils/dbMerge.js');
const { ledgerService } = await import('../src/services/ledgerService.js');

test('roundMoney avoids floating-point drift and -0', () => {
  assert.equal(format.roundMoney(100.1 + 200.2 - 300.3), 0);
  assert.equal(Object.is(format.roundMoney(-0), 0), true);
  assert.equal(Object.is(format.roundMoney(-0.0001), 0), true);
  assert.equal(format.roundMoney(12.345), 12.35);
});

test('formatINR formats Indian rupees consistently', () => {
  assert.equal(format.formatINR(0), '₹0');
  assert.equal(format.formatINR(-1250), '₹1,250');
  assert.equal(format.formatINR(1250.5), '₹1,250.50');
});

test('buildWhatsAppReminderUrl adapts to positive, negative, and zero balances', () => {
  const party = { name: 'Ramesh', phone: '9876543210' };
  const business = { name: 'My Shop', upi_id: 'shop@upi' };

  const pos = decodeURIComponent(format.buildWhatsAppReminderUrl({ party, balance: 500, business }));
  assert.ok(pos.startsWith('https://wa.me/919876543210?text='));
  assert.ok(pos.includes('pending balance'));
  assert.ok(pos.includes('upi://pay') && pos.includes('am=500.00'));

  const neg = decodeURIComponent(format.buildWhatsAppReminderUrl({ party, balance: -250, business }));
  assert.ok(neg.includes('credit balance'));
  assert.ok(!neg.includes('upi://pay'));

  const zero = decodeURIComponent(format.buildWhatsAppReminderUrl({ party, balance: 0, business }));
  assert.ok(zero.includes('completely settled'));
  assert.ok(!zero.includes('upi://pay'));
});

test('toCloudDatabase strips data: URLs and mergeDatabases preserves local blobs', () => {
  const localDb = {
    businesses: [{ id: 'b1', name: 'Shop', updated_at: '2026-01-01T00:00:00.000Z' }],
    parties: [{ id: 'p1', name: 'Ramesh', updated_at: '2026-01-01T00:00:00.000Z' }],
    transactions: [
      { id: 't1', amount: 100, attachment_url: 'data:image/png;base64,AAAA', updated_at: '2026-01-01T00:00:00.000Z' },
      { id: 't2', amount: 200, attachment_url: 'https://res.cloudinary.com/demo/r.jpg', updated_at: '2026-01-01T00:00:00.000Z' },
    ],
    cashbook: [],
    bills: [],
    drive_files: [
      { id: 'f1', web_view_link: 'data:image/jpeg;base64,BBBB', updated_at: '2026-01-01T00:00:00.000Z' },
    ],
    auth: { users: [] },
  };

  const cloudDb = dbMerge.toCloudDatabase(localDb);
  assert.equal(cloudDb.transactions[0].attachment_url, '');
  assert.equal(cloudDb.transactions[0].attachment_local_only, true);
  assert.equal(cloudDb.transactions[1].attachment_url, 'https://res.cloudinary.com/demo/r.jpg');
  assert.equal(cloudDb.drive_files[0].web_view_link, '');
  assert.equal(cloudDb.drive_files[0].local_only, true);

  const remoteNewer = {
    ...cloudDb,
    transactions: [
      { ...cloudDb.transactions[0], notes: 'edited on phone', updated_at: '2026-01-02T00:00:00.000Z' },
      cloudDb.transactions[1],
    ],
  };
  const merged = dbMerge.mergeDatabases(localDb, remoteNewer);
  const t1 = merged.data.transactions.find((t) => t.id === 't1');
  assert.equal(t1.notes, 'edited on phone');
  assert.equal(t1.attachment_url, 'data:image/png;base64,AAAA');
  assert.equal(dbMerge.cloudDatabasesEqual(localDb, cloudDb), true);
});

test('multi-customer totals and edit flows compute correctly', () => {
  store.clear();
  const biz = ledgerService.getActiveBusiness();

  const a = ledgerService.addParty({ name: 'Ramesh', opening_balance: 0 });
  const txA1 = ledgerService.addTransaction({ business_id: biz.id, party_id: a.id, tx_type: 'gave', amount: 1000, payment_mode: 'Opening' });
  ledgerService.addTransaction({ business_id: biz.id, party_id: a.id, tx_type: 'got', amount: 400, payment_mode: 'Opening' });

  const b = ledgerService.addParty({ name: 'Suresh', opening_balance: 0 });
  ledgerService.addTransaction({ business_id: biz.id, party_id: b.id, tx_type: 'gave', amount: 200 });
  ledgerService.addTransaction({ business_id: biz.id, party_id: b.id, tx_type: 'got', amount: 500 });

  const c = ledgerService.addParty({ name: 'Mahesh', opening_balance: 0 });
  ledgerService.addTransaction({ business_id: biz.id, party_id: c.id, tx_type: 'gave', amount: 100.1 });
  ledgerService.addTransaction({ business_id: biz.id, party_id: c.id, tx_type: 'gave', amount: 200.2 });
  ledgerService.addTransaction({ business_id: biz.id, party_id: c.id, tx_type: 'got', amount: 300.3 });

  let summary = ledgerService.getBusinessSummary(biz.id, null);
  // Give: 1000 + 200 + 300.3 = 1500.3 | Get: 400 + 500 + 300.3 = 1200.3
  // You Got = Give - Get = 300 | Received = 0 | Net Balance = 300
  assert.equal(summary.youWillGive, 1500.3);
  assert.equal(summary.youWillGet, 1200.3);
  assert.equal(summary.youGot, 300);
  assert.equal(summary.netBalance, 300);
  assert.equal(summary.parties.find((p) => p.id === a.id).balance, 600);
  assert.equal(summary.parties.find((p) => p.id === b.id).balance, -300);
  assert.equal(summary.parties.find((p) => p.id === c.id).balance, 0);

  // Edit Customer A & first transaction (1000 -> 1200)
  ledgerService.updateParty(a.id, { name: 'Ramesh Patel', phone: '9999999999' });
  ledgerService.updateTransaction(txA1.id, { amount: 1200, notes: 'corrected' });
  summary = ledgerService.getBusinessSummary(biz.id, null);
  assert.equal(summary.youWillGive, 1700.3);
  assert.equal(summary.youWillGet, 1200.3);
  assert.equal(summary.youGot, 500);
  assert.equal(summary.netBalance, 500);
  assert.equal(summary.parties.find((p) => p.id === a.id).name, 'Ramesh Patel');

  // Switch txA1 from 'gave' (1200) to 'got' (100)
  ledgerService.updateTransaction(txA1.id, { tx_type: 'got', amount: 100 });
  summary = ledgerService.getBusinessSummary(biz.id, null);
  assert.equal(summary.youWillGive, 500.3);
  assert.equal(summary.youWillGet, 1300.3);
  assert.equal(summary.youGot, -800);
  assert.equal(summary.netBalance, -800);
});

test('You Got = Give - Get, and Received reduces Net Balance (Akash + Rol)', () => {
  store.clear();
  const biz = ledgerService.getActiveBusiness();

  // Akash: Give 4000 - Get 3000 = You Got 1000, Net Balance 1000
  const akash = ledgerService.addParty({ name: 'Akash', opening_balance: 0 });
  ledgerService.addTransaction({ business_id: biz.id, party_id: akash.id, tx_type: 'gave', amount: 4000 });
  ledgerService.addTransaction({ business_id: biz.id, party_id: akash.id, tx_type: 'got', amount: 3000 });

  let summary = ledgerService.getBusinessSummary(biz.id, null);
  assert.equal(summary.youWillGive, 4000);
  assert.equal(summary.youWillGet, 3000);
  assert.equal(summary.youGot, 1000);
  assert.equal(summary.netBalance, 1000);

  // Rol: Give 12000 - Get 2000 = You Got 10000, then receives 6000 -> Net Balance 4000
  const rol = ledgerService.addParty({ name: 'Rol', opening_balance: 0 });
  ledgerService.addTransaction({ business_id: biz.id, party_id: rol.id, tx_type: 'gave', amount: 12000 });
  ledgerService.addTransaction({ business_id: biz.id, party_id: rol.id, tx_type: 'got', amount: 2000 });
  ledgerService.addTransaction({ business_id: biz.id, party_id: rol.id, tx_type: 'received', amount: 6000 });

  summary = ledgerService.getBusinessSummary(biz.id, null);
  assert.equal(summary.youWillGive, 16000);
  assert.equal(summary.youWillGet, 5000);
  assert.equal(summary.youGot, 11000);
  assert.equal(summary.totalReceived, 6000);
  assert.equal(summary.netBalance, 5000);

  const rolSummary = summary.parties.find((p) => p.id === rol.id);
  assert.equal(rolSummary.youGot, 10000);
  assert.equal(rolSummary.totalReceived, 6000);
  assert.equal(rolSummary.balance, 4000);
});

test('accounts A and B have completely isolated databases and backups', async () => {
  store.clear();
  const { ownerKeyForEmail } = await import('../src/services/authService.js');
  const { accountDbPath } = await import('../src/services/githubDbService.js');

  const keyA = ownerKeyForEmail('a@shop.com');
  const keyB = ownerKeyForEmail('b@shop.com');
  assert.notEqual(keyA, keyB);
  assert.notEqual(
    accountDbPath('data/hisab-kitab-db.json', keyA),
    accountDbPath('data/hisab-kitab-db.json', keyB)
  );
  assert.ok(accountDbPath('data/hisab-kitab-db.json', keyA).startsWith('data/accounts/'));

  // Account A creates a customer and entry
  ledgerService.setActiveOwner(keyA);
  const bizA = ledgerService.getActiveBusiness();
  const custA = ledgerService.addParty({ name: 'Secret Customer A', opening_balance: 0 });
  ledgerService.addTransaction({ business_id: bizA.id, party_id: custA.id, tx_type: 'gave', amount: 900 });
  const sumA = ledgerService.getBusinessSummary(bizA.id, null);
  assert.equal(sumA.parties.length, 1);
  assert.equal(sumA.netBalance, 900);

  // Account B logs in -> must see ZERO of Account A's data
  ledgerService.setActiveOwner(keyB);
  const bizB = ledgerService.getActiveBusiness();
  assert.notEqual(bizB.id, bizA.id);
  const sumB = ledgerService.getBusinessSummary(bizB.id, null);
  assert.equal(sumB.parties.length, 0);
  assert.equal(sumB.youWillGive, 0);
  assert.equal(sumB.youWillGet, 0);
  assert.equal(sumB.youGot, 0);
  assert.equal(sumB.netBalance, 0);

  // Account B adds its own customer
  const custB = ledgerService.addParty({ name: 'Customer B', opening_balance: 0 });
  ledgerService.addTransaction({ business_id: bizB.id, party_id: custB.id, tx_type: 'gave', amount: 250 });

  // Switching back to Account A shows only Account A's data intact
  ledgerService.setActiveOwner(keyA);
  const sumA2 = ledgerService.getBusinessSummary(ledgerService.getActiveBusiness().id, null);
  assert.equal(sumA2.parties.length, 1);
  assert.equal(sumA2.parties[0].name, 'Secret Customer A');
  assert.equal(sumA2.netBalance, 900);
  assert.equal(ledgerService.exportFullDatabase().parties.length, 1);
});

test('rename and delete Khata books safely with tombstone sync', () => {
  store.clear();
  ledgerService.setActiveOwner('khata-test-owner');
  const first = ledgerService.getActiveBusiness();
  const second = ledgerService.saveBusiness({ name: 'sharma general store' });

  assert.equal(ledgerService.getBusinesses().length, 2);
  assert.equal(ledgerService.getActiveBusinessId(), second.id);

  // Rename active khata
  ledgerService.saveBusiness({ id: second.id, name: 'Sharma Super Mart' });
  assert.equal(ledgerService.getActiveBusiness().name, 'Sharma Super Mart');

  // Add a customer in second khata, then delete the active khata
  ledgerService.addParty({ business_id: second.id, name: 'Temp Customer', opening_balance: 0 });
  const delRes = ledgerService.deleteBusiness(second.id);
  assert.equal(delRes.ok, true);
  assert.equal(ledgerService.getBusinesses().length, 1);
  assert.equal(ledgerService.getActiveBusinessId(), first.id);

  // Cannot delete the last remaining khata
  const blocked = ledgerService.deleteBusiness(first.id);
  assert.equal(blocked.ok, false);
  assert.equal(ledgerService.getBusinesses().length, 1);

  // Soft-deleted tombstone is retained in export so cloud sync propagates deletion
  const exported = ledgerService.exportFullDatabase();
  const deletedBiz = exported.businesses.find((b) => b.id === second.id);
  assert.equal(deletedBiz.is_deleted, true);
});

test('microBackup compresses small ledger to ~1 KB .json.gz and restores cleanly', async () => {
  const { compressToGzipBlob, decompressBackupFile, isValidBackup, formatBytes } = await import(
    '../src/utils/microBackup.js'
  );
  store.clear();
  ledgerService.setActiveOwner('micro-test-owner');
  const biz = ledgerService.getActiveBusiness();
  const akash = ledgerService.addParty({ name: 'Akash', opening_balance: 0 });
  ledgerService.addTransaction({ business_id: biz.id, party_id: akash.id, tx_type: 'gave', amount: 4000 });
  ledgerService.addTransaction({ business_id: biz.id, party_id: akash.id, tx_type: 'got', amount: 3000 });

  const exported = ledgerService.exportFullDatabase();
  const packed = await compressToGzipBlob(exported);
  assert.equal(packed.ext, 'json.gz');
  assert.equal(packed.compressed, true);
  assert.ok(packed.compressedBytes < packed.rawBytes, 'Gzip output must be smaller than raw JSON');
  assert.ok(packed.compressedBytes < 1024, `Expected < 1 KB for small ledger, got ${formatBytes(packed.compressedBytes)}`);

  const restored = await decompressBackupFile(
    new File([packed.blob], 'backup.json.gz', { type: 'application/gzip' })
  );
  assert.equal(isValidBackup(restored), true);
  assert.equal(restored.parties[0].name, 'Akash');
  assert.equal(restored.transactions.length, 2);
});
