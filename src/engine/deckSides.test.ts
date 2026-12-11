import { describe, expect, it } from 'vitest'
import {
  MAX_PLAYER_NAMES, deckGameTitle, decideDeckSides, parsePlayerNames, readPlayerNames, realPlayerName, withPlayerName,
} from './deckSides'

describe('whose moves go to the deck', () => {
  it('takes the reader’s side of a game played here, and nobody’s for engine against engine', () => {
    expect(decideDeckSides({ headers: {}, myNames: [], rootId: 'root-1', playedHere: { rootId: 'root-1', sides: ['b'] } }))
      .toEqual({ kind: 'known', sides: ['b'] })
    expect(decideDeckSides({ headers: {}, myNames: [], rootId: 'root-1', playedHere: { rootId: 'root-1', sides: [] } }))
      .toEqual({ kind: 'known', sides: [] })
  })

  it('does not carry a game played here over to the next game on the board', () => {
    expect(decideDeckSides({ headers: {}, myNames: [], rootId: 'root-2', playedHere: { rootId: 'root-1', sides: ['w'] } }))
      .toEqual({ kind: 'ask' })
  })

  it('finds a remembered name on either side, whatever its case', () => {
    const headers = { White: 'DrNykterstein', Black: 'someone' }
    expect(decideDeckSides({ headers, myNames: ['drnykterstein'], rootId: 'r', playedHere: null }))
      .toEqual({ kind: 'known', sides: ['w'] })
    expect(decideDeckSides({ headers, myNames: ['other', 'SOMEONE'], rootId: 'r', playedHere: null }))
      .toEqual({ kind: 'known', sides: ['b'] })
    // Accents are part of a name.
    expect(decideDeckSides({ headers: { White: 'José' }, myNames: ['Jose'], rootId: 'r', playedHere: null }))
      .toEqual({ kind: 'ask', white: 'José' })
  })

  it('asks when no name is known, offering the names the game has', () => {
    expect(decideDeckSides({ headers: { White: 'Ann', Black: 'Bob' }, myNames: ['Cy'], rootId: 'r', playedHere: null }))
      .toEqual({ kind: 'ask', white: 'Ann', black: 'Bob' })
  })

  it('does not take placeholders for players', () => {
    expect(realPlayerName('Player 1', 'White')).toBeUndefined()
    expect(realPlayerName('Player 2', 'Black')).toBeUndefined()
    expect(realPlayerName('?', 'White')).toBeUndefined()
    expect(realPlayerName('  ', 'White')).toBeUndefined()
    expect(realPlayerName('white', 'White')).toBeUndefined()
    expect(realPlayerName('  Hikaru   Nakamura ', 'White')).toBe('Hikaru Nakamura')
    expect(decideDeckSides({ headers: { White: 'Player 1', Black: 'Player 2' }, myNames: ['Player 1'], rootId: 'r', playedHere: null }))
      .toEqual({ kind: 'ask' })
  })
})

describe('remembered names', () => {
  it('puts the newest first, once, and keeps a few', () => {
    expect(withPlayerName(['a', 'B'], 'b')).toEqual(['b', 'a'])
    expect(withPlayerName(['a'], '  ')).toEqual(['a'])
    expect(withPlayerName(['a'], undefined)).toEqual(['a'])
    const many = Array.from({ length: MAX_PLAYER_NAMES }, (_, index) => `n${index}`)
    expect(withPlayerName(many, 'new')).toEqual(['new', ...many.slice(0, -1)])
  })

  it('reads a typed list in its order, without blanks or repeats', () => {
    expect(parsePlayerNames(' alice, Bob ,, ALICE,carol ')).toEqual(['alice', 'Bob', 'carol'])
    expect(parsePlayerNames('')).toEqual([])
  })

  it('reads a stored list, dropping anything that is not a name', () => {
    expect(readPlayerNames(['a', 3, null, 'b', 'A'])).toEqual(['a', 'b'])
    expect(readPlayerNames('a')).toEqual([])
  })
})

describe('naming the game a card came from', () => {
  it('uses the players and the date, or the event, or says a reviewed game', () => {
    expect(deckGameTitle({ White: 'Ann', Black: 'Bob', Date: '2026.11.30' }, false)).toBe('Ann vs Bob (2026.11.30)')
    expect(deckGameTitle({ White: 'Ann', Black: 'Bob', Date: '2026.??.??' }, false)).toBe('Ann vs Bob (2026)')
    expect(deckGameTitle({ White: 'Ann', Black: 'Bob', Date: '2026.11.??' }, false)).toBe('Ann vs Bob (2026)')
    expect(deckGameTitle({ White: 'Ann', Black: 'Bob', Date: '????.??.??' }, false)).toBe('Ann vs Bob')
    expect(deckGameTitle({ White: 'Ann', Event: 'Club night' }, false)).toBe('Club night')
    expect(deckGameTitle({ Event: 'Web Chess Game' }, false)).toBe('a reviewed game')
    expect(deckGameTitle({ Event: '?' }, false)).toBe('a reviewed game')
    expect(deckGameTitle({ White: 'Ann', Black: 'Bob' }, true)).toBe('your game against the engine')
  })
})
