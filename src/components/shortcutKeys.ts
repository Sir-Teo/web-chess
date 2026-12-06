/**
 * Whether a keydown is a plain shortcut this app should act on.
 *
 * The shortcuts here bind bare keys — arrows, Home, End, `f`, space — so a
 * plain shortcut is one with no modifier held. That leaves the browser's own
 * chords alone: Command-F opens Find instead of flipping the board, and
 * Command or Alt with an arrow is Back or word-navigation, not a game step.
 *
 * Shift is included. Nothing here binds a shifted key, and letting Shift
 * through would mean a capital `F` flips the board, which is not something the
 * app promises anywhere.
 */
export function isPlainShortcut(event: Pick<KeyboardEvent, 'ctrlKey' | 'metaKey' | 'altKey' | 'shiftKey'>): boolean {
    return !event.ctrlKey && !event.metaKey && !event.altKey && !event.shiftKey
}

/** True for a target that should receive the keystroke itself. */
export function isTypingTarget(target: EventTarget | null): boolean {
    const element = target as HTMLElement | null
    if (!element) return false
    if (element.isContentEditable) return true
    const tag = element.tagName
    return tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA'
}

/** Enter and Escape belong to an IME while choosing text. Some browsers report
 * the final composing key only through the legacy 229 code. */
export function isCompositionKey(event: Pick<KeyboardEvent, 'isComposing' | 'keyCode'>): boolean {
    return event.isComposing || event.keyCode === 229
}
