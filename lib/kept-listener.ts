// Firestore listeners that stay open when the part of the screen that reads them goes away.
// A new listener reads everything it follows again, and the Dashboard and Calendar views
// each close what the other shows, so without this every trip between them would read the
// account's events again (docs/COSTS.md). An open listener reads only what changes.

/** With nobody reading it, a listener older than this is replaced by the next reader. */
export const KEEP_LISTENER_MS = 60 * 60_000

type OnError = (error: Error) => void

interface Open<T> {
  uid: string
  openedAt: number
  latest: { value: T } | null
  readers: Set<{ onChange: (value: T) => void; onError: OnError }>
  stop: () => void
}

/**
 * Shares one listener among its readers: `start` opens it, and a later reader of the same
 * account gets the latest value at once. It closes when another account is read, and is
 * forgotten when it fails (signing out ends it so), so the next reader opens a new one.
 */
export function keptListener<T>(
  start: (uid: string, onChange: (value: T) => void, onError: OnError) => () => void,
): (uid: string, onChange: (value: T) => void, onError: OnError) => () => void {
  let open: Open<T> | null = null

  function openFor(uid: string): Open<T> {
    const next: Open<T> = {
      uid,
      openedAt: Date.now(),
      latest: null,
      readers: new Set(),
      stop: () => {},
    }
    next.stop = start(
      uid,
      value => {
        next.latest = { value }
        for (const reader of [...next.readers]) reader.onChange(value)
      },
      error => {
        if (open === next) open = null
        for (const reader of [...next.readers]) reader.onError(error)
        // Part of a listener made of several may still be running.
        next.stop()
      },
    )
    return next
  }

  return (uid, onChange, onError) => {
    if (
      open &&
      (open.uid !== uid || (!open.readers.size && Date.now() - open.openedAt >= KEEP_LISTENER_MS))
    ) {
      open.stop()
      open = null
    }
    const current = (open ??= openFor(uid))
    const reader = { onChange, onError }
    current.readers.add(reader)
    if (current.latest) {
      // Not before this returns, as with a new listener.
      queueMicrotask(() => {
        if (current.readers.has(reader) && current.latest) onChange(current.latest.value)
      })
    }
    return () => void current.readers.delete(reader)
  }
}
