// Store names and dashboard counters are shared by migrations, backup and UI.
export const stores = Object.freeze({
  medicines: 'medicine',
  subscriptions: 'subscription',
  expenseGroups: 'expense',
  travels: 'travel',
  insurances: 'insurance',
  bills: 'bill',
  vehicles: 'vehicle',
  pets: 'pet',
  customCategories: null,
  customItems: 'custom',
});
export const names = Object.keys(stores);
