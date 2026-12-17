import { useCallback, useMemo, useRef, useState } from 'react'
import { Chess, type Move } from 'chess.js'
import type { ReviewLabel } from '../engine/analysis'
import {
    nodeAtGameTreeCursor,
    promoteToMainLine as promoteNodesToMainLine,
    removeSubtree,
    variationRootId,
} from '../engine/moveTree'
import { annotateMove, type MoveGlyph } from '../engine/nags'

// ── Types ────────────────────────────────────────────────────────────────────

export type GameNode = {
    id: string
    fen: string          // FEN after this move
    move: Move | null    // null only for root
    san: string          // '' for root
    uci: string          // '' for root
    parent: string | null
    children: string[]
    comment?: string
    /** Imported PGN directives not interpreted by the engine (arrows, squares, extensions). */
    pgnCommands?: string[]
    suffix?: string
    nags?: string[]
    quality?: ReviewLabel
    /**
     * What the mover's clock read after this move, in milliseconds.
     *
     * Read from a PGN's `[%clk]` on import and recorded from the running clock
     * on a timed game. Present only where a clock existed; an untimed game and
     * an unannotated PGN both leave it undefined.
     */
    clockMs?: number
}

export type GameTreeImportEntry = {
    move: Move
    fen: string
    comment?: string
    /** Imported PGN directives not interpreted by the engine (arrows, squares, extensions). */
    pgnCommands?: string[]
    suffix?: string
    nags?: string[]
    clockMs?: number
    children?: GameTreeImportEntry[]
}

type GameTree = {
    nodes: Map<string, GameNode>
    rootId: string
    currentId: string
}

// ── ID generator ──────────────────────────────────────────────────────────────

let _counter = 0
function nextId(): string {
    _counter += 1
    return `n${_counter}`
}

// ── Root factory ──────────────────────────────────────────────────────────────

const INITIAL_FEN = new Chess().fen()

function makeRoot(fen = INITIAL_FEN): GameNode {
    return {
        id: nextId(),
        fen,
        move: null,
        san: '',
        uci: '',
        parent: null,
        children: [],
    }
}

function makeTree(fen?: string): GameTree {
    const root = makeRoot(fen)
    return {
        nodes: new Map([[root.id, root]]),
        rootId: root.id,
        currentId: root.id,
    }
}

// ── Hook ─────────────────────────────────────────────────────────────────────

/**
 * Whether two derived lines hold the same nodes.
 *
 * By object identity, deliberately, and **not** by id. Navigating republishes
 * the tree as `{ ...tree, currentId }` -- the same `nodes` Map, so every node
 * object survives and a line rebuilt from it is equal and new. Anything that
 * actually changes a move replaces its node in a fresh Map (see
 * `setNodeQuality`), so the object differs and the line is new, which is what a
 * review labelling a move depends on. Comparing ids would report those two
 * cases as the same and hold a line that has changed under it.
 */
export function sameNodeList(a: readonly GameNode[], b: readonly GameNode[]): boolean {
  if (a === b) return true
  if (a.length !== b.length) return false
  for (let i = 0; i < a.length; i += 1) if (a[i] !== b[i]) return false
  return true
}

