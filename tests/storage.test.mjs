import { test } from 'node:test'
import assert from 'node:assert/strict'
import { add, remove, library } from '../src/storage.ts'

test('deletion waits for insertion and database commit before changing the library', async t => {
  const descriptor = Object.getOwnPropertyDescriptor(globalThis, 'indexedDB')
  const item = {id:'pending',title:'Test',raw:'{}'}
  t.after(() => {
    library.delete(item.id)
    if (descriptor) Object.defineProperty(globalThis, 'indexedDB', descriptor)
    else delete globalThis.indexedDB
  })
  const transactions = []
  const store = {put: () => ({}), delete: () => ({})}
  const db = {
    close() {},
    transaction() {
      const tx = { objectStore: () => store }
      transactions.push(tx)
      return tx
    }
  }
  Object.defineProperty(globalThis, 'indexedDB', {configurable:true,value:{
    open() {
      const request = {result:db}
      queueMicrotask(() => request.onsuccess())
      return request
    }
  }})
  const insert = add(item)
  const deletion = remove(item.id)
  await new Promise(resolve => setImmediate(resolve))
  assert.equal(transactions.length,1)
  transactions[0].oncomplete()
  await insert
  await new Promise(resolve => setImmediate(resolve))
  assert.equal(transactions.length,2)
  assert.ok(library.has(item.id))
  transactions[1].oncomplete()
  await deletion
  assert.ok(!library.has(item.id))
})

test('an entry can be removed even when persistent storage is unavailable', async () => {
  const item = {id:'volatile',title:'Test',raw:'{}'}
  await assert.rejects(add(item))
  assert.ok(library.has(item.id))
  await remove(item.id)
  assert.ok(!library.has(item.id))
})
