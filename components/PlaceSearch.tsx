'use client'
// Type a town, pick it from suggestions. Used by setup's location step and the
// header's location panel. It follows the WAI-ARIA combobox pattern with a list
// popup: focus stays in the text field, the arrow keys move the highlighted
// option (announced through aria-activedescendant), Enter picks it, Escape closes
// the list. Enter or "Go" without a highlighted option picks the best match.
// Nothing moves away as someone aims at it: a list that gets shorter, or closes, could shorten
// what scrolls, and "Go" would be gone from under the finger. So the box under the field keeps
// the most room it has had, an inline one stays open until there is an answer, and answers wait
// for the end of a press (lib/press.ts).
import { useId, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { flushSync } from 'react-dom'
import clsx from 'clsx'
import { searchPlaces, type PlaceSuggestion } from '@/lib/geocoding'
import type { Location } from '@/lib/types'
import { useLookup } from '@/lib/use-lookup'
import { usePlaceSuggestions } from '@/lib/use-place-suggestions'
import m from '@/messages/setup'

export type PlaceSearchMiss = 'none' | 'error'

interface Props {
  /** The text field's id, for an outside `<label htmlFor>`. */
  id?: string
  /** The accessible name when there is no visible label. */
  ariaLabel?: string
  placeholder: string
  value: string
  /** Called as the text changes; another lookup still running no longer counts. */
  onValueChange: (value: string) => void
  /** The place the text was picked for, if any: "Go" takes it, not another of its name. */
  chosen?: Location | null
  /** Called when "Go" or Enter asks for the text; another lookup no longer counts. */
  onSearch: () => void
  /** Called with the chosen place; its coordinates are already rounded. */
  onSelect: (location: Location) => void
  /** Called when "Go" finds nothing ('none') or the search fails ('error'). */
  onMiss: (reason: PlaceSearchMiss) => void
  /** Another lookup is running (such as "Use my location"): a search before it no longer counts. */
  busy?: boolean
  /** `sm` for the compact header panel. */
  size?: 'md' | 'sm'
  /** The suggestions push down what follows instead of covering it: for a menu that scrolls,
      which would cut a floating list off. */
  inline?: boolean
  autoFocus?: boolean
  /** A button beside "Go", such as a way out, which the suggestions never cover or move. On
      the narrowest phones, and with enlarged text, both stand below the field. */
  children?: ReactNode
}

/** The list, or a message in its place. */
const BOX =
  'pointer-events-auto overflow-hidden rounded-[12px] border-[0.5px] border-line-strong bg-surface-card'

export default function PlaceSearch({
  id,
  ariaLabel,
  placeholder,
  value,
  onValueChange,
  chosen = null,
  onSearch,
  onSelect,
  onMiss,
  busy = false,
  size = 'md',
  inline = false,
  autoFocus = false,
  children,
}: Props) {
  const baseId = useId()
  const inputId = id ?? `${baseId}-input`
  const listId = `${baseId}-list`
  const optionId = (index: number) => `${baseId}-option-${index}`

  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(-1)
  const { status, suggestions } = usePlaceSuggestions(value)
  const search = useLookup<PlaceSuggestion[]>({
    onAnswer: ([best]) => {
      setOpen(false)
      if (best) onSelect(best.location)
      else onMiss('none')
    },
    onError: () => {
      setOpen(false)
      onMiss('error')
    },
  })
  if (busy && search.waiting) search.drop()

  const showList = open && suggestions.length > 0
  const message = !open
    ? null
    : status === 'done' && suggestions.length === 0
      ? m.noPlacesMatch(value.trim())
      : status === 'error'
        ? m.suggestionsUnavailable
        : status === 'loading' && suggestions.length === 0
          ? m.searching
          : null
  const activeIndex = showList && active < suggestions.length ? active : -1
  // Screen readers hear how many places the list offers and that "Go" is searching, which
  // its button shows; the messages above are visible text inside a live region of their own.
  const announcement = search.waiting
    ? m.searching
    : showList && status === 'done'
      ? m.suggestionCount(suggestions.length)
      : ''

  const room = useRef<HTMLDivElement>(null)
  const keepRoom = status !== 'idle' && (open || !inline)
  useLayoutEffect(() => {
    const box = room.current
    if (box) box.style.minHeight = keepRoom ? `${box.offsetHeight}px` : ''
  })

  function choose(suggestion: PlaceSuggestion) {
    setOpen(false)
    setActive(-1)
    search.drop()
    onValueChange(suggestion.location.city)
    onSelect(suggestion.location)
  }

  function submit() {
    const query = value.trim()
    if (!query) return
    if (!inline) setOpen(false)
    setActive(-1)
    onSearch()
    if (chosen) onSelect(chosen)
    // The same search the suggestions use, so it is usually answered from the cache, and
    // asking twice sends it once.
    else search.start(signal => searchPlaces(query, { signal }))
  }

  function onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    switch (event.key) {
      case 'ArrowDown':
      case 'ArrowUp': {
        event.preventDefault()
        if (suggestions.length === 0) {
          setOpen(true)
          return
        }
        const last = suggestions.length - 1
        const down = event.key === 'ArrowDown'
        const next = down
          ? activeIndex >= last
            ? 0
            : activeIndex + 1
          : activeIndex <= 0
            ? last
            : activeIndex - 1
        // Drawn at once, as the key may have opened the list: in a short window it hangs
        // below what is in view.
        flushSync(() => {
          setOpen(true)
          setActive(next)
        })
        document.getElementById(optionId(next))?.scrollIntoView({ block: 'nearest' })
        return
      }
      case 'Enter': {
        event.preventDefault()
        // Holding the key down asks once.
        if (event.repeat) return
        const highlighted = activeIndex >= 0 ? suggestions[activeIndex] : undefined
        if (highlighted) choose(highlighted)
        else submit()
        return
      }
      case 'Escape':
        // Close the list first; a second Escape belongs to whatever holds the field.
        if (open && (showList || message)) {
          event.preventDefault()
          event.stopPropagation()
          setOpen(false)
          setActive(-1)
        }
        return
      case 'Tab':
        setOpen(false)
        return
    }
  }

  const small = size === 'sm'
  const box = clsx(BOX, inline ? 'mt-1' : 'shadow-[0_8px_24px_rgba(0,0,0,0.15)]')

  return (
    <div className="relative">
      <div
        className={clsx(
          'flex items-center',
          small ? 'gap-1.5' : 'gap-2',
          children && 'max-[22rem]:flex-wrap',
        )}
      >
        <input
          id={inputId}
          type="text"
          role="combobox"
          aria-label={ariaLabel}
          aria-autocomplete="list"
          aria-expanded={showList}
          aria-controls={listId}
          aria-activedescendant={activeIndex >= 0 ? optionId(activeIndex) : undefined}
          // The suggestions replace the browser's own autofill list.
          autoComplete="off"
          autoCapitalize="words"
          spellCheck={false}
          enterKeyHint="search"
          placeholder={placeholder}
          value={value}
          autoFocus={autoFocus}
          onChange={event => {
            search.drop()
            onValueChange(event.target.value)
            setOpen(true)
            setActive(-1)
          }}
          onFocus={() => setOpen(true)}
          onBlur={() => {
            if (!inline) setOpen(false)
          }}
          onKeyDown={onKeyDown}
          className={clsx(
            'min-w-0 flex-1',
            small && 'px-2.5 py-[7px] text-13',
            children && 'max-[22rem]:basis-full',
          )}
        />
        <button
          type="button"
          className={clsx('btn shrink-0', small ? 'px-3 py-[7px] text-13' : 'self-stretch px-4')}
          onClick={submit}
        >
          {/* On the button and not in a box below the field, which would cover what is there
              for as long as the search takes. */}
          {search.waiting ? m.searching : m.go}
        </button>
        {children}
      </div>

      <div
        ref={room}
        className={
          inline
            ? 'flow-root'
            : 'pointer-events-none absolute inset-x-0 top-[calc(100%+4px)] z-[110]'
        }
      >
        <div className={clsx(box, !showList && 'hidden')}>
          <ul
            id={listId}
            role="listbox"
            aria-label={m.suggestedPlaces}
            aria-busy={status === 'loading'}
            className="m-0 list-none p-1"
          >
            {suggestions.map((suggestion, index) => (
              <li
                key={optionId(index)}
                id={optionId(index)}
                role="option"
                aria-selected={index === activeIndex}
                // Keep focus in the field, so the list stays open and the pick lands.
                onMouseDown={event => event.preventDefault()}
                onClick={() => choose(suggestion)}
                onMouseMove={() => {
                  if (index !== activeIndex) setActive(index)
                }}
                className={clsx(
                  'flex cursor-pointer flex-col rounded-[8px]',
                  small ? 'px-2.5 py-1.5' : 'px-3 py-2',
                  index === activeIndex && 'bg-accent-soft',
                )}
              >
                <span
                  className={clsx('truncate font-semibold text-ink', small ? 'text-13' : 'text-14')}
                >
                  {suggestion.location.city}
                </span>
                {suggestion.detail && (
                  <span className={clsx('truncate text-ink-3', small ? 'text-11' : 'text-12')}>
                    {suggestion.detail}
                  </span>
                )}
              </li>
            ))}
          </ul>
        </div>

        <div role="status">
          {!showList && message && (
            <p
              className={clsx(
                box,
                'm-0 text-ink-2',
                small ? 'px-3 py-2 text-12' : 'px-3.5 py-2.5 text-13',
              )}
            >
              {message}
            </p>
          )}
        </div>
      </div>
      <span role="status" className="sr-only">
        {announcement}
      </span>
    </div>
  )
}
