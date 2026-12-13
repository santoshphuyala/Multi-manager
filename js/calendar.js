// Date inputs are calendar days, not instants. Use UTC only for arithmetic.
export function todayISO(now = new Date()) {
  return [
    now.getFullYear(),
    String(now.getMonth() + 1).padStart(2, '0'),
    String(now.getDate()).padStart(2, '0'),
  ].join('-');
}
export function validDate(value) {
  return (
    typeof value === 'string' &&
    /^\d{4}-\d{2}-\d{2}$/.test(value) &&
    Number.isFinite(Date.parse(value)) &&
    new Date(value).toISOString().slice(0, 10) === value
  );
}
export function daysTo(date, today = todayISO()) {
  return (Date.parse(date) - Date.parse(today)) / 86400000;
}
export const frequencies = ['Weekly', 'Monthly', 'Quarterly', 'Yearly', 'One-time'];
export function advance(date, frequency, anchor = Number(date.slice(-2))) {
  if (!validDate(date) || !frequencies.includes(frequency))
    throw new Error('Check the due date and frequency');
  if (frequency === 'One-time') return date;
  const next = new Date(date);
  if (frequency === 'Weekly') next.setUTCDate(next.getUTCDate() + 7);
  else {
    const months = { Monthly: 1, Quarterly: 3, Yearly: 12 }[frequency];
    next.setUTCMonth(next.getUTCMonth() + months + 1, 0);
    next.setUTCDate(Math.min(next.getUTCDate(), anchor));
  }
  return next.toISOString().slice(0, 10);
}
export function paid(bill) {
  return (bill.paymentHistory || []).some(
    (p) =>
      p.status === 'paid' &&
      (p.dueDate === bill.nextDueDate || (!p.dueDate && bill.frequency === 'One-time')),
  );
}
export function recordPayment(bill, date) {
  if (!validDate(date) || paid(bill)) throw new Error('Invalid date or already paid');
  const dueDate = bill.nextDueDate;
  bill.anchorDay ??= Number(dueDate.slice(-2));
  bill.nextDueDate = advance(dueDate, bill.frequency, bill.anchorDay);
  bill.paymentHistory ??= [];
  bill.paymentHistory.push({
    date,
    dueDate,
    amount: bill.amount,
    currency: bill.currency,
    status: 'paid',
    method: bill.paymentMethod,
  });
}
export function monthTotals(bills, today = todayISO()) {
  const due = new Map(),
    payments = new Map(),
    month = today.slice(0, 7);
  const add = (map, currency, amount) => map.set(currency, (map.get(currency) || 0) + amount);
  for (const bill of bills) {
    for (const p of bill.paymentHistory || []) {
      if (p.status !== 'paid' || !validDate(p.date)) continue;
      if (p.date.startsWith(month)) add(payments, p.currency || bill.currency, p.amount);
      if ((p.dueDate || p.date).startsWith(month)) add(due, p.currency || bill.currency, p.amount);
    }
    if (!bill.active || paid(bill) || !validDate(bill.nextDueDate)) continue;
    let date = bill.nextDueDate;
    // Fast-forward long overdue schedules while retaining the original day.
    const anchor = bill.anchorDay || Number(date.slice(-2));
    if (bill.frequency === 'Weekly' && date < month + '-01') {
      const weeks = Math.ceil(daysTo(month + '-01', date) / 7);
      date = new Date(Date.parse(date) + weeks * 7 * 86400000).toISOString().slice(0, 10);
    }
    while (date.slice(0, 7) <= month) {
      if (date.startsWith(month)) add(due, bill.currency, bill.amount);
      if (bill.frequency === 'One-time') break;
      date = advance(date, bill.frequency, anchor);
    }
  }
  return { due, payments };
}
