import { IDBFactory } from 'fake-indexeddb'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { planBulkQueue, withBulkItem } from './bulkReview'
import { loadBulkQueue, updateBulkQueue } from './bulkReviewStorage'

const GAME = '[White "Ann"]\n[Black "Bob"]\n\n1. e4 e5 2. Nf3 Nc6 *'
const queue = () => planBulkQueue({ pgns: [GAME], source: 'lichess', name: 'ann', depth: 12, now: 1, id: 'q1' }).queue

const original = globalThis.indexedDB
beforeEach(() => { globalThis.indexedDB = new IDBFactory() })
afterEach(() => { globalThis.indexedDB = original })

describe('the background review queue in IndexedDB', () => {
  it('starts with no queue', async () => {
    expect(await loadBulkQueue()).toBeNull()
  })

  it('keeps the queue between visits and hands back what it wrote', async () => {
    const written = await updateBulkQueue(() => queue())
    expect(written).toEqual(queue())
    expect(await loadBulkQueue()).toEqual(queue())
  })

  it('changes the stored queue in one step and clears it on null', async () => {
    await updateBulkQueue(() => queue())
    const id = queue().items[0]!.id
    const done = await updateBulkQueue(current => current && withBulkItem(current, id, { state: 'done', reviewId: 'r1' }))
    expect(done?.items[0]).toMatchObject({ state: 'done', reviewId: 'r1', pgn: '' })
    expect((await loadBulkQueue())?.items[0]?.state).toBe('done')
    expect(await updateBulkQueue(() => null)).toBeNull()
    expect(await loadBulkQueue()).toBeNull()
  })

  it('writes nothing when the change throws', async () => {
    await updateBulkQueue(() => queue())
    await expect(updateBulkQueue(() => { throw new Error('no') })).rejects.toThrow('no')
    expect(await loadBulkQueue()).toEqual(queue())
  })

  it('reads a record it did not write as no queue', async () => {
    const request = indexedDB.open('web-chess-bulk-review', 1)
    await new Promise<void>((resolve, reject) => {
      request.onupgradeneeded = () => { request.result.createObjectStore('queue') }
      request.onsuccess = () => {
        const tx = request.result.transaction('queue', 'readwrite')
        tx.objectStore('queue').put({ version: 9 }, 'current')
        tx.oncomplete = () => { request.result.close(); resolve() }
        tx.onerror = () => reject(tx.error)
      }
    })
    expect(await loadBulkQueue()).toBeNull()
  })
})
