import { engineBootFailureMessage } from './engineBootError'

/**
 * What to do when the engine's worker dies, and what to say about it.
 *
 * A worker reports every uncaught error the same way, at startup or in the
 * middle of a search, and both used to be read as a failure to start: a
 * WebAssembly trap twenty positions into a review said the engine "ran out of
 * memory while starting", and the review was put away with what it had.
 *
 * A crash after the engine was up is a different thing. It is usually one
 * position or one allocation, so the engine is restarted once and the search
 * it was running is asked again. A second crash before the restarted engine
 * has finished a search is a pattern, not an accident, and is reported as a
 * failure with what might help.
 */

/** Automatic restarts an engine gets before a crash counts as a failure. */
export const ENGINE_CRASH_RESTARTS = 1

const OUT_OF_MEMORY = /out of memory|memory access|rangeerror|allocation|oom/i

export type EngineFailureDecision = {
  /** Restart the same engine and ask its search again. */
  restart: boolean
  message: string
}

/**
 * @param booted Whether this worker had answered `readyok`: past that point a
 * failure is a crash while running, not a failure to start.
 * @param restartsUsed Automatic restarts since the engine last finished a search.
 */
export function engineFailureDecision(input: {
  profileName: string
  raw: string
  booted: boolean
  restartsUsed: number
}): EngineFailureDecision {
  const { profileName, booted, restartsUsed } = input
  const detail = String(input.raw ?? '').trim()
  if (!booted) return { restart: false, message: engineBootFailureMessage(profileName, detail) }

  const memory = OUT_OF_MEMORY.test(detail)
  if (restartsUsed < ENGINE_CRASH_RESTARTS) {
    return {
      restart: true,
      message: `${profileName} stopped while searching and was restarted.`
        + (memory ? ' It may have run out of memory; a smaller hash size would help.' : ''),
    }
  }
  return {
    restart: false,
    message: `${profileName} stopped again while searching. `
      + (memory
        ? 'It may be running out of memory: try a smaller hash size or a Lite profile, then retry the engine.'
        : 'Retry the engine, or choose another engine profile.'),
  }
}
