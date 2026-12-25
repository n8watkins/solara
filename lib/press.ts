/** The longest a press holds an answer back: its end can go untold, as when a menu opens. */
const LONGEST_PRESS_MS = 1000
/** A tap's click can come this long after the finger has left. */
const CLICK_DELAY_MS = 400

/**
 * Watches presses (with a mouse button, a finger or a pen) until `signal` aborts. The function
 * it returns waits for the one that is on, if any, to be over. An answer that arrives during a
 * press can move the button being pressed, and the tap would land on what takes its place.
 */
export function watchPresses(signal: AbortSignal): () => Promise<void> {
  let release = () => {}
  let released = Promise.resolve()
  const endIn = (ms: number) => setTimeout(release, ms)
  const on = (event: string, handle: () => void) =>
    document.addEventListener(event, handle, { capture: true, signal })

  on('pointerdown', () => {
    released = new Promise(resolve => (release = resolve))
    endIn(LONGEST_PRESS_MS)
  })
  on('pointerup', () => endIn(CLICK_DELAY_MS))
  on('pointercancel', () => endIn(0))
  // After the click's own handlers.
  on('click', () => endIn(0))
  return () => released
}
