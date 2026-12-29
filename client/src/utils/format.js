export function formatINR(amount) {
  const num = Math.abs(Number(amount) || 0);
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: num % 1 === 0 ? 0 : 2,
  }).format(num);
}

export function formatDate(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return String(iso);
  return d.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function formatDateTime(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return String(iso);
  return d.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function buildWhatsAppReminderUrl({ party, balance, business }) {
  const cleanPhone = String(party?.phone || '').replace(/[^0-9]/g, '');
  const phoneWithCode = cleanPhone.length === 10 ? `91${cleanPhone}` : cleanPhone;
  const amountStr = formatINR(balance);
  const bizName = business?.name || 'Hisab Kitab';
  const upiLine = business?.upi_id
    ? `\nPay via UPI: upi://pay?pa=${encodeURIComponent(business.upi_id)}&pn=${encodeURIComponent(bizName)}&am=${Math.abs(balance).toFixed(2)}&cu=INR`
    : '';

  const text = `Namaste ${party?.name || ''},\nYour pending balance with *${bizName}* is *${amountStr}* (You Will Give).\nPlease settle at your convenience.${upiLine}\n\n_Sent via Hisab Kitab_`;
  const base = phoneWithCode ? `https://wa.me/${phoneWithCode}` : 'https://wa.me/';
  return `${base}?text=${encodeURIComponent(text)}`;
}

export function downloadCsv(filename, headers, rows) {
  const escape = (val) => {
    const s = String(val ?? '').replace(/"/g, '""');
    return `"${s}"`;
  };
  const csv = [headers.map(escape).join(','), ...rows.map((r) => r.map(escape).join(','))].join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}
