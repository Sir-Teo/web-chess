import { parseSetOptionCommand } from './uci'
import { nativeRuntime } from './profiles'
import { commandParts, hasUnboundedSearch, numericGoValue, parseGoParameters, SEARCHMOVES_TRAILING_LIMITS } from './labProtocol'
export { ENGINE_CONSOLE_LINE_LIMIT, isEngineLabPerftDiagnostic, isUnboundedEngineLabSearch } from './labProtocol'
import { Chess } from 'chess.js'
import { validateFenForAnalysis } from './fen'

function validateLabPosition(parts: string[]): string | null {
  const movesAt = parts.indexOf('moves')
  const root = parts.slice(1, movesAt < 0 ? undefined : movesAt)
  const game = new Chess()
  if (root[0] === 'fen') {
    const result = validateFenForAnalysis(root.slice(1).join(' '), { allowAbbreviated: true })
    if (!result.ok) return result.error
    game.load(result.fen)
  } else if (root.length !== 1 || root[0] !== 'startpos') {
    return 'Use position startpos or position fen followed by an optional moves list.'
  }
  if (movesAt !== -1) {
    for (const move of parts.slice(movesAt + 1)) {
      if (!game.moves({ verbose: true }).some(legal => legal.lan === move.toLowerCase())) return `Illegal move: ${move}`
      game.move(move.toLowerCase())
    }
  }
  return null
}

// Carries the reason, because this is where a reader meets the limit.
const HEAVY_COMMAND_MESSAGE =
  'Enable expert mode to run perft and unbounded go — they are locked because they can stall the UI.'
const SEARCHMOVES_ORDER_MESSAGE =
  'Stockfish treats searchmoves as the final go parameter. Put limits before searchmoves, for example: go depth 12 searchmoves e2e4.'
const PONDER_COMMAND_MESSAGE = 'Ponder searches are not supported by this browser console. Use go depth 12, or go infinite and Stop.'
const QUIT_COMMAND_MESSAGE = 'Engine shutdown is managed by the app. Switch engine profile or reload the page instead of sending quit.'

/** Match protocol tokens to Stockfish's ASCII whitespace parser. */
export function normalizeEngineLabCommand(command: string): string {
  const text = command.trim()
  if (/^go(?:\s|$)/i.test(text)) return commandParts(text).join(' ')

  // Normalize option keywords and names, not the value payload. Consume only
  // its first separator so a Unicode space at the start of a value survives
  // when it follows the ordinary protocol delimiter.
  const optionPrefix = /^setoption\s+name\s+/i.exec(text)
  if (!optionPrefix) return text
  const body = text.slice(optionPrefix[0].length)
  const name: string[] = []
  for (const token of body.matchAll(/\S+/g)) {
    if (token[0].toLowerCase() !== 'value') {
      name.push(token[0])
      continue
    }
    if (!name.length) return text
    const valueAt = token.index + token[0].length
    const value = valueAt < body.length ? ` ${body.slice(valueAt + 1)}` : ''
    return `setoption name ${name.join(' ')} value${value}`
  }
  return name.length ? `setoption name ${name.join(' ')}` : text
}

function hasTrailingSearchMovesLimit(parts: string[]): boolean {
  const searchMovesIndex = parts.indexOf('searchmoves')
  if (searchMovesIndex < 0) return false
  return parts.slice(searchMovesIndex + 1).some(part => SEARCHMOVES_TRAILING_LIMITS.has(part.toLowerCase()))
}

export function isHeavyEngineLabCommand(command: string): boolean {
  const parts = commandParts(command)
  const verb = parts[0]?.toLowerCase()
  if (!verb) return false

  if (verb === 'bench') return true
  if (verb === 'perft') return true

  if (verb !== 'go') return false
  const parsed = parseGoParameters(parts)
  // Perft remains an expert diagnostic even when zero falls through to search.
  return parsed.perft || hasUnboundedSearch(parsed)
}

export function engineLabCommandSafetyMessage(command: string): string | null {
  if (!isHeavyEngineLabCommand(command)) return null
  const parts = commandParts(command)
  if (parts[0] === 'go' && hasTrailingSearchMovesLimit(parts)) {
    return SEARCHMOVES_ORDER_MESSAGE
  }
  const parsed = parseGoParameters(parts)
  if (!parsed.issue && !parsed.indefinite && !parsed.perft && ['wtime', 'btime'].some(k => parsed.limits.has(k))) {
    return 'Give both sides positive clocks, or add a depth, node or movetime limit. Only the moving side’s clock ends the search.'
  }
  if (!parsed.issue && !parsed.indefinite && !parsed.perft && (parsed.limits.get('mate') ?? 0n) > 0n) {
    return 'Enable expert mode for a mate-only search, or add a limit such as go mate 1 depth 12. A mate goal alone can keep searching when no mate is found.'
  }
  return HEAVY_COMMAND_MESSAGE
}

