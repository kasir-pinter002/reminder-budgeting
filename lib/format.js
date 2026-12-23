function formatRp(num) {
  const value = Math.round(Number(num) || 0);
  const formatted = Math.abs(value)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return value < 0 ? `-Rp ${formatted}` : `Rp ${formatted}`;
}

function isValidDate(dateStr) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(dateStr || ''))) return false;
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return (
    dt.getUTCFullYear() === y &&
    dt.getUTCMonth() === m - 1 &&
    dt.getUTCDate() === d
  );
}

function getTodayWIB() {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Jakarta',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date());
  const pick = (t) => parts.find((p) => p.type === t).value;
  return `${pick('year')}-${pick('month')}-${pick('day')}`;
}

function formatDateIndo(dateStr) {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return new Intl.DateTimeFormat('id-ID', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(dt);
}

function buildRundownSummary(dateStr, raw) {
  const notes = raw?.notes || '';
  const items = Array.isArray(raw?.items) ? raw.items : [];
  const totalIncome = items
    .filter((i) => i.type === 'income')
    .reduce((sum, i) => sum + (Number(i.amount) || 0), 0);
  const totalExpense = items
    .filter((i) => i.type === 'expense')
    .reduce((sum, i) => sum + (Number(i.amount) || 0), 0);

  return {
    date: dateStr,
    dateLabel: formatDateIndo(dateStr),
    notes,
    items,
    totalIncome,
    totalExpense,
    net: totalIncome - totalExpense,
  };
}

module.exports = {
  formatRp,
  isValidDate,
  getTodayWIB,
  formatDateIndo,
  buildRundownSummary,
};