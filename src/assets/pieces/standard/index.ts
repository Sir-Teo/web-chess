import { pieceSetFromFiles } from '../../../engine/pieceSets'

/** The set the board starts with, as markup; loaded with the app. */
export default pieceSetFromFiles(
  import.meta.glob<string>('./*.svg', { query: '?raw', import: 'default', eager: true }),
)!