export function useGameTree(startFen?: string) {
    const [treeState, setTreeState] = useState<GameTree>(() => makeTree(startFen))
    const treeRef = useRef<GameTree>(treeState)

    const publishTree = useCallback((nextTree: GameTree) => {
        treeRef.current = nextTree
        setTreeState(nextTree)
    }, [])

    // ── Selectors ─────────────────────────────────────────────────────────────

    const getNode = useCallback((id: string): GameNode | undefined => {
        return treeRef.current.nodes.get(id)
    }, [])

    const root = treeState.nodes.get(treeState.rootId)!
    const current = treeState.nodes.get(treeState.currentId) ?? root

    /**
     * Walk parent pointers from a node back to root, return ordered path root→node.
     */
    const pathToNode = useCallback((id: string): GameNode[] => {
        const tree = treeRef.current
        const path: GameNode[] = []
        let cur: GameNode | undefined = tree.nodes.get(id)
        while (cur) {
            path.unshift(cur)
            cur = cur.parent ? tree.nodes.get(cur.parent) : undefined
        }
        return path
    }, [])

    /**
     * The ordered main-line nodes (root → deepest first-child chain).
     */
    const mainLine = useCallback((): GameNode[] => {
        const tree = treeRef.current
        const line: GameNode[] = []
        let cur: GameNode | undefined = tree.nodes.get(tree.rootId)
        while (cur) {
            line.push(cur)
            const firstChildId = cur.children[0]
            cur = firstChildId ? tree.nodes.get(firstChildId) : undefined
        }
        return line
    }, [])

    /**
     * Ordered nodes from root to current (the "active path").
     */
    const currentPath = useCallback((): GameNode[] => {
        return pathToNode(treeRef.current.currentId)
    }, [pathToNode])

    // ── Mutations ─────────────────────────────────────────────────────────────

    /**
     * Add a move as a child of the current node.
     * If the exact same move already exists as a child, just navigate to it.
     * Returns the new (or existing) node id.
     *
     * `mainLine` decides what the move *is*. A new child is appended last, so
     * by default a move played from a position that already has a continuation
     * becomes a variation -- which is right in analysis and wrong in a game.
     * Take a move back while playing and play a different one, and without this
     * the move you abandoned is still the main line: the PGN exports it, the
     * auto-save stores it, and Review Game reviews it, while the game you are
     * actually playing sits in brackets.
     */
    const addMove = useCallback((move: Move, fen: string, options?: { mainLine?: boolean; clockMs?: number }): string => {
        const tree = treeRef.current
        const parent = tree.nodes.get(tree.currentId)
        if (!parent) return tree.currentId

        const uci = `${move.from}${move.to}${move.promotion ?? ''}`

        const publishPromoted = (nextTree: GameTree, id: string) => {
            const promoted = options?.mainLine ? promoteNodesToMainLine(nextTree.nodes, id) : null
            publishTree(promoted ? { ...nextTree, nodes: promoted, currentId: id } : { ...nextTree, currentId: id })
        }

        // De-dupe: check if an identical child already exists
        for (const childId of parent.children) {
            const child = tree.nodes.get(childId)
            if (child && child.uci === uci) {
                // Replaying a move that is already a variation still makes it
                // the game, or taking back and playing the same move again
                // would leave the line in brackets.
                //
                // With the clock the move was actually played on. `[%clk]` is
                // the reading after the move, and a takeback refunds nothing,
                // so the second attempt is always further down the clock than
                // the first. `buildMoveTimeSeries` differences those readings,
                // so a stale one would move this move's think onto the reply.
                //
                // Only when one is supplied: walking a line in Analysis calls
                // this with no reading at all, and must not wipe the clocks an
                // imported game arrived with.
                if (typeof options?.clockMs === 'number' && child.clockMs !== options.clockMs) {
                    const withClock = new Map(tree.nodes)
                    withClock.set(childId, { ...child, clockMs: options.clockMs })
                    publishPromoted({ ...tree, nodes: withClock }, childId)
                    return childId
                }
                publishPromoted(tree, childId)
                return childId
            }
        }

        const node: GameNode = {
            id: nextId(),
            fen,
            move,
            san: move.san,
            uci,
            parent: parent.id,
            children: [],
            ...(typeof options?.clockMs === 'number' ? { clockMs: options.clockMs } : {}),
        }

        const nextNodes = new Map(tree.nodes)
        nextNodes.set(node.id, node)
        nextNodes.set(parent.id, { ...parent, children: [...parent.children, node.id] })
        publishPromoted({ ...tree, nodes: nextNodes }, node.id)
        return node.id
    }, [publishTree])

    /**
     * Replace the current tree with a single imported main-line in one render pass.
     * This avoids O(n) re-render thrashing during large PGN imports.
     */
    /** `landAt` is the ply to stand on afterwards, 0 being the root; the end by default. */
    const loadMainLine = useCallback((entries: GameTreeImportEntry[], startFen?: string, landAt?: number): string => {
        const nextTree = makeTree(startFen)
        let parent = nextTree.nodes.get(nextTree.rootId)!
        const path = [parent.id]

        for (const entry of entries) {
            const move = entry.move
            const node: GameNode = {
                id: nextId(),
                fen: entry.fen,
                move,
                san: move.san,
                uci: `${move.from}${move.to}${move.promotion ?? ''}`,
                parent: parent.id,
                children: [],
                comment: entry.comment,
                pgnCommands: entry.pgnCommands,
                suffix: entry.suffix,
                nags: entry.nags,
                clockMs: entry.clockMs,
            }

            nextTree.nodes.set(node.id, node)
            parent.children.push(node.id)
            parent = node
            path.push(node.id)
        }

        const currentId = typeof landAt === 'number' && path[landAt] ? path[landAt]! : parent.id
        publishTree({ ...nextTree, currentId })
        return currentId
    }, [publishTree])

    const loadTree = useCallback((entries: GameTreeImportEntry[], startFen?: string, rootCommands?: string[], rootComment?: string, cursor?: readonly number[]): string => {
        const nextTree = makeTree(startFen)
        const root = nextTree.nodes.get(nextTree.rootId)!
        root.pgnCommands = rootCommands
        root.comment = rootComment

        const appendEntries = (parent: GameNode, childEntries: GameTreeImportEntry[]): GameNode | null => {
            let firstLineLeaf: GameNode | null = null

            for (const entry of childEntries) {
                const move = entry.move
                const node: GameNode = {
                    id: nextId(),
                    fen: entry.fen,
                    move,
                    san: move.san,
                    uci: `${move.from}${move.to}${move.promotion ?? ''}`,
                    parent: parent.id,
                    children: [],
                    comment: entry.comment,
                    pgnCommands: entry.pgnCommands,
                    suffix: entry.suffix,
                    nags: entry.nags,
                    clockMs: entry.clockMs,
                }

                nextTree.nodes.set(node.id, node)
                parent.children.push(node.id)

                const leaf = appendEntries(node, entry.children ?? []) ?? node
                if (!firstLineLeaf) firstLineLeaf = leaf
            }

            return firstLineLeaf
        }

        const mainLineEnd = appendEntries(root, entries) ?? root
        const current = (cursor ? nodeAtGameTreeCursor(nextTree.nodes, root.id, cursor) : null) ?? mainLineEnd
        publishTree({ ...nextTree, currentId: current.id })
        return current.id
    }, [publishTree])

    /**
     * Navigate to an arbitrary node (by id).
     * Returns a Chess instance from the node's stored FEN.
     * Returns a new Chess() instance positioned at that node.
     */
    const navigateTo = useCallback((id: string): Chess => {
        const tree = treeRef.current
        const rootNode = tree.nodes.get(tree.rootId)
        const targetNode = tree.nodes.get(id)
        if (!targetNode) return new Chess(rootNode?.fen ?? INITIAL_FEN)

        publishTree({ ...tree, currentId: id })
        return new Chess(targetNode.fen)
    }, [publishTree])

    /** Step back one node along the active path */
    const goBack = useCallback((): Chess => {
        const tree = treeRef.current
        const cur = tree.nodes.get(tree.currentId)
        const rootNode = tree.nodes.get(tree.rootId)
        if (!cur || cur.parent === null) return new Chess(rootNode?.fen ?? INITIAL_FEN)
        return navigateTo(cur.parent)
    }, [navigateTo])

    /** Step forward to the first child of the current node (main line) */
    const goForward = useCallback((): Chess | null => {
        const tree = treeRef.current
        const cur = tree.nodes.get(tree.currentId)
        if (!cur || cur.children.length === 0) return null
        return navigateTo(cur.children[0])
    }, [navigateTo])

    /** Attach a quality label to a specific node */
    const setNodeQuality = useCallback((id: string, quality: ReviewLabel) => {
        const tree = treeRef.current
        const node = tree.nodes.get(id)
        if (!node) return
        if (node.quality === quality) return   // ← break the cascade
        const nextNodes = new Map(tree.nodes)
        nextNodes.set(id, { ...node, quality })
        publishTree({ ...tree, nodes: nextNodes })
    }, [publishTree])

    /** Attach or clear a user comment on a specific node. */
    const setNodeComment = useCallback((id: string, comment: string) => {
        const tree = treeRef.current
        const node = tree.nodes.get(id)
        if (!node) return

        const normalized = comment.trim() ? comment : ''
        if ((node.comment ?? '') === normalized) return

        const nextNode = { ...node }
        if (normalized) nextNode.comment = normalized
        else delete nextNode.comment

        const nextNodes = new Map(tree.nodes)
        nextNodes.set(id, nextNode)
        publishTree({ ...tree, nodes: nextNodes })
    }, [publishTree])

    /**
     * Judge a move -- "!", "??" and the rest -- or clear the judgement.
     * Written as the PGN suffix, so it exports with the move and comes back
     * with it; see `annotateMove` for what it does to an imported NAG.
     */
    const setNodeGlyph = useCallback((id: string, glyph: MoveGlyph | null) => {
        const tree = treeRef.current
        const node = tree.nodes.get(id)
        if (!node || !node.move) return

        const nextNode = annotateMove(node, glyph)
        if (!nextNode) return

        const nextNodes = new Map(tree.nodes)
        nextNodes.set(id, nextNode)
        publishTree({ ...tree, nodes: nextNodes })
    }, [publishTree])

    /** Attach quality labels to many nodes in one tree publish. */
    const setNodeQualities = useCallback((updates: Array<{ id: string; quality?: ReviewLabel }>) => {
        if (!updates.length) return

        const tree = treeRef.current
        let changed = false
        const nextNodes = new Map(tree.nodes)

        for (const update of updates) {
            const node = nextNodes.get(update.id)
            if (!node) continue
            if (update.quality === undefined) {
                if (node.quality === undefined) continue
                const nextNode = { ...node }
                delete nextNode.quality
                nextNodes.set(update.id, nextNode)
                changed = true
                continue
            }
            if (node.quality === update.quality) continue
            nextNodes.set(update.id, { ...node, quality: update.quality })
            changed = true
        }

        if (changed) publishTree({ ...tree, nodes: nextNodes })
    }, [publishTree])

    /**
     * Make the line through a node the main line.
     *
     * The main line is the first-child chain, and it is what `mainLine()`, the
     * review pass, the accuracy summary, the graphs and PGN export all read --
     * so promoting a better line found in analysis makes it the game.
     *
     * Returns whether anything moved, so a caller can say nothing happened
     * rather than claim it did.
     */
    const promoteToMainLine = useCallback((id: string): boolean => {
        const tree = treeRef.current
        const nextNodes = promoteNodesToMainLine(tree.nodes, id)
        if (!nextNodes) return false
        publishTree({ ...tree, nodes: nextNodes })
        return true
    }, [publishTree])

    /**
     * Discard the whole variation the given node belongs to, and return a Chess
     * at the move it hung off -- the same shape `navigateTo` returns, because
     * the caller has to move the board off a node that no longer exists.
     *
     * "The variation" is the branch, not the node: deleting from the cursor
     * would leave the first half of a discarded line behind, still drawn and
     * still exported. A node on the main line has no branch to discard, and
     * returns null rather than eating the game.
     */
    const deleteVariation = useCallback((id: string): Chess | null => {
        const tree = treeRef.current
        const branchId = variationRootId(tree.nodes, id)
        if (!branchId) return null

        const removal = removeSubtree(tree.nodes, branchId)
        if (!removal) return null

        const fallback = removal.nodes.get(removal.fallbackId)
        if (!fallback) return null

        const currentSurvives = removal.nodes.has(tree.currentId)
        publishTree({
            ...tree,
            nodes: removal.nodes,
            currentId: currentSurvives ? tree.currentId : removal.fallbackId,
        })

        return new Chess(currentSurvives ? tree.nodes.get(tree.currentId)!.fen : fallback.fen)
    }, [publishTree])

    /** Remove a node and its descendants (used by Play-mode Take back), landing on its parent. */
    const pruneSubtree = useCallback((id: string): Chess | null => {
        const tree = treeRef.current
        const removal = removeSubtree(tree.nodes, id)
        if (!removal) return null

        const fallback = removal.nodes.get(removal.fallbackId)
        if (!fallback) return null

        publishTree({
            ...tree,
            nodes: removal.nodes,
            currentId: removal.fallbackId,
        })
        return new Chess(fallback.fen)
    }, [publishTree])

    /** Reset tree to a fresh starting position */
    const reset = useCallback((fen?: string) => {
        publishTree(makeTree(fen))
    }, [publishTree])

    // Expose a snapshot of all nodes (for renders that need to traverse)
    const nodesSnapshot = treeState.nodes

    return useMemo(() => ({
        // State
        current,
        root,
        nodesSnapshot,
        // Derived
        mainLine,
        currentPath,
        pathToNode,
        getNode,
        // Mutations
        addMove,
        loadMainLine,
        loadTree,
        navigateTo,
        goBack,
        goForward,
        setNodeQuality,
        setNodeComment,
        setNodeGlyph,
        setNodeQualities,
        promoteToMainLine,
        deleteVariation,
        pruneSubtree,
        reset,
    }), [
        addMove,
        current,
        currentPath,
        deleteVariation,
        getNode,
        goBack,
        goForward,
        loadMainLine,
        loadTree,
        mainLine,
        navigateTo,
        nodesSnapshot,
        pathToNode,
        promoteToMainLine,
        pruneSubtree,
        reset,
        root,
        setNodeQuality,
        setNodeComment,
        setNodeGlyph,
        setNodeQualities,
    ])
}

export type GameTreeHandle = ReturnType<typeof useGameTree>
