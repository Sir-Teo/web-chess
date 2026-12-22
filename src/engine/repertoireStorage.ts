import {
  readBookLine, readChoice, readRepertoireLine, type BookLine, type RepertoireChoice, type RepertoireData, type RepertoireLine,
} from './repertoire'

/**
 * The repertoire in IndexedDB: a store each for how your games began, the
 * lines you added and the moves you chose. As with the deck, each change
 * reads and writes in one transaction, so two tabs both keep theirs.
 */

const DB_NAME = 'web-chess-repertoire'
const LINES = 'lines'
const BOOK = 'book'
const CHOICES = 'choices'

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('This browser is not keeping data for the site, so the repertoire cannot be stored.'))
      return
    }
    const request = indexedDB.open(DB_NAME, 1)
    let blocked = false
    request.onupgradeneeded = () => {
      request.result.createObjectStore(LINES, { keyPath: 'key' })
      request.result.createObjectStore(BOOK, { keyPath: 'key' })
      request.result.createObjectStore(CHOICES, { keyPath: 'id' })
    }
    request.onsuccess = () => {
      if (blocked) { request.result.close(); return }
      request.result.onversionchange = () => request.result.close()
      resolve(request.result)
    }
    request.onerror = () => reject(request.error ?? new Error('The repertoire could not be opened.'))
    request.onblocked = () => {
      blocked = true
      reject(new Error('The repertoire is busy in another tab. Close that tab and try again.'))
    }
  })
}

/** Whole lists rather than edits: a change says what the repertoire becomes, and only the difference is written. */
export type RepertoireChange = Partial<RepertoireData>

function write<T>(store: IDBObjectStore, before: readonly T[], after: readonly T[], keyOf: (item: T) => string) {
  const known = new Map(before.map(item => [keyOf(item), item]))
  for (const item of after) {
    if (known.get(keyOf(item)) !== item) store.put(item)
    known.delete(keyOf(item))
  }
  for (const key of known.keys()) store.delete(key)
}

/**
 * Read the repertoire and, in the same transaction, write what `change`
 * makes of it. Resolves with it as written, after the transaction commits.
 */
export async function updateRepertoire(change: (data: RepertoireData) => RepertoireChange | null): Promise<RepertoireData> {
  const db = await openDb()
  try {
    return await new Promise<RepertoireData>((resolve, reject) => {
      const tx = db.transaction([LINES, BOOK, CHOICES], 'readwrite')
      const stores = [LINES, BOOK, CHOICES].map(name => tx.objectStore(name))
      const requests = stores.map(store => store.getAll())
      let result: RepertoireData = { lines: [], book: [], choices: [] }
      let failure: unknown
      tx.oncomplete = () => resolve(result)
      tx.onabort = () => reject(failure ?? tx.error ?? new Error('The repertoire could not be saved.'))
      tx.onerror = () => reject(tx.error ?? new Error('The repertoire could not be saved.'))
      let pending = requests.length
      const read = () => {
        pending -= 1
        if (pending > 0) return
        try {
          const [lines, book, choices] = requests.map(request => request.result as unknown[])
          const data: RepertoireData = {
            lines: lines!.map(readRepertoireLine).filter((line): line is RepertoireLine => line !== null),
            // The order they were added in: the first is the main line.
            book: book!.map(readBookLine).filter((line): line is BookLine => line !== null).sort((a, b) => a.addedAt - b.addedAt),
            choices: choices!.map(readChoice).filter((choice): choice is RepertoireChoice => choice !== null),
          }
          const next = change(data)
          result = { ...data, ...next }
          if (next?.lines) write(stores[0]!, data.lines, next.lines, line => line.key)
          if (next?.book) write(stores[1]!, data.book, next.book, line => line.key)
          if (next?.choices) write(stores[2]!, data.choices, next.choices, choice => choice.id)
        } catch (error) {
          failure = error
          tx.abort()
        }
      }
      for (const request of requests) request.onsuccess = read
    })
  } finally {
    db.close()
  }
}

export function loadRepertoire(): Promise<RepertoireData> {
  return updateRepertoire(() => null)
}
