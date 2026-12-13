import { names } from './stores.js';
import { validDate, frequencies } from './calendar.js';
import { prepareGroup } from './settlement.js';

// Schema for the current stores and the original unversioned JSON backups.
// Only spreadsheet input may coerce text into numbers, arrays or booleans.
const schema = {
  medicines: { text: 'name dosage frequency', dates: 'startDate', flags: 'active' },
  subscriptions: {
    text: 'name currency billingCycle',
    dates: 'nextBillingDate',
    numbers: 'cost',
    flags: 'active',
  },
  expenseGroups: {
    text: 'name currency',
    dates: 'startDate endDate',
    flags: 'settled',
    arrays: 'participants expenses',
    optionalArrays: 'members',
  },
  travels: { text: 'destination currency', dates: 'startDate endDate', numbers: 'budget' },
  insurances: {
    text: 'policyName provider type policyNumber paymentFrequency currency',
    dates: 'renewalDate',
    numbers: 'premium coverage',
  },
  bills: {
    text: 'name currency frequency',
    dates: 'nextDueDate',
    numbers: 'amount',
    flags: 'active autoDebit',
    arrays: 'paymentHistory',
  },
  vehicles: {
    text: 'make model type currency licensePlate',
    numbers: 'year currentOdometer',
    arrays: 'fuelLogs maintenanceHistory',
  },
  pets: { text: 'name species', arrays: 'vaccinations medicalHistory appointments' },
  customCategories: { text: 'name', arrays: 'fields' },
  customItems: { text: 'title', numbers: 'categoryId' },
  expenses: { text: 'description paidBy splitType', numbers: 'amount', dates: 'date' },
  paymentHistory: { text: 'status', dates: 'date', numbers: 'amount' },
  fuelLogs: { dates: 'date', numbers: 'cost amount odometer' },
  maintenanceHistory: { dates: 'date', numbers: 'cost odometer', text: 'type' },
  vaccinations: { dates: 'date', text: 'name' },
  medicalHistory: { dates: 'date', text: 'condition' },
  appointments: { dates: 'date', text: 'type' },
  fields: { text: 'name type' },
};
const record = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
function check(condition, message) {
  if (!condition) throw new Error(message);
}
export function validateRow(kind, row, sheet = false) {
  check(record(row), 'Expected an object');
  for (const [type, list] of Object.entries(schema[kind]))
    for (const key of list.split(' ')) {
      let v = row[key];
      if (type === 'optionalArrays' && (v === undefined || (sheet && v === ''))) {
        delete row[key];
        continue;
      }
      if (sheet && typeof v === 'string' && v.trim()) {
        if (type === 'numbers') v = Number(v);
        if (type === 'flags' && /^(true|false)$/i.test(v)) v = v.toLowerCase() === 'true';
        if (type === 'arrays' || type === 'optionalArrays') v = JSON.parse(v);
        row[key] = v;
      }
      if (type === 'text') check(typeof v === 'string' && v.trim(), key);
      if (type === 'numbers') check(Number.isFinite(v) && v >= 0, key);
      if (type === 'dates') check(validDate(v), key);
      if (type === 'flags') check(typeof v === 'boolean', key);
      if (type === 'arrays' || type === 'optionalArrays') {
        check(Array.isArray(v), key);
        if (Object.hasOwn(schema, key)) for (const child of v) validateRow(key, child, false);
      }
    }
  for (const key of [
    'endDate',
    'birthDate',
    'adoptionDate',
    'insuranceExpiry',
    'registrationExpiry',
    'nextDue',
    'dueDate',
  ])
    if (row[key] != null && row[key] !== '') check(validDate(row[key]), key);
  if (row.endDate && row.startDate) check(row.endDate >= row.startDate, 'Date range');
  if (kind === 'expenseGroups') prepareGroup(row);
  if (kind === 'expenses' && row.splits !== undefined)
    check(record(row.splits), 'Invalid custom shares');
  if (kind === 'vehicles') check(Number.isInteger(row.year) && row.year >= 1900, 'year');
  if (kind === 'bills') {
    check(frequencies.includes(row.frequency), 'frequency');
    if (sheet && row.anchorDay === '') delete row.anchorDay;
    if (row.anchorDay !== undefined) {
      if (sheet) row.anchorDay = Number(row.anchorDay);
      check(Number.isInteger(row.anchorDay) && row.anchorDay >= 1 && row.anchorDay <= 31, 'anchorDay');
    }
  }
  if (kind === 'pets' && sheet)
    row.weight = row.weight === '' || row.weight == null ? null : Number(row.weight);
  if (kind === 'pets' && row.weight != null) check(Number.isFinite(row.weight), 'weight');
  if (kind === 'fields')
    check(['text', 'number', 'textarea', 'date', 'checkbox'].includes(row.type), 'field type');
  if (kind === 'customCategories')
    check(
      row.fields.length > 0 && new Set(row.fields.map((f) => f.name)).size === row.fields.length,
      'Duplicate or empty fields',
    );
  if (kind === 'customItems')
    check(
      record(row.data) &&
        Object.values(row.data).every(
          (v) => v == null || ['string', 'boolean', 'number'].includes(typeof v),
        ),
      'Custom values',
    );
  for (const [key, v] of Object.entries(row)) {
    if (v != null && typeof v === 'object')
      check(
        [
          'participants',
          'expenses',
          'members',
          'shares',
          'splits',
          'vaccinations',
          'appointments',
          'medicalHistory',
          'fuelLogs',
          'maintenanceHistory',
          'paymentHistory',
          'data',
          'fields',
        ].includes(key),
        'Unexpected object',
      );
  }
}
export function validateBackup(data, scope = names, sheet = false) {
  check(
    record(data) && Object.keys(data).length === scope.length,
    'Expected a complete backup for the selected modules',
  );
  for (const name of scope) {
    check(names.includes(name) && Array.isArray(data[name]), `Missing ${name}`);
    const ids = new Set();
    for (const [index, row] of data[name].entries()) {
      try {
        validateRow(name, row, sheet);
        if (sheet && row.id != null) row.id = Number(row.id);
        if (row.id === undefined && scope.length === 1) continue;
        check(Number.isSafeInteger(row.id) && row.id > 0 && !ids.has(row.id), 'Invalid or duplicate ID');
        ids.add(row.id);
      } catch (error) {
        throw new Error(`${name}, row ${index + 1}: ${error.message}`, { cause: error });
      }
    }
  }
  if (scope.includes('customItems')) {
    const categories = new Set(data.customCategories.map((c) => c.id));
    check(
      data.customItems.every((item) => categories.has(item.categoryId)),
      'Custom item references a missing category',
    );
  }
  check(
    scope.some((name) => data[name].length),
    'Empty backup; use Clear All to remove records',
  );
  return data;
}
