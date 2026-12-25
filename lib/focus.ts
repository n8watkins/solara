/**
 * Nothing holds the focus, as when the pressed button has just gone away with its screen.
 * A new screen then takes the focus; it never takes it from something else in use, such as
 * the analytics question.
 */
export function focusLost(): boolean {
  const { activeElement, body } = document
  return !activeElement || activeElement === body
}
