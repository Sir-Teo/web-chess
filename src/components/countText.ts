/** "1 game", "3 games", "1,200 games"; `many` for words that do not take an s. */
export function plural(count: number, one: string, many = `${one}s`) {
  return `${count.toLocaleString()} ${count === 1 ? one : many}`
}

/** A thrown error's own words, or the fallback when it has none. */
export function errorText(reason: unknown, fallback: string) {
  return reason instanceof Error && reason.message ? reason.message : fallback
}
