import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { watchPresses } from './press'

let page: EventTarget
let controller: AbortController

beforeEach(() => {
  vi.useFakeTimers()
  page = new EventTarget()
  vi.stubGlobal('document', page)
  controller = new AbortController()
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

const send = (...events: string[]) => {
  for (const event of events) page.dispatchEvent(new Event(event))
}

/** Whether what waits for the press now goes on within `ms`. */
async function goesOnWithin(pressOver: () => Promise<void>, ms: number) {
  let over = false
  void pressOver().then(() => (over = true))
  await vi.advanceTimersByTimeAsync(ms)
  return over
}

test('nothing waits without a press, before one or after it', async () => {
  const pressOver = watchPresses(controller.signal)
  expect(await goesOnWithin(pressOver, 0)).toBe(true)
  send('pointerdown', 'pointerup', 'click')
  await vi.advanceTimersByTimeAsync(0)
  expect(await goesOnWithin(pressOver, 0)).toBe(true)
})

test('an answer waits for the click of the press that is on', async () => {
  const pressOver = watchPresses(controller.signal)
  send('pointerdown')
  expect(await goesOnWithin(pressOver, 300)).toBe(false)
  // A tap's click comes after the finger has left.
  send('pointerup')
  expect(await goesOnWithin(pressOver, 50)).toBe(false)
  send('click')
  expect(await goesOnWithin(pressOver, 0)).toBe(true)
})

test('a press that ends without a click holds nothing back for long', async () => {
  const pressOver = watchPresses(controller.signal)
  send('pointerdown', 'pointerup')
  expect(await goesOnWithin(pressOver, 400)).toBe(true)
  // The finger went on to scroll the page.
  send('pointerdown', 'pointercancel')
  expect(await goesOnWithin(pressOver, 0)).toBe(true)
  // The end was never told.
  send('pointerdown')
  expect(await goesOnWithin(pressOver, 1000)).toBe(true)
})

test('the end of an earlier press does not end the next one', async () => {
  const pressOver = watchPresses(controller.signal)
  send('pointerdown', 'pointerup', 'pointerdown')
  expect(await goesOnWithin(pressOver, 500)).toBe(false)
})

test('presses are no longer watched once the lookup is over', async () => {
  const pressOver = watchPresses(controller.signal)
  controller.abort()
  send('pointerdown')
  expect(await goesOnWithin(pressOver, 0)).toBe(true)
})
