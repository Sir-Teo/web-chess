import { pieceSetFromFiles } from '../../../engine/pieceSets'

/** The set's twelve SVG files, as markup, in a chunk of their own. */
export default pieceSetFromFiles(
  import.meta.glob<string>('./*.svg', { query: '?raw', import: 'default', eager: true }),
)
