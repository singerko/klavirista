
type Entry = { id: string; title: string; raw: string }
export const library = new Map<string, Entry>()
export function findImport(raw: string) {
  for (const entry of library.values()) {
    if (entry.raw === raw) return entry
  }
}
async function store(mode: IDBTransactionMode, run: (s: IDBObjectStore) => IDBRequest) {
  return new Promise<any>((resolve, reject) => {
    const db = indexedDB.open('klavirista', 1)
    db.onupgradeneeded = () => db.result.createObjectStore('songs', { keyPath: 'id' })
    db.onerror = db.onblocked = reject
    db.onsuccess = () => {
      const tx = db.result.transaction('songs', mode)
      const req = run(tx.objectStore('songs'))
      tx.oncomplete = () => resolve(req.result)
      tx.onabort = reject
      db.result.close()
    }
  })
}
export async function restore() {
  try {
    for (const entry of await store('readonly', s => s.getAll())) library.set(entry.id, entry)
  } catch {}
}
const memoryOnly = new Set<string>()
const pending = new Map<string, Promise<void>>()

export function add(entry: Entry) {
  library.set(entry.id, entry)
  const write = store('readwrite', s => s.put(entry))
    .then(() => { memoryOnly.delete(entry.id) })
    .catch(error => {
      memoryOnly.add(entry.id)
      throw error
    })
    .finally(() => pending.delete(entry.id))
  pending.set(entry.id, write)
  return write
}

export async function remove(id: string) {
  // A reload after the UI confirms deletion must not revive the entry.
  await pending.get(id)?.catch(() => {})
  if (!memoryOnly.has(id)) await store('readwrite', s => s.delete(id))
  memoryOnly.delete(id)
  library.delete(id)
}
