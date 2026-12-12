const FINITE_GO_LIMITS = new Set([
  'depth',
  'movetime',
  'nodes',
])

export const ENGINE_CONSOLE_LINE_LIMIT = 300

const INCREMENT_LIMITS = new Set([
  'wtime',
  'btime',
  'winc',
  'binc',
])

export const SEARCHMOVES_TRAILING_LIMITS = new Set([
  ...FINITE_GO_LIMITS,
  ...INCREMENT_LIMITS,
  'movestogo',
  'mate',
  'infinite',
  'ponder',
])

const NUMERIC_GO_PARAMETERS = new Set([...FINITE_GO_LIMITS, ...INCREMENT_LIMITS, 'movestogo', 'perft', 'mate'])
const INT_GO_PARAMETERS = new Set(['depth', 'mate', 'movestogo', 'perft'])
const GO_KEYWORDS = new Set([...NUMERIC_GO_PARAMETERS, 'searchmoves', 'infinite', 'ponder'])

type GoParameters = {
  limits: Map<string, bigint>
  perft: boolean
  indefinite: boolean
  ponder: boolean
  issue: string | null
}

/** Validate the integer syntax/ranges accepted by the pinned native parser. */
export function numericGoValue(keyword: string, text: string | undefined): bigint | null {
  if (!text || !/^[+-]?\d+$/.test(text)) return null
  // Even the widest native limit has at most 20 decimal digits. Bound parsing
  // work before BigInt sees arbitrary console input (leading zeros are valid).
  const digits = text.replace(/^[+-]?0*/, '')
  if (digits.length > 20) return null
  const value = BigInt(`${text.startsWith('-') ? '-' : ''}${digits || '0'}`)
  const bits = INT_GO_PARAMETERS.has(keyword) ? 32n : 64n
  const unsigned = keyword === 'nodes'
  const min = unsigned ? 0n : -(1n << (bits - 1n))
  const max = unsigned ? (1n << bits) - 1n : (1n << (bits - 1n)) - 1n
  return value >= min && value <= max ? value : null
}

export function parseGoParameters(parts: string[]): GoParameters {
  const parsed: GoParameters = { limits: new Map(), perft: false, indefinite: false, ponder: false, issue: null }
  if (parts[0] !== 'go') {
    parsed.issue = 'Stockfish uses lowercase UCI keywords. Use go depth 12, for example.'
    return parsed
  }
  for (let index = 1; index < parts.length; index++) {
    const keyword = parts[index]
    if (keyword !== keyword.toLowerCase() && GO_KEYWORDS.has(keyword.toLowerCase())) {
      parsed.issue = 'Stockfish uses lowercase UCI keywords. Use go depth 12, for example.'
      break
    }
    // Stockfish consumes everything after searchmoves as move text.
    if (keyword === 'searchmoves') break
    if (keyword === 'infinite' || keyword === 'ponder') parsed.indefinite = true
    if (keyword === 'ponder') parsed.ponder = true
    if (!NUMERIC_GO_PARAMETERS.has(keyword)) continue
    const value = numericGoValue(keyword, parts[++index])
    if (value === null) {
      parsed.issue = `Use a whole decimal integer within Stockfish's range for ${keyword}, for example go depth 12 or go movetime 5000.`
      break
    }
    // Native extraction assigns each occurrence: the last value wins.
    parsed.limits.set(keyword, value)
    if (keyword === 'perft') parsed.perft = true
  }
  return parsed
}

export function hasUnboundedSearch(parsed: GoParameters): boolean {
  // Mate is a goal, not a bound: without a matching mate score Stockfish
  // continues beyond that many plies. A separate limit must end the search.
  return Boolean(parsed.issue) || parsed.indefinite
    || (![...FINITE_GO_LIMITS].some(keyword => (parsed.limits.get(keyword) ?? 0n) > 0n)
      && !['wtime', 'btime'].every(key => (parsed.limits.get(key) ?? 0n) > 0n))
}

export function commandParts(command: string): string[] {
  return command.trim().split(/\s+/g).filter(Boolean)
}

/** Identify searches that pause while hidden; nonzero perft is a diagnostic. */
export function isUnboundedEngineLabSearch(command: string): boolean {
  const parts = commandParts(command)
  if (parts[0] !== 'go') return false
  const parsed = parseGoParameters(parts)
  // Native go perft 0 is a regular search; nonzero perft runs a diagnostic.
  return !(parsed.limits.get('perft') ?? 0n) && hasUnboundedSearch(parsed)
}

/** Native nonzero perft runs synchronously and cannot acknowledge Stop. */
export function isEngineLabPerftDiagnostic(command: string): boolean {
  const parts = commandParts(command)
  if (parts[0] !== 'go') return false
  const parsed = parseGoParameters(parts)
  return !parsed.issue && (parsed.limits.get('perft') ?? 0n) !== 0n
}
