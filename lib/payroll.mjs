export function validDate(value) {
  if (typeof value !== 'string' || !/^[1-9]\d{3}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(value);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

export function validId(value) {
  return typeof value === 'string' && /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(value);
}

export function decimal(value, limit, min = 0) {
  return ['string', 'number'].includes(typeof value) &&
    /^\d+(\.\d{1,2})?$/.test(String(value)) && Number(value) >= min && Number(value) <= limit;
}

export function payrollEntry(payload) {
  if (!payload || !validId(payload.id) || !validId(payload.employee_id) ||
      typeof payload.site_id !== 'string' || !/^[1-9]\d{0,18}$/.test(payload.site_id) ||
      !validDate(payload.work_date) || !['hourly', 'daily'].includes(payload.pay_type) ||
      !decimal(payload.quantity, payload.pay_type === 'hourly' ? 24 : 366, 0.01) ||
      !decimal(payload.rate, 100000) ||
      (payload.notes != null && (typeof payload.notes !== 'string' || payload.notes.length > 500))) {
    return null;
  }
  return {
    id: payload.id,
    employee_id: payload.employee_id,
    site_id: payload.site_id,
    work_date: payload.work_date,
    pay_type: payload.pay_type,
    quantity: Number(payload.quantity),
    rate: Number(payload.rate),
    notes: payload.notes?.trim() || '',
  };
}

export function amount(quantity, rate) {
  return Math.round(Math.round(Number(quantity) * 100) * Math.round(Number(rate) * 100) / 100) / 100;
}

export function summarize(entries) {
  return entries.reduce((totals, entry) => {
    totals.cents += Math.round(Number(entry.total) * 100);
    totals.hours += Number(entry.hours);
    totals.days += Number(entry.days);
    totals.daily += Number(entry.daily_entries);
    return totals;
  }, { cents: 0, hours: 0, days: 0, daily: 0 });
}

export function group(entries, key, label) {
  const groups = new Map();
  for (const entry of entries) {
    const id = key(entry);
    if (!groups.has(id)) groups.set(id, { id, name: label(entry), entries: [] });
    groups.get(id).entries.push(entry);
  }
  return Array.from(groups.values(), item => ({ ...item, ...summarize(item.entries) }));
}

export function periodStart(date, unit) {
  if (unit === 'monthly') return date.slice(0, 7) + '-01';
  const monday = new Date(date);
  monday.setUTCDate(monday.getUTCDate() - (monday.getUTCDay() + 6) % 7);
  return monday.toISOString().slice(0, 10);
}

export function datePreset(preset, now = new Date()) {
  const end = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Toronto', year: 'numeric', month: '2-digit', day: '2-digit',
  }).format(now);
  const days = { weekly: 7, biweekly: 14, monthly: 30, yearly: 365 }[preset];
  if (!days) return { start: '', end: '', preset: 'all' };
  const start = new Date(end);
  start.setUTCDate(start.getUTCDate() - days + 1);
  return { start: start.toISOString().slice(0, 10), end, preset };
}

export function payrollCsv(headers, rows) {
  const cell = value => {
    const text = String(value ?? '');
    const safe = typeof value === 'string' && /^[\s\uFEFF]*[=+\-@\t\r\n]/.test(text) ? "'" + text : text;
    return '"' + safe.replaceAll('"', '""') + '"';
  };
  return '\uFEFF' + [headers, ...rows].map(row => row.map(cell).join(',')).join('\r\n');
}
