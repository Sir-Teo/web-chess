import { readBulkQueue, type BulkQueue } from './bulkReview'

/**
 * The background review's queue in IndexedDB: one record, rewritten after
 * every game, so a tab that closes picks up at the game it had not finished.
 *
 * Its own database rather than a store in the deck's or the saved reviews':
 * adding a store means a version change, and a version change waits for
 * every other open tab to let go of the old one.
 */

const DB_NAME = 'web-chess-bulk-review'
const STORE = 'queue'
const KEY = 'current'

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('This browser is not keeping data for the site, so the list of games cannot be stored.'))
      return
    }
    const request = indexedDB.open(DB_NAME, 1)
    let blocked = false
    request.onupgradeneeded = () => { request.result.createObjectStore(STORE) }
    request.onsuccess = () => {
      if (blocked) { request.result.close(); return }
      request.result.onversionchange = () => request.result.close()
      resolve(request.result)
    }
    request.onerror = () => reject(request.error ?? new Error('The list of games could not be opened.'))
    request.onblocked = () => {
      blocked = true
      reject(new Error('The list of games is busy in another tab. Close that tab and try again.'))
    }
  })
}

/**
 * Read the queue and, in the same transaction, write what `change` makes of
 * it: a queue to store, null to clear it, or undefined to leave it be.
 * Resolves with the queue as stored, after the transaction commits.
 */
export async function updateBulkQueue(change: (queue: BulkQueue | null) => BulkQueue | null | undefined): Promise<BulkQueue | null> {
  const db = await openDb()
  try {
    return await new Promise<BulkQueue | null>((resolve, reject) => {
      const tx = db.transaction(STORE, 'readwrite')
      const store = tx.objectStore(STORE)
      let result: BulkQueue | null = null
      let failure: unknown
      tx.oncomplete = () => resolve(result)
      tx.onabort = () => reject(failure ?? tx.error ?? new Error('The list of games could not be saved.'))
      tx.onerror = () => reject(tx.error ?? new Error('The list of games could not be saved.'))
      const request = store.get(KEY)
      request.onsuccess = () => {
        try {
          const current = readBulkQueue(request.result)
          const next = change(current)
          if (next === undefined) { result = current; return }
          if (next === null) store.delete(KEY)
          else store.put(next, KEY)
          result = next
        } catch (error) {
          failure = error
          tx.abort()
        }
      }
    })
  } finally { db.close() }
}

export function loadBulkQueue(): Promise<BulkQueue | null> {
  return updateBulkQueue(() => undefined)
}
