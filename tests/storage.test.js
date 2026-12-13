import 'fake-indexeddb/auto';
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { db } from '../js/db.js';
import { names } from '../js/stores.js';
import { validateBackup } from '../js/validation.js';

const date = '2026-01-01';
const fixture = () => ({
  medicines: [{ id: 2, name: 'A', dosage: '1', frequency: 'Daily', startDate: date, active: false }],
  subscriptions: [
    {
      id: 1,
      name: 'Music',
      billingCycle: 'Monthly',
      currency: 'USD',
      cost: 9,
      nextBillingDate: date,
      active: true,
    },
  ],
  expenseGroups: [
    {
      id: 17,
      name: 'Trip',
      participants: ['A', 'B'],
      expenses: [{ id: 'abc', description: 'Lunch', date, paidBy: 'A', splitType: 'equal', amount: 10 }],
      currency: 'USD',
      startDate: date,
      endDate: date,
      settled: false,
    },
  ],
  travels: [
    { id: 4, destination: 'Pokhara', currency: 'NRs', budget: 200, startDate: date, endDate: date },
  ],
  insurances: [
    {
      id: 4,
      policyName: 'Policy',
      provider: 'Company',
      currency: 'NRs',
      type: 'Life',
      policyNumber: '9',
      premium: 10,
      coverage: 100,
      paymentFrequency: 'Monthly',
      renewalDate: date,
    },
  ],
  bills: [
    {
      id: 9,
      name: 'Electricity',
      currency: 'USD',
      frequency: 'Monthly',
      amount: 10,
      active: true,
      autoDebit: false,
      nextDueDate: date,
      paymentHistory: [{ date, amount: 10, status: 'paid' }],
    },
  ],
  vehicles: [
    {
      id: 5,
      make: 'A',
      model: 'B',
      type: 'Car',
      licensePlate: 'A1',
      currency: 'USD',
      year: 2020,
      currentOdometer: 90,
      fuelLogs: [{ date, amount: 5, cost: 10, odometer: 90 }],
      maintenanceHistory: [],
    },
  ],
  pets: [
    {
      id: 5,
      name: 'Max',
      species: 'Dog',
      vaccinations: [{ date, name: 'V' }],
      medicalHistory: [],
      appointments: [],
    },
  ],
  customCategories: [{ id: 11, name: 'Books', fields: [{ name: 'Title', type: 'text' }] }],
  customItems: [{ id: 13, categoryId: 11, title: 'Title', data: { Title: 'Hello' } }],
});
beforeEach(async () => {
  await db.clearAll();
  await db.replace(validateBackup(fixture()));
});
test('complete JSON round trip retains nested history and non-sequential keys', async () => {
  const before = await db.exportData();
  assert.equal(Object.keys(before).length, 10);
  await db.clearAll();
  await db.replace(validateBackup(JSON.parse(JSON.stringify(before))));
  assert.deepEqual(await db.exportData(), before);
  const item = await db.get('customItems', 13);
  assert.equal((await db.get('customCategories', item.categoryId)).name, 'Books');
  await db.deleteCategory(11);
  assert.equal(await db.count('customItems'), 0);
});
test('invalid or incomplete files never replace existing records', async () => {
  const before = await db.exportData();
  for (const change of [
    (d) => delete d.pets,
    (d) => (d.customItems[0].categoryId = 999),
    (d) => (d.medicines = [{}]),
    (d) => delete d.expenseGroups[0].expenses,
    (d) => (d.bills[0].paymentHistory = '[]'),
    (d) => (d.pets[0].vaccinations = [null]),
    (d) => d.customCategories.push(d.customCategories[0]),
  ]) {
    const data = fixture();
    change(data);
    assert.throws(() => validateBackup(data));
  }
  assert.throws(() => validateBackup(Object.fromEntries(names.map((n) => [n, []]))));
  assert.deepEqual(await db.exportData(), before);
});
test('late unique-key and synchronous clone failures roll back every store', async () => {
  const before = await db.exportData();
  await assert.rejects(db.replace({ medicines: [], pets: [{ id: 1 }, { id: 1 }] }));
  assert.deepEqual(await db.exportData(), before);
  await assert.rejects(db.replace({ medicines: [], pets: [{ fn: () => {} }] }));
  assert.deepEqual(await db.exportData(), before);
});
test('an abort after request success rejects rather than reporting a committed save', async () => {
  const original = IDBObjectStore.prototype.put;
  IDBObjectStore.prototype.put = function (...args) {
    const request = original.apply(this, args);
    request.addEventListener('success', () => this.transaction.abort());
    return request;
  };
  try {
    await assert.rejects(db.update('medicines', { ...fixture().medicines[0], name: 'Other' }));
  } finally {
    IDBObjectStore.prototype.put = original;
  }
  assert.equal((await db.get('medicines', 2)).name, 'A');
});
test('spreadsheet columns are retyped, never silently replaced with empty lists', () => {
  const bill = fixture().bills[0];
  const row = {
    ...bill,
    id: '9',
    active: 'false',
    amount: '10',
    paymentHistory: JSON.stringify(bill.paymentHistory),
  };
  validateBackup({ bills: [row] }, ['bills'], true);
  assert.deepEqual(row, { ...bill, active: false });
  const group = fixture().expenseGroups[0];
  delete group.expenses;
  assert.throws(() => validateBackup({ expenseGroups: [group] }, ['expenseGroups'], true));
});
