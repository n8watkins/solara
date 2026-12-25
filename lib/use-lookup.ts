'use client'
import { useEffect, useEffectEvent, useState } from 'react'
import { watchPresses } from './press'

/** Asks for something that can take a while; `signal` aborts once its answer no longer counts. */
export type Lookup<T> = (signal: AbortSignal) => Promise<T>

/**
 * A place lookup ("Use my location", a typed city), whose answer can arrive after the
 * person has changed their mind. Only the last one started counts, and only until it is
 * dropped or the component goes away, so a late answer never replaces a newer choice. The
 * answer goes to the handlers of the latest render, so it never works on an old plan. During
 * a press it waits: what is being pressed may drop it.
 */
export function useLookup<T>({
  onAnswer,
  onError,
  initial = null,
}: {
  onAnswer: (answer: T) => void
  onError: (error: unknown) => void
  /** A lookup already under way when the component appears. */
  initial?: Lookup<T> | null
}) {
  const [lookup, setLookup] = useState<Lookup<T> | null>(() => initial)
  const answered = useEffectEvent((answer: T) => {
    setLookup(null)
    onAnswer(answer)
  })
  const failed = useEffectEvent((error: unknown) => {
    setLookup(null)
    onError(error)
  })

  useEffect(() => {
    if (!lookup) return
    const controller = new AbortController()
    const { signal } = controller
    const pressOver = watchPresses(signal)
    lookup(signal).then(
      async answer => {
        await pressOver()
        if (!signal.aborted) answered(answer)
      },
      async (error: unknown) => {
        await pressOver()
        if (!signal.aborted) failed(error)
      },
    )
    return () => controller.abort()
  }, [lookup])

  return {
    waiting: lookup !== null,
    /** Starts a lookup; the one before it, if still waiting, no longer counts. */
    start: (next: Lookup<T>) => setLookup(() => next),
    /** The answer still waited for, if any, no longer counts. */
    drop: () => setLookup(null),
  }
}
