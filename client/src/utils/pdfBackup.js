import { dateSortValue, formatDateTime, formatINR, roundMoney } from './format';

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function buildPdfReportHtml({ user, business, summary, ledgerService }) {
  const generatedAt = formatDateTime(new Date().toISOString());
  const parties = summary?.parties || [];
  const giveTotal = formatINR(summary?.youWillGive || 0);
  const getTotal = formatINR(summary?.youWillGet || 0);
  const youGotVal = roundMoney(summary?.youGot || 0);
  const youGotStr = `${youGotVal < 0 ? '-' : ''}${formatINR(youGotVal)}`;
  const netVal = roundMoney(summary?.netBalance || 0);
  const netStr = `${netVal < 0 ? '-' : ''}${formatINR(netVal)}`;

  const summaryRows = parties.length
    ? parties
        .map((p, idx) => {
          const bal = roundMoney(p.balance || 0);
          const gotVal = roundMoney(p.youGot ?? ((p.totalGave || 0) - (p.totalGot || 0)));
          return `
            <tr>
              <td>${idx + 1}</td>
              <td class="name">${escapeHtml(p.name)}</td>
              <td class="num give">${formatINR(p.totalGave || 0)}</td>
              <td class="num get">${formatINR(p.totalGot || 0)}</td>
              <td class="num ${gotVal < 0 ? 'give' : 'got'}">${gotVal < 0 ? '-' : ''}${formatINR(gotVal)}</td>
              <td class="num ${bal < 0 ? 'give' : 'get'}">${bal < 0 ? '-' : ''}${formatINR(bal)}</td>
            </tr>`;
        })
        .join('')
    : `<tr><td colspan="6" class="empty">No customers recorded yet.</td></tr>`;

  const ledgerSections = parties
    .map((p) => {
      const txs = ledgerService
        .getTransactions(business.id, p.id)
        .sort((a, b) => dateSortValue(a.tx_date) - dateSortValue(b.tx_date));

      let give = p.opening_balance > 0 && p.opening_type !== 'got' ? Number(p.opening_balance) : 0;
      let get = p.opening_balance > 0 && p.opening_type === 'got' ? Number(p.opening_balance) : 0;
      let received = 0;
      let running = roundMoney(give - get - received);

      const txRows = [];
      if (p.opening_balance > 0) {
        txRows.push(`
          <tr>
            <td>Opening</td>
            <td>${p.opening_type === 'got' ? 'You Will Get' : 'You Will Give'}</td>
            <td>Opening Balance</td>
            <td class="num ${p.opening_type === 'got' ? 'get' : 'give'}">${formatINR(p.opening_balance)}</td>
            <td class="num">${running < 0 ? '-' : ''}${formatINR(running)}</td>
          </tr>`);
      }

      txs.forEach((tx) => {
        const amt = Number(tx.amount) || 0;
        if (tx.tx_type === 'gave') give += amt;
        else if (tx.tx_type === 'received') received += amt;
        else get += amt;
        running = roundMoney(give - get - received);
        const typeLabel =
          tx.tx_type === 'gave'
            ? 'You Will Give'
            : tx.tx_type === 'received'
            ? 'You Got'
            : 'You Will Get';
        const typeClass =
          tx.tx_type === 'gave' ? 'give' : tx.tx_type === 'received' ? 'got' : 'get';
        txRows.push(`
          <tr>
            <td>${escapeHtml(formatDateTime(tx.tx_date))}</td>
            <td class="${typeClass}">${typeLabel}</td>
            <td>${escapeHtml(tx.notes || '—')}</td>
            <td class="num ${typeClass}">${formatINR(amt)}</td>
            <td class="num">${running < 0 ? '-' : ''}${formatINR(running)}</td>
          </tr>`);
      });

      const youGotVal = roundMoney(give - get);
      const youGotLabel = `${youGotVal < 0 ? '-' : ''}${formatINR(youGotVal)}`;
      return `
        <section class="party-block">
          <div class="party-header">
            <h3>${escapeHtml(p.name)}</h3>
            <span class="party-meta">
              Give: ${formatINR(give)} &nbsp;|&nbsp; Get: ${formatINR(get)} &nbsp;|&nbsp;
              You Got: ${youGotLabel}${received > 0 ? ` &nbsp;|&nbsp; Paid: ${formatINR(received)}` : ''} &nbsp;|&nbsp;
              <strong>Net: ${running < 0 ? '-' : ''}${formatINR(running)}</strong>
            </span>
          </div>
          <table>
            <thead>
              <tr>
                <th>Date</th>
                <th>Type</th>
                <th>Notes</th>
                <th class="num">Amount</th>
                <th class="num">Net Balance</th>
              </tr>
            </thead>
            <tbody>
              ${txRows.length ? txRows.join('') : '<tr><td colspan="5" class="empty">No entries yet.</td></tr>'}
            </tbody>
          </table>
        </section>`;
    })
    .join('');

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>Hisab Kitab Backup - ${escapeHtml(business?.name || 'Ledger')}</title>
  <style>
    @page { margin: 14mm; size: A4; }
    * { box-sizing: border-box; }
    body {
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Arial, sans-serif;
      color: #0f172a;
      margin: 0;
      padding: 0;
      font-size: 11px;
      line-height: 1.4;
    }
    .header {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      border-bottom: 2px solid #1447b8;
      padding-bottom: 10px;
      margin-bottom: 14px;
    }
    .brand { font-size: 18px; font-weight: 800; color: #0f3691; margin: 0; }
    .sub { color: #475569; margin: 2px 0 0; font-size: 11px; }
    .meta { text-align: right; color: #475569; font-size: 10px; }
    .cards {
      display: grid;
      grid-template-columns: repeat(4, 1fr);
      gap: 8px;
      margin-bottom: 16px;
    }
    .card {
      border: 1px solid #e2e8f0;
      border-radius: 8px;
      padding: 8px 10px;
      background: #f8fafc;
    }
    .card-label { font-size: 9px; text-transform: uppercase; letter-spacing: 0.04em; color: #64748b; font-weight: 700; }
    .card-val { font-size: 15px; font-weight: 800; margin-top: 2px; font-variant-numeric: tabular-nums; }
    h2 { font-size: 13px; margin: 16px 0 6px; color: #0f172a; border-bottom: 1px solid #e2e8f0; padding-bottom: 4px; }
    table { width: 100%; border-collapse: collapse; margin-bottom: 8px; }
    th, td { padding: 5px 6px; border-bottom: 1px solid #e2e8f0; text-align: left; vertical-align: top; }
    th { background: #f1f5f9; font-size: 9px; text-transform: uppercase; letter-spacing: 0.03em; color: #475569; }
    td.name { font-weight: 600; }
    .num { text-align: right; font-variant-numeric: tabular-nums; white-space: nowrap; }
    .give { color: #dc2626; font-weight: 600; }
    .get { color: #059669; font-weight: 600; }
    .got { color: #0284c7; font-weight: 700; }
    .empty { text-align: center; color: #94a3b8; padding: 10px; }
    .party-block { page-break-inside: avoid; margin-top: 12px; }
    .party-header { display: flex; justify-content: space-between; align-items: baseline; margin: 0 0 4px; gap: 10px; }
    .party-header h3 { font-size: 12px; margin: 0; color: #0f3691; }
    .party-meta { font-size: 10px; color: #475569; }
    .footer { margin-top: 18px; padding-top: 8px; border-top: 1px solid #e2e8f0; color: #94a3b8; font-size: 9px; text-align: center; }
  </style>
</head>
<body>
  <div class="header">
    <div>
      <p class="brand">Hisab Kitab</p>
      <p class="sub">${escapeHtml(business?.name || 'My Business Khata')}</p>
    </div>
    <div class="meta">
      <div><strong>Account:</strong> ${escapeHtml(user?.name || '')} (${escapeHtml(user?.email || '')})</div>
      <div><strong>Exported:</strong> ${escapeHtml(generatedAt)}</div>
      <div><strong>Customers:</strong> ${parties.length}</div>
    </div>
  </div>

  <div class="cards">
    <div class="card">
      <div class="card-label">You Will Give</div>
      <div class="card-val give">${giveTotal}</div>
    </div>
    <div class="card">
      <div class="card-label">You Will Get</div>
      <div class="card-val get">${getTotal}</div>
    </div>
    <div class="card">
      <div class="card-label">You Got</div>
      <div class="card-val ${youGotVal < 0 ? 'give' : 'got'}">${youGotStr}</div>
    </div>
    <div class="card">
      <div class="card-label">Net Balance</div>
      <div class="card-val ${netVal < 0 ? 'give' : 'get'}">${netStr}</div>
    </div>
  </div>

  <h2>Customer Summary</h2>
  <table>
    <thead>
      <tr>
        <th style="width:28px">#</th>
        <th>Customer</th>
        <th class="num">You Will Give</th>
        <th class="num">You Will Get</th>
        <th class="num">You Got</th>
        <th class="num">Net Balance</th>
      </tr>
    </thead>
    <tbody>${summaryRows}</tbody>
  </table>

  <h2>Detailed Ledger Entries</h2>
  ${ledgerSections || '<p class="empty">No ledger entries yet.</p>'}

  <div class="footer">
    Hisab Kitab — Private Account Backup (${escapeHtml(user?.email || '')})
  </div>
</body>
</html>`;
}

/**
 * Generates a print-ready PDF backup for the currently logged-in account only.
 * Opens the browser's Print / "Save as PDF" dialog via a hidden iframe so it
 * works on Windows, macOS, Android, and iOS without pop-up blockers or extra
 * library bloat, and renders ₹ (INR) symbols crisply.
 */
export function exportAccountPdfBackup({ user, business, summary, ledgerService }) {
  const html = buildPdfReportHtml({ user, business, summary, ledgerService });

  const iframe = document.createElement('iframe');
  iframe.setAttribute('aria-hidden', 'true');
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  document.body.appendChild(iframe);

  const cleanup = () => {
    window.setTimeout(() => {
      try {
        iframe.remove();
      } catch {
        // ignore
      }
    }, 1000);
  };

  iframe.onload = () => {
    try {
      iframe.contentWindow?.focus();
      iframe.contentWindow?.print();
    } catch {
      const win = window.open('', '_blank');
      if (win) {
        win.document.write(html);
        win.document.close();
        win.focus();
        win.print();
      }
    }
    cleanup();
  };

  iframe.srcdoc = html;
}

/**
 * Converts a standalone backup payload (from a `.json.gz` or `.json` file)
 * directly into a printable / saveable PDF without overwriting live data.
 */
export function exportPayloadPdfBackup({ user, payload }) {
  const businesses = Array.isArray(payload?.businesses)
    ? payload.businesses.filter((b) => b && !b.is_deleted)
    : [];
  const partiesAll = Array.isArray(payload?.parties)
    ? payload.parties.filter((p) => p && !p.is_archived)
    : [];
  const txsAll = Array.isArray(payload?.transactions)
    ? payload.transactions.filter((t) => t && !t.is_deleted)
    : [];

  const targetBusiness = businesses[0] || {
    id: partiesAll[0]?.business_id || 'backup',
    name: 'Backup Ledger',
  };
  const bizParties = businesses.length
    ? partiesAll.filter((p) => p.business_id === targetBusiness.id)
    : partiesAll;

  let youWillGive = 0;
  let youWillGet = 0;
  let totalReceived = 0;
  let netSum = 0;

  const enrichedParties = bizParties.map((p) => {
    const pTxs = txsAll.filter((t) => t.party_id === p.id);
    let give = p.opening_balance > 0 && p.opening_type !== 'got' ? Number(p.opening_balance) : 0;
    let get = p.opening_balance > 0 && p.opening_type === 'got' ? Number(p.opening_balance) : 0;
    let received = 0;
    pTxs.forEach((tx) => {
      const amt = Number(tx.amount) || 0;
      if (tx.tx_type === 'gave') give += amt;
      else if (tx.tx_type === 'received') received += amt;
      else get += amt;
    });
    const rGive = roundMoney(give);
    const rGet = roundMoney(get);
    const rRec = roundMoney(received);
    const youGot = roundMoney(rGive - rGet);
    const balance = roundMoney(youGot - rRec);
    youWillGive += rGive;
    youWillGet += rGet;
    totalReceived += rRec;
    netSum += balance;
    return {
      ...p,
      totalGave: rGive,
      totalGot: rGet,
      totalReceived: rRec,
      youGot,
      balance,
    };
  });

  const summary = {
    youWillGive: roundMoney(youWillGive),
    youWillGet: roundMoney(youWillGet),
    youGot: roundMoney(youWillGive - youWillGet),
    totalReceived: roundMoney(totalReceived),
    netBalance: roundMoney(netSum),
    parties: enrichedParties,
  };

  const mockLedger = {
    getTransactions: (bizId, partyId) =>
      txsAll.filter((t) => (!bizId || t.business_id === bizId) && (!partyId || t.party_id === partyId)),
  };

  exportAccountPdfBackup({
    user,
    business: targetBusiness,
    summary,
    ledgerService: mockLedger,
  });
}
