import { useEffect, useMemo, useState } from 'react'
import { loadOpeningMap, openingAlong, openingKey, type OpeningInfo } from '../engine/openingTable'

export type { OpeningInfo }

/**
 * The opening table, once it has loaded, or null before that.
 *
 * Loaded on demand rather than imported: the table is the largest thing the
 * app ships after the engine, and nothing needs it until there is a position
 * to name.
 */
function useOpeningMap(enabled: boolean): Record<string, OpeningInfo> | null {
    const [map, setMap] = useState<Record<string, OpeningInfo> | null>(null)

    useEffect(() => {
        if (!enabled) return

        let cancelled = false
        void loadOpeningMap()
            .then(loadedMap => {
                if (!cancelled) setMap(loadedMap)
            })
            .catch(() => {
                if (!cancelled) setMap({})
            })
        return () => {
            cancelled = true
        }
    }, [enabled])

    return map
}

export function useOpening(fens: string[], enabled = true): OpeningInfo | undefined {
    const map = useOpeningMap(enabled)

    return useMemo(() => {
        if (!enabled || !map) return undefined
        // The deepest matching opening: search back from the latest position.
        return openingAlong(map, fens)
    }, [enabled, fens, map])
}

/**
 * Whether a position is in the opening table, for the review's Book label.
 *
 * Undefined until the table has loaded, so a caller can tell "not in the
 * book" from "the book is not here yet" and grade nothing as Book in the
 * meantime, rather than everything as not. The predicate keeps its identity
 * once the table is in, so a memo keyed on it settles.
 */
export function useOpeningBook(enabled = true): ((fen: string) => boolean) | undefined {
    const map = useOpeningMap(enabled)

    return useMemo(() => {
        if (!enabled || !map) return undefined
        return (fen: string) => Boolean(map[openingKey(fen)])
    }, [enabled, map])
}