/** Spin options use native int32 values, just like the depth field. */
export function engineLabSpinOptionValue(value: string | undefined, bounds: { min?: number; max?: number }): number | null {
  const parsed = numericGoValue('depth', value)
  if (parsed === null) return null
  const number = Number(parsed)
  if ((bounds.min !== undefined && number < bounds.min) || (bounds.max !== undefined && number > bounds.max)) return null
  return number
}

/** Keep console-only parsing and validation in the lazy Engine Lab chunk. */
export function validateLabOption(
  command: string,
  options: readonly { name: string; type: string; min?: number; max?: number }[],
): { command: string } | { error: string } {
  const parsed = parseSetOptionCommand(command)
  const name = parsed?.name.replace(/\s+/g, ' ').toLowerCase()
  const option = options.find(item => item.name.toLowerCase() === name)
  if (option?.type === 'check') {
    const value = parsed?.value?.toLowerCase()
    if (value !== 'true' && value !== 'false') return { error: `Use true or false for ${option.name}.` }
    return { command: `setoption name ${option.name} value ${value}` }
  }
  if (option?.type === 'spin') {
    const value = engineLabSpinOptionValue(parsed?.value, option)
    if (value === null) return { error: `Use a whole decimal integer from ${option.min ?? -2147483648} to ${option.max ?? 2147483647} for ${option.name}.` }
    return { command: `setoption name ${option.name} value ${value}` }
  }
  return { command }
}

export function engineLabCommandBlockMessage(command: string): string | null {
  // Native C strings end at NUL; validating the suffix would describe a
  // different command from the one Stockfish actually receives.
  if (command.includes('\u0000')) return 'Command contains a null character. Retype it so Stockfish receives the complete command.'
  const parts = commandParts(command)
  const verb = parts[0]?.toLowerCase()
  if (nativeRuntime) {
    if (['bench', 'benchmark', 'export_net'].includes(verb)
      || /^setoption\s+name\s+(syzygypath|evalfile|numapolicy|debug log file)\b/i.test(command.trim())) {
      return 'Use npm run native:uci for host files, tuning and native benchmarks.'
    }
    if (!['go', 'position', 'd', 'eval', 'compiler', 'stop', 'uci', 'ucinewgame', 'isready', 'flip', 'help', 'license', 'setoption'].includes(verb)) {
      return 'Use the direct native UCI console for this command.'
    }
  }
  if (verb === 'position') return validateLabPosition(parts)
  if (/^setoption\s+name\s+evalfile(?:\s|$)/i.test(command.trim())) return 'EvalFile is embedded. Select the network through the engine profile.'
  if (verb === 'quit') return QUIT_COMMAND_MESSAGE
  if (verb === 'ponderhit') return PONDER_COMMAND_MESSAGE
  if (verb === 'bench' || verb === 'benchmark') {
    return 'The native Stockfish benchmark is not included in this browser build. Use go movetime 5000 for a five-second search at the console position, or native Stockfish for its benchmark.'
  }
  if (verb === 'perft') {
    return 'Use go perft 3 to count legal move paths three plies deep at the console position. This browser build does not support bare perft commands.'
  }
  if (verb === 'go') {
    const parsed = parseGoParameters(parts)
    if (parsed.issue) return parsed.issue
    if (nativeRuntime && parsed.perft && ((parsed.limits.get('perft') ?? 0n) < 1n || (parsed.limits.get('perft') ?? 0n) > 7n)) {
      return 'Choose perft depth 1–7 or run npm run native:uci for longer diagnostics.'
    }
    // The pinned Emscripten build omits the native wait for ponderhit after
    // reaching a depth limit. Perft diagnostics bypass ordinary searching.
    if (parsed.ponder && !(parsed.limits.get('perft') ?? 0n)) return PONDER_COMMAND_MESSAGE
  }
  return null
}

/** Keep console-only settings parsing out of the mobile startup bundle. */
export function prepareLabCommand(
  input: string,
  expert: boolean,
  options: Parameters<typeof validateLabOption>[1],
  save: (name: string, value: string, send: false) => unknown,
) {
  const error = engineLabCommandBlockMessage(input) || (!expert && engineLabCommandSafetyMessage(input))
  if (error) return { error }
  let command = normalizeEngineLabCommand(input)
  let settingNotice: string | undefined
  const managed = input.match(/^setoption\s+name\s+(Hash|MultiPV|UCI_ShowWDL)\s+value\s+(.+)$/i)
  if (managed) {
    const name = options.find(option => option.name.toLowerCase() === managed[1].toLowerCase())?.name
    const value = managed[2].trim().toLowerCase()
    if (!name || (name === 'UCI_ShowWDL' ? !['true', 'false'].includes(value) : !Number.isFinite(Number(value)))) {
      return { error: 'Use a number for Hash/MultiPV, or true/false for UCI_ShowWDL.' }
    }
    const applied = save(name, value, false)
    command = `setoption name ${name} value ${String(applied)}`
    settingNotice = `Saved analysis setting: ${name} = ${String(applied)}`
  }
  const checked = validateLabOption(command, options)
  return 'error' in checked ? checked : { ...checked, settingNotice }
}
