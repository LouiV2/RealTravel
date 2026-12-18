// Keep summaries separate so listing a trip never loads every map into memory.
const mapLibrary = (() => {
  let database;
  const idFor = area => area.airportCode || area.center.map(n => n.toFixed(5)).join(',');
  function connect() {
    return new Promise((resolve, reject) => {
      const request = indexedDB.open('realtravel.maps', 1);
      request.onupgradeneeded = () => {
        request.result.createObjectStore('areas');
        request.result.createObjectStore('summaries', { keyPath: 'id' });
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  }

  async function transaction(mode, operation) {
    database ??= connect();
    const db = await database;
    return new Promise((resolve, reject) => {
      const tx = db.transaction(['areas', 'summaries'], mode);
      tx.onabort = () => reject(tx.error);
      const request = operation(tx.objectStore('areas'), tx.objectStore('summaries'));
      tx.oncomplete = () => resolve(request?.result);
    });
  }

  function save(area) {
    const id = idFor(area);
    return transaction('readwrite', (areas, summaries) => {
      const { label, time, center } = area;
      areas.put(area, id);
      summaries.put({ id, label, time, center });
    });
  }
  async function migrate() {
    const previous = localStorage.getItem('realtravel.nearby');
    if (!previous) return;
    const area = JSON.parse(previous);
    await save(area);
    localStorage.setItem('realtravel.activeMap', idFor(area));
    localStorage.removeItem('realtravel.nearby');
  }
  return {
    idFor, save, migrate,
    list: () => transaction('readonly', (_, summaries) => summaries.getAll()),
    read: id => transaction('readonly', areas => areas.get(id)),
    remove: id => transaction('readwrite', (areas, summaries) => {
      areas.delete(id);
      summaries.delete(id);
    })
  };
})();
