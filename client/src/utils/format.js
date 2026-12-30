function pad2(value) {
  return String(value).padStart(2, '0');
}

export function roundMoney(value) {
  const num = Math.round((Number(value) || 0) * 100) / 100;
  return Object.is(num, -0) ? 0 : num;
}

export function formatINR(amount) {
  const num = Math.abs(roundMoney(amount));
  try {
    return new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: 'INR',
      maximumFractionDigits: num % 1 === 0 ? 0 : 2,
    }).format(num);
  } catch {
    return `₹${num.toFixed(num % 1 === 0 ? 0 : 2)}`;
  }
}

export function parseDateValue(value) {
  if (!value) return null;
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value;

  const str = String(value).trim();
  // Date-only values (YYYY-MM-DD) should not be parsed as UTC, otherwise
  // Safari / users in negative UTC offsets see the previous day.
  const dateOnly = /^(\d{4})-(\d{2})-(\d{2})$/.exec(str);
  if (dateOnly) {
    return new Date(Number(dateOnly[1]), Number(dateOnly[2]) - 1, Number(dateOnly[3]));
  }

  // "YYYY-MM-DD HH:mm:ss" (SQL / SQLite style) is not parsed by Safari.
  const spaceDateTime = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})(?::(\d{2}))?/.exec(str);
  if (spaceDateTime && !/[zZ]|[+-]\d{2}:?\d{2}$/.test(str)) {
    return new Date(
      Number(spaceDateTime[1]),
      Number(spaceDateTime[2]) - 1,
      Number(spaceDateTime[3]),
      Number(spaceDateTime[4]),
      Number(spaceDateTime[5]),
      Number(spaceDateTime[6] || 0)
    );
  }

  const d = new Date(str);
  return Number.isNaN(d.getTime()) ? null : d;
}

// Safe numeric timestamp for sorting; invalid dates sort to 0 instead of NaN.
export function dateSortValue(value) {
  const d = parseDateValue(value);
  return d ? d.getTime() : 0;
}

export function formatDate(iso) {
  if (!iso) return '';
  const d = parseDateValue(iso);
  if (!d) return String(iso);
  try {
    return d.toLocaleDateString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
  } catch {
    return `${pad2(d.getDate())}-${pad2(d.getMonth() + 1)}-${d.getFullYear()}`;
  }
}

export function formatDateTime(iso) {
  if (!iso) return '';
  const d = parseDateValue(iso);
  if (!d) return String(iso);
  try {
    return d.toLocaleString('en-IN', {
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return `${pad2(d.getDate())}-${pad2(d.getMonth() + 1)} ${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
  }
}

// Value for <input type="datetime-local"> in the user's local timezone.
export function toLocalDateTimeInput(date = new Date()) {
  const d = date instanceof Date ? date : new Date(date);
  if (Number.isNaN(d.getTime())) return '';
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}T${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
}

// Parse <input type="datetime-local"> safely in every browser (including iOS Safari).
export function parseLocalDateTime(value) {
  const match = /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})/.exec(String(value || '').trim());
  if (match) {
    const d = new Date(
      Number(match[1]),
      Number(match[2]) - 1,
      Number(match[3]),
      Number(match[4]),
      Number(match[5])
    );
    if (!Number.isNaN(d.getTime())) return d;
  }
  return new Date();
}

export function todayLocalISODate(date = new Date()) {
  const d = date instanceof Date ? date : new Date(date);
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

export function buildWhatsAppReminderUrl({ party, balance, business }) {
  const cleanPhone = String(party?.phone || '').replace(/[^0-9]/g, '');
  const phoneWithCode = cleanPhone.length === 10 ? `91${cleanPhone}` : cleanPhone;
  const rounded = roundMoney(balance);
  const amountStr = formatINR(rounded);
  const bizName = business?.name || 'Hisab Kitab';
  const name = party?.name || '';

  let text;
  if (rounded > 0) {
    const upiLine = business?.upi_id
      ? `\nPay via UPI: upi://pay?pa=${encodeURIComponent(business.upi_id)}&pn=${encodeURIComponent(bizName)}&am=${rounded.toFixed(2)}&cu=INR`
      : '';
    text = `Namaste ${name},\nYour pending balance with *${bizName}* is *${amountStr}* (to pay).\nPlease settle at your convenience.${upiLine}\n\n_Sent via Hisab Kitab_`;
  } else if (rounded < 0) {
    text = `Namaste ${name},\nYour account with *${bizName}* currently has a credit balance of *${amountStr}* (payable by us).\n\n_Sent via Hisab Kitab_`;
  } else {
    text = `Namaste ${name},\nYour account with *${bizName}* is completely settled (₹0 balance). Thank you!\n\n_Sent via Hisab Kitab_`;
  }

  const base = phoneWithCode ? `https://wa.me/${phoneWithCode}` : 'https://wa.me/';
  return `${base}?text=${encodeURIComponent(text)}`;
}

// Trigger a download in a way that works on Chrome, Firefox and iOS Safari.
export function downloadBlob(filename, blob) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.rel = 'noopener';
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  a.remove();
  // Safari can cancel downloads if the object URL is revoked synchronously.
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}

export function downloadJson(filename, data) {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json;charset=utf-8' });
  downloadBlob(filename, blob);
}

export function downloadCsv(filename, headers, rows) {
  const escape = (val) => {
    const s = String(val ?? '').replace(/"/g, '""');
    return `"${s}"`;
  };
  const csv = [headers.map(escape).join(','), ...rows.map((r) => r.map(escape).join(','))].join('\r\n');
  // BOM keeps Hindi / Gujarati text readable in Excel and Numbers.
  const blob = new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8;' });
  downloadBlob(filename, blob);
}
