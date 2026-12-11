import { describe, expect, it } from 'vitest'
import licence from '../../LICENSE?raw'
import readme from '../assets/pieces/README.md?raw'
import {
  DEFAULT_PIECE_SET_ID, PIECE_CODES, PIECE_SETS, isPieceSetId, pieceCodeOfFile, pieceSetById, pieceSetFromFiles,
} from './pieceSets'

/** The licence texts served with the app, by their path under public/. */
const servedLicences: Record<string, string> = Object.fromEntries(Object.entries(
  import.meta.glob<string>('../../public/pieces/*/LICENSE.txt', { query: '?raw', import: 'default', eager: true }),
).map(([path, text]) => [path.replace('../../public/', ''), text]))

describe('piece sets', () => {
  it('starts with the standard set and gives every other set a credit', () => {
    expect(PIECE_SETS[0].id).toBe(DEFAULT_PIECE_SET_ID)
    expect(new Set(PIECE_SETS.map(set => set.id)).size).toBe(PIECE_SETS.length)
    for (const set of PIECE_SETS.slice(1)) {
      expect(set.credit?.author, set.id).toBeTruthy()
      expect(set.credit?.licence, set.id).toBeTruthy()
    }
  })

  it('serves each licence text and records each set where the app records its licences', () => {
    for (const set of PIECE_SETS.slice(1)) {
      expect(servedLicences[set.credit!.licenceUrl]?.length ?? 0, set.id).toBeGreaterThan(1000)
      expect(licence, set.id).toContain(set.credit!.author)
      expect(licence, set.id).toContain(set.credit!.licenceUrl)
      expect(readme, set.id).toContain(`\`${set.id}/\``)
    }
  })

  it('accepts only known ids', () => {
    expect(isPieceSetId('chessnut')).toBe(true)
    expect(isPieceSetId('neon')).toBe(false)
    expect(isPieceSetId(3)).toBe(false)
    expect(pieceSetById('neon').id).toBe(DEFAULT_PIECE_SET_ID)
  })

  it('names pieces by their file and wants all twelve', () => {
    expect(pieceCodeOfFile('./wK.svg')).toBe('wK')
    expect(pieceCodeOfFile('./pieces/bP.svg')).toBe('bP')
    expect(pieceCodeOfFile('./wk.svg')).toBeNull()
    expect(pieceCodeOfFile('./index.ts')).toBeNull()
    const files = Object.fromEntries(PIECE_CODES.map(code => [`./${code}.svg`, `<svg id="${code}"/>`]))
    expect(pieceSetFromFiles(files)?.bN).toBe('<svg id="bN"/>')
    const eleven = Object.fromEntries(Object.entries(files).filter(([path]) => path !== './bN.svg'))
    expect(pieceSetFromFiles(eleven)).toBeNull()
    expect(pieceSetFromFiles({ ...files, './bN.svg': 'not markup' })).toBeNull()
  })
})
