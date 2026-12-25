// Listeners kept open between views: one per account, answered at once from what it holds.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { KEEP_LISTENER_MS, keptListener } from './kept-listener'

interface Started {
  uid: string
  change: (value: string) => void
  fail: (error: Error) => void
  stop: ReturnType<typeof vi.fn>
}

let started: Started[]
let subscribe: ReturnType<typeof keptListener<string>>

beforeEach(() => {
  vi.useFakeTimers()
  started = []
  subscribe = keptListener<string>((uid, change, fail) => {
    const stop = vi.fn()
    started.push({ uid, change, fail, stop })
    return stop
  })
})

afterEach(() => void vi.useRealTimers())

function read(uid = 'ana') {
  const seen: string[] = []
  const errors: Error[] = []
  const stop = subscribe(
    uid,
    value => seen.push(value),
    error => errors.push(error),
  )
  return { seen, errors, stop }
}

const settled = () => vi.advanceTimersByTimeAsync(0)

describe('keptListener', () => {
  it('stays open between readers, and gives the next one what it holds', async () => {
    const first = read()
    started[0]!.change('one')
    first.stop()
    started[0]!.change('two')
    const next = read()
    // As with a new listener, nothing arrives before the caller has its unsubscribe.
    expect(next.seen).toEqual([])
    await settled()
    expect(next.seen).toEqual(['two'])
    expect(first.seen).toEqual(['one'])
    started[0]!.change('three')
    expect(next.seen).toEqual(['two', 'three'])
    expect(started).toHaveLength(1)
    expect(started[0]!.stop).not.toHaveBeenCalled()
  })

  it('gives nothing to a reader that left at once', async () => {
    read()
    started[0]!.change('one')
    const gone = read()
    gone.stop()
    await settled()
    expect(gone.seen).toEqual([])
  })

  it('closes for another account, which never sees what it held', async () => {
    read('ana').stop()
    started[0]!.change("ana's")
    const ben = read('ben')
    await settled()
    expect(started.map(item => item.uid)).toEqual(['ana', 'ben'])
    expect(started[0]!.stop).toHaveBeenCalledOnce()
    expect(ben.seen).toEqual([])
  })

  it('opens again after it failed', () => {
    const first = read()
    started[0]!.fail(new Error('permission-denied'))
    expect(first.errors).toHaveLength(1)
    expect(started[0]!.stop).toHaveBeenCalledOnce()
    read()
    expect(started).toHaveLength(2)
  })

  it('is replaced once it is old, but never under a reader', () => {
    const first = read()
    vi.advanceTimersByTime(KEEP_LISTENER_MS)
    const second = read()
    expect(started).toHaveLength(1)
    first.stop()
    second.stop()
    read()
    expect(started).toHaveLength(2)
    expect(started[0]!.stop).toHaveBeenCalledOnce()
  })
})
