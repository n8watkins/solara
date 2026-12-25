/**
 * Nothing holds the focus, as when the pressed button has just gone away with its screen.
 * A new screen then takes the focus; it never takes it from something else in use, such as
 * the analytics question.
 */
export function focusLost(): boolean {
  const { activeElement, body } = document
  return !activeElement || activeElement === body
}

/** A ref for a message that can appear out of view, such as at the end of a short window. */
export function intoView(message: HTMLElement | null) {
  message?.scrollIntoView({ block: 'nearest' })
}
