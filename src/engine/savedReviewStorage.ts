import { MAX_SAVED_REVIEWS, MAX_SAVED_REVIEW_BYTES, MAX_SAVED_REVIEW_TITLE_LENGTH, savedReviewSummary, readSavedReview, type SavedReview, type SavedReviewSummary } from './savedReviews'
import { planReviewImport, type ReviewImportResult } from './reviewBackup'
import { truncateUtf16 } from './textLength'

const DB_NAME = 'web-chess-reviews'
const STORE = 'runs'

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1)
    let blocked = false
    request.onupgradeneeded = () => request.result.createObjectStore(STORE, { keyPath: 'id' })
    request.onsuccess = () => {
      if (blocked) { request.result.close(); return }
      request.result.onversionchange = () => request.result.close()
      resolve(request.result)
    }
    request.onerror = () => reject(request.error)
    request.onblocked = () => {
      blocked = true
      reject(new Error('Saved reviews are busy in another tab. Close that tab and try again.'))
    }
  })
}

/** Resolve only after commit, including writes queued inside request callbacks. */
async function transaction<T>(mode: IDBTransactionMode, action: (store: IDBObjectStore, setResult: (value: T) => void, abort: (error: unknown) => void) => void): Promise<T> {
  const db = await openDb()
  try {
    return await new Promise<T>((resolve, reject) => {
      const tx = db.transaction(STORE, mode)
      let result: T
      let failure: unknown
      tx.oncomplete = () => resolve(result)
      tx.onabort = () => reject(failure ?? tx.error ?? new Error('The saved-review transaction was cancelled.'))
      tx.onerror = () => reject(tx.error ?? new Error('The browser could not store this review.'))
      const abort = (error: unknown) => { failure = error; tx.abort() }
      try { action(tx.objectStore(STORE), value => { result = value }, abort) }
      catch (error) { abort(error) }
    })
  } finally { db.close() }
}

export async function listSavedReviews(): Promise<SavedReviewSummary[]> {
  return transaction('readonly', (store, setResult) => {
    const summaries: SavedReviewSummary[] = []
    const request = store.openCursor()
    request.onsuccess = () => {
      const cursor = request.result
      if (!cursor) { setResult(summaries.sort((a, b) => b.finishedAt - a.finishedAt || a.id.localeCompare(b.id))); return }
      const summary = savedReviewSummary(cursor.value)
      if (summary) summaries.push(summary)
      cursor.continue()
    }
  })
}

/**
 * Every saved review in full, newest first, in one readonly transaction:
 * what Insights reads. A record that no longer reads as a review is counted,
 * not thrown, so one damaged run does not hide the rest.
 */
export async function loadEverySavedReview(): Promise<{ reviews: SavedReview[]; unreadable: number }> {
  return transaction('readonly', (store, setResult) => {
    const reviews: SavedReview[] = []
    let unreadable = 0
    const request = store.openCursor()
    request.onsuccess = () => {
      const cursor = request.result
      if (!cursor) {
        setResult({ reviews: reviews.sort((a, b) => b.finishedAt - a.finishedAt || a.id.localeCompare(b.id)), unreadable })
        return
      }
      const saved = readSavedReview(cursor.value)
      if (saved) reviews.push(saved)
      else unreadable += 1
      cursor.continue()
    }
  })
}

/** One readonly transaction takes a consistent snapshot for a portable backup. */
export async function snapshotSavedReviews(): Promise<unknown[]> {
  return transaction('readonly', (store, setResult) => {
    const request = store.getAll(undefined, MAX_SAVED_REVIEWS + 1)
    request.onsuccess = () => setResult(request.result)
  })
}

/** The worker validates incoming runs first; merge planning and inserts are atomic. */
export async function importSavedReviews(reviews: SavedReview[]): Promise<ReviewImportResult> {
  return transaction('readwrite', (store, setResult, abort) => {
    const request = store.getAll(undefined, MAX_SAVED_REVIEWS + 1)
    request.onsuccess = () => {
      try {
        const plan = planReviewImport(request.result, reviews)
        for (const saved of plan.added) store.add(saved)
        setResult({ imported: plan.added.length, skipped: plan.skipped, reassigned: plan.reassigned, firstId: plan.added[0]?.id })
      } catch (error) { abort(error) }
    }
  })
}

export async function loadSavedReview(id: string): Promise<SavedReview> {
  const raw = await transaction<unknown>('readonly', (store, setResult) => {
    const request = store.get(id)
    request.onsuccess = () => setResult(request.result)
  })
  const saved = readSavedReview(raw)
  if (!saved) throw new Error('This saved review is missing or unreadable. The current board has been kept.')
  return saved
}

export async function saveReview(saved: SavedReview): Promise<void> {
  // Count and add in one transaction: concurrent tabs cannot evict or overwrite runs.
  const added = await transaction<boolean>('readwrite', (store, setResult) => {
    const count = store.count()
    count.onsuccess = () => {
      if (count.result >= MAX_SAVED_REVIEWS) { setResult(false); return }
      store.add(saved)
      setResult(true)
    }
  })
  if (!added) throw new Error(`Saved reviews is full (${MAX_SAVED_REVIEWS}). Delete a saved review before saving another.`)
}

export async function deleteSavedReview(id: string): Promise<void> {
  await transaction<void>('readwrite', store => { store.delete(id) })
}

/** Read and change only the title in one transaction, retaining the latest run. */
export async function renameSavedReview(id: string, title: string): Promise<void> {
  const name = truncateUtf16(title.trim(), MAX_SAVED_REVIEW_TITLE_LENGTH)
  if (!name) throw new Error('Enter a name for the saved review.')
  await transaction<void>('readwrite', (store, _setResult, abort) => {
    const request = store.get(id)
    request.onsuccess = () => {
      try {
        const saved = request.result as SavedReview | undefined
        if (!saved || !savedReviewSummary(saved)) {
          abort(new Error('This saved review is missing or unreadable. Reopen Saved reviews to refresh the list.'))
          return
        }
        const renamed = { ...saved, title: name }
        if (new TextEncoder().encode(JSON.stringify(renamed)).length > MAX_SAVED_REVIEW_BYTES) {
          abort(new Error('That name makes this saved review too large. Choose a shorter name.'))
          return
        }
        store.put(renamed)
      } catch (error) { abort(error) }
    }
  })
}
