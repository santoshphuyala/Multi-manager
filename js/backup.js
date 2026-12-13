import { db } from './db.js';
import { names } from './stores.js';
import { showToast, downloadFile, getTimestamp } from './utils.js';
import { validateBackup } from './validation.js';
import { prepareGroup, settlement, units } from './settlement.js';

const custom = ['customCategories', 'customItems'];
// Report sheets are projections. The module sheet is authoritative when reimporting.
const historySheets = {
  bills: ['paymentHistory'],
  vehicles: ['fuelLogs', 'maintenanceHistory'],
  pets: ['vaccinations', 'medicalHistory', 'appointments'],
  expenseGroups: ['Expenses', 'Balances'],
};
function exportJSON(data, title) {
  downloadFile(
    new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }),
    `${title}_${getTimestamp()}.json`,
  );
}
function sheetRows(rows) {
  return rows.map((row) =>
    Object.fromEntries(
      Object.entries(row).map(([key, value]) => [
        key,
        value != null && typeof value === 'object' ? JSON.stringify(value) : value,
      ]),
    ),
  );
}
function report(data, title, format) {
  const sheets = Object.entries(data).filter(([, rows]) => rows.length);
  if (!sheets.length) return showToast('No records to export');
  const filename = `${title}_${getTimestamp()}`;
  if (format === 'csv') {
    for (const [name, rows] of sheets) {
      const columns = [...new Set(rows.flatMap((row) => Object.keys(row)))];
      const text = Papa.unparse(sheetRows(rows), { columns, escapeFormulae: true });
      downloadFile(new Blob([text], { type: 'text/csv;charset=utf-8' }), `${filename}-${name}.csv`);
    }
    return;
  }
  const book = XLSX.utils.book_new();
  const add = (name, rows) => XLSX.utils.book_append_sheet(book, XLSX.utils.json_to_sheet(rows), name);
  for (const [name, rows] of sheets) {
    add(name, sheetRows(rows));
    if (name === 'expenseGroups') continue;
    for (const field of historySheets[name] || []) {
      const history = rows.flatMap((row) =>
        (row[field] || []).map((entry) => ({ ...entry, parentId: row.id })),
      );
      if (history.length) add(field, sheetRows(history));
    }
  }
  if (data.expenseGroups?.length) {
    const details = [],
      balances = [];
    for (const group of data.expenseGroups) {
      prepareGroup(group);
      details.push(...sheetRows(group.expenses.map((e) => ({ groupId: group.id, ...e }))));
      const scale = units(group.currency);
      for (const row of settlement(group))
        balances.push({
          groupId: group.id,
          currency: group.currency,
          name: row.name,
          paid: row.paid / scale,
          owed: row.owed / scale,
          balance: row.balance / scale,
        });
    }
    if (details.length) add('Expenses', details);
    add('Balances', balances);
  }
  XLSX.writeFile(book, `${filename}.xlsx`);
}
export async function exportAllDataFormat(format) {
  const data = await db.exportData();
  if (format === 'json') exportJSON(data, 'MultiManager-Backup');
  else report(data, 'MultiManager-Report', format);
}
export async function exportModuleData(store, title, format) {
  const rows = await db.getAll(store);
  if (format === 'json') exportJSON(rows, title);
  else report({ [store]: rows }, title, format);
}
export async function exportExpenseGroup(id, format) {
  const group = await db.get('expenseGroups', id);
  const title = group.name.replace(/[^a-z0-9]/gi, '_');
  if (format === 'json') exportJSON([group], title);
  else report({ expenseGroups: [group] }, title, format);
}
export async function exportCustomData() {
  const { customCategories: categories, customItems: items } = await db.exportData(custom);
  exportJSON({ categories, items }, 'CustomData');
}
async function read(file, format, scope) {
  if (format === 'json') {
    const data = JSON.parse(await file.text());
    if (scope === custom) return { customCategories: data.categories, customItems: data.items };
    return scope.length === 1 ? { [scope[0]]: data } : data;
  }
  const [name] = scope;
  if (format === 'csv') {
    const parsed = Papa.parse(await file.text(), {
      header: true,
      skipEmptyLines: 'greedy',
      delimiter: ',',
    });
    if (parsed.errors.length || parsed.meta.renamedHeaders)
      throw new Error('Invalid CSV rows or duplicate headers');
    return { [name]: parsed.data };
  }
  const book = XLSX.read(await file.arrayBuffer(), { type: 'array' });
  const extras = historySheets[name] || [];
  if (book.SheetNames.slice(1).some((n) => !extras.includes(n)))
    throw new Error('Use a single module workbook');
  const first = book.SheetNames[0];
  if (first !== name && first !== 'Data') throw new Error('Wrong module worksheet');
  return { [name]: XLSX.utils.sheet_to_json(book.Sheets[first]) };
}
function choose(scope, format) {
  const input = document.createElement('input');
  input.type = 'file';
  input.accept = '.' + format;
  input.onchange = async () => {
    if (!input.files.length) return;
    try {
      const data = validateBackup(await read(input.files[0], format, scope), scope, format !== 'json');
      const summary = scope.map((name) => `${name}: ${data[name].length}`).join('\n');
      const notice =
        format === 'xlsx' ? 'Only the first worksheet is imported. Detail tabs are reports.\n' : '';
      if (!confirm(`${notice}Replace these records, including modules with zero entries?\n${summary}`))
        return;
      if (confirm('Download a full JSON safety copy before replacing?'))
        await exportAllDataFormat('json');
      await db.replace(data);
      location.reload();
    } catch (error) {
      alert('Restore cancelled. No records changed. ' + error.message);
    }
  };
  input.click();
}
export function importAllDataFormat() {
  choose(names, 'json');
}
export function importCustomData() {
  choose(custom, 'json');
}
export function importModuleData(name, format) {
  choose([name], format);
}
export async function clearAllData() {
  if (confirm('Delete all records?') && confirm('This cannot be undone. Delete permanently?')) {
    await db.clearAll();
    location.reload();
  }
}
