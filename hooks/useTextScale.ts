import { useSyncExternalStore } from 'react'

const read = () => parseFloat(getComputedStyle(document.documentElement).fontSize) / 16

function subscribe(onChange: () => void) {
  // A new font size changes the page's height, which is what a page can observe.
  const observer = new ResizeObserver(onChange)
  observer.observe(document.documentElement)
  return () => observer.disconnect()
}

/**
 * How much larger than the default (16 px) the person's font size is: 2 at 200%. Only for
 * geometry worked out in script; styles use rem.
 */
export function useTextScale(): number {
  return useSyncExternalStore(subscribe, read, () => 1)
}
