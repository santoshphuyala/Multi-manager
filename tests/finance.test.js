import test from 'node:test';
import assert from 'node:assert/strict';
import {
  advance,
  daysTo,
  monthTotals,
  paid,
  recordPayment,
  todayISO,
  validDate,
} from '../js/calendar.js';
import { membersFor, prepareGroup, settlement, snapshot } from '../js/settlement.js';

const group = () =>
  prepareGroup({
    participants: ['Anu', 'Bina', 'C'],
    currency: 'NRs',
    expenses: [{ id: 'x', paidBy: 'Anu', amount: 100, splitType: 'equal' }],
  });
const makeBill = (frequency, nextDueDate = '2026-01-01') => ({
  frequency,
  nextDueDate,
  active: true,
  amount: 100,
  currency: 'NRs',
  paymentHistory: [],
});

test('an equal split allocates all minor units deterministically', () => {
  const g = group();
  assert.deepEqual(
    settlement(g).map((r) => r.owed),
    [3334, 3333, 3333],
  );
  assert.equal(
    settlement(g).reduce((sum, row) => sum + row.balance, 0),
    0,
  );
  const yen = snapshot({ ...g.expenses[0], amount: 1 }, g.members, 'JPY');
  assert.deepEqual(
    yen.shares.map((s) => s.amount),
    [1, 0, 0],
  );
});
test('legacy group edit snapshots the original members and refuses ambiguous changes', () => {
  const g = group(),
    before = settlement(g);
  assert.throws(() => membersFor(['Anu', 'anu'], g));
  assert.throws(() => membersFor(['Bina', 'C'], g));
  const names = [...g.participants, 'D'];
  g.members = membersFor(names, g);
  g.participants = names;
  prepareGroup(g);
  assert.deepEqual(settlement(g).slice(0, 3), before);
  assert.equal(settlement(g)[3].owed, 0);
  g.expenses[0].shares[0].amount++;
  assert.throws(() => prepareGroup(g));
});
test('custom amounts are exact and non-negative', () => {
  const { members } = group();
  const custom = {
    paidBy: 'C',
    splitType: 'custom',
    amount: 0.3,
    splits: { Anu: 0.1, Bina: 0.2, C: 0 },
  };
  assert.deepEqual(
    snapshot(custom, members, 'USD').shares.map((s) => s.amount),
    [10, 20, 0],
  );
  custom.splits.C = 0.01;
  assert.throws(() => snapshot(custom, members, 'USD'));
  custom.splits.C = -0.01;
  assert.throws(() => snapshot(custom, members, 'USD'));
});
test('local calendar works before sunrise in Kathmandu and across DST', () => {
  const tz = process.env.TZ;
  try {
    process.env.TZ = 'Asia/Kathmandu';
    assert.equal(todayISO(new Date('2026-02-28T19:00:00Z')), '2026-03-01');
    process.env.TZ = 'America/New_York';
    assert.equal(daysTo('2026-03-09', '2026-03-08'), 1);
    assert.equal(validDate('2026-02-29'), false);
  } finally {
    if (tz) process.env.TZ = tz;
    else delete process.env.TZ;
  }
});
test('monthly and annual recurrence retain original anchor after short months', () => {
  const b = makeBill('Monthly', '2024-01-31');
  recordPayment(b, '2024-01-30');
  assert.equal(b.nextDueDate, '2024-02-29');
  recordPayment(b, '2024-02-25');
  assert.equal(b.nextDueDate, '2024-03-31');
  assert.equal(advance('2024-02-29', 'Yearly'), '2025-02-28');
  assert.equal(advance('2025-11-30', 'Quarterly'), '2026-02-28');
});
test('weekly payments settle a single occurrence and totals use real schedules per currency', () => {
  const weekly = makeBill('Weekly');
  recordPayment(weekly, '2026-01-01');
  assert.equal(paid(weekly), false);
  assert.equal(weekly.nextDueDate, '2026-01-08');
  const annual = makeBill('Yearly', '2026-03-01');
  const other = { ...makeBill('Monthly'), currency: 'USD' };
  const { due, payments } = monthTotals([weekly, annual, other], '2026-01-04');
  assert.equal(due.get('NRs'), 500);
  assert.equal(due.get('USD'), 100);
  assert.equal(payments.get('NRs'), 100);
});
test('one-time payments stay paid, including legacy history', () => {
  const b = makeBill('One-time');
  assert.throws(() => recordPayment(b, '2026-02-30'));
  recordPayment(b, '2026-01-01');
  assert.equal(paid(b), true);
  assert.throws(() => recordPayment(b, '2026-02-02'));
  delete b.paymentHistory[0].dueDate;
  assert.equal(paid(b), true);
  assert.equal(monthTotals([b], '2026-02-01').due.size, 0);
});
