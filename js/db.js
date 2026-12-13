import { names } from './stores.js';
import { validateRow } from './validation.js';
let opening;
function init() {
  return (opening ??= new Promise((resolve, reject) => {
    const request = indexedDB.open('MultiManagerDB', 3);
    request.onerror = () => reject(request.error);
    request.onblocked = () => window.dispatchEvent(new Event('databaseblocked'));
    request.onupgradeneeded = () => {
      const database = request.result;
      for (const name of names)
        if (!database.objectStoreNames.contains(name))
          database.createObjectStore(name, { keyPath: 'id', autoIncrement: true });
    };
    request.onsuccess = () => {
      const database = request.result;
      database.onversionchange = () => {
        database.close();
        opening = null;
      };
      resolve(database);
    };
  }).catch((error) => {
    opening = null;
    throw error;
  }));
}

// Queue the whole operation synchronously, including all clears and inserts.
// A successful request is not a successful commit.
async function run(scope, mode, queue) {
  const database = await init();
  return new Promise((resolve, reject) => {
    const tx = database.transaction(scope, mode);
    tx.onabort = () => reject(tx.error || new Error('Database operation aborted'));
    try {
      const result = queue((name) => tx.objectStore(name));
      tx.oncomplete = () => resolve(result?.());
    } catch (error) {
      tx.abort();
      reject(error);
    }
  });
}
function operation(name, method, ...args) {
  const read = ['get', 'getAll', 'count'].includes(method);
  return run([name], read ? 'readonly' : 'readwrite', (store) => {
    const request = store(name)[method](...args);
    return () => request.result;
  });
}
export const db = {
  init,
  get: (name, id) => operation(name, 'get', Number(id)),
  getAll: (name) => operation(name, 'getAll'),
  count: (name) => operation(name, 'count'),
  add(name, item) {
    validateRow(name, item);
    return operation(name, 'add', item);
  },
  update(name, item) {
    validateRow(name, item);
    return operation(name, 'put', item);
  },
  deleteCategory(id) {
    return run(['customCategories', 'customItems'], 'readwrite', (store) => {
      store('customCategories').delete(id);
      const request = store('customItems').openCursor();
      request.onsuccess = () => {
        const cursor = request.result;
        if (!cursor) return;
        if (cursor.value.categoryId === id) cursor.delete();
        cursor.continue();
      };
    });
  },
  delete: (name, id) => operation(name, 'delete', Number(id)),
  exportData(scope = names) {
    return run(scope, 'readonly', (store) => {
      const reads = scope.map((name) => [name, store(name).getAll()]);
      return () => Object.fromEntries(reads.map(([name, request]) => [name, request.result]));
    });
  },
  replace(data) {
    return run(Object.keys(data), 'readwrite', (store) => {
      for (const [name, records] of Object.entries(data)) {
        const target = store(name);
        target.clear();
        for (const record of records) target.add(record);
      }
    });
  },
  clearAll() {
    return this.replace(Object.fromEntries(names.map((name) => [name, []])));
  },
};
