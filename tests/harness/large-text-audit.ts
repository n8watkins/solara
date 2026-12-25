// Finds what enlarged text breaks on a page. Runs in the browser (page.evaluate), so it
// uses nothing from outside the function.

/**
 * Lists the layout faults inside `root`: sideways scrolling, text that is cut off, spills
 * out of its box or lies over other text, and controls that are off screen, too small to
 * press or on top of each other.
 */
export function auditLargeText(root: Element): string[] {
  type Box = { left: number; top: number; right: number; bottom: number }
  const faults: string[] = []
  const add = (fault: string) => {
    if (!faults.includes(fault)) faults.push(fault)
  }
  const screen: Box = { left: 0, top: 0, right: innerWidth, bottom: Infinity }
  const say = (el: Element) =>
    `"${(el.getAttribute('aria-label') ?? el.textContent ?? '').trim().replace(/\s+/g, ' ').slice(0, 50)}" <${el.tagName.toLowerCase()}>`
  const cut = (a: Box, b: Box): Box => ({
    left: Math.max(a.left, b.left),
    top: Math.max(a.top, b.top),
    right: Math.min(a.right, b.right),
    bottom: Math.min(a.bottom, b.bottom),
  })
  const overlap = (a: Box, b: Box) => {
    const c = cut(a, b)
    return Math.min(c.right - c.left, c.bottom - c.top)
  }
  const outside = (a: Box, b: Box) =>
    Math.max(b.left - a.left, a.right - b.right, b.top - a.top, a.bottom - b.bottom)
  const shown = (el: Element) => {
    if (!el.checkVisibility({ opacityProperty: true, visibilityProperty: true })) return false
    // Text for screen readers only (`sr-only`), on the element or around it.
    for (let up: Element | null = el; up && up !== root; up = up.parentElement) {
      if (getComputedStyle(up).clipPath === 'inset(50%)') return false
    }
    return true
  }
  const scrolls = (value: string) => value === 'auto' || value === 'scroll'

  /**
   * The part of `box` that shows, or null when it is scrolled out of view. Reports content
   * that a box without scrolling cuts off.
   */
  function visible(el: Element, box: Box, what: string): Box | null {
    let part = box
    for (let up = el.parentElement; up && up !== document.documentElement; up = up.parentElement) {
      const style = getComputedStyle(up)
      const x = style.overflowX !== 'visible'
      const y = style.overflowY !== 'visible'
      if ((x || y) && up !== document.body) {
        const r = up.getBoundingClientRect()
        const lost = {
          x: scrolls(style.overflowX) ? 0 : Math.max(r.left - part.left, part.right - r.right),
          y: scrolls(style.overflowY) ? 0 : Math.max(r.top - part.top, part.bottom - r.bottom),
        }
        if ((x && lost.x > 1.5) || (y && lost.y > 3)) add(`cut off: ${what}`)
        part = cut(part, {
          left: x ? r.left : -Infinity,
          right: x ? r.right : Infinity,
          top: y ? r.top : -Infinity,
          bottom: y ? r.bottom : Infinity,
        })
        if (part.right - part.left < 2 || part.bottom - part.top < 2) return null
      }
      if (style.position === 'fixed') break
    }
    return part
  }

  const page = document.documentElement
  // From the top, so that nothing counts as off screen or under the sticky header.
  page.scrollTo({ top: 0, behavior: 'instant' })
  if (page.scrollWidth > innerWidth)
    add(`the page scrolls sideways: ${page.scrollWidth} of ${innerWidth} px`)
  for (const el of [root, ...root.querySelectorAll('*')]) {
    const style = getComputedStyle(el)
    // The calendar's grid scrolls both ways on purpose; the hour strip only sideways.
    if (
      scrolls(style.overflowX) &&
      scrolls(style.overflowY) &&
      el.scrollWidth > el.clientWidth + 1 &&
      !el.closest('[data-testid="calendar-grid"], [data-sideways]') &&
      shown(el)
    )
      add(`scrolls sideways: ${say(el)}, ${el.scrollWidth} of ${el.clientWidth} px`)
    if (style.position === 'fixed' && shown(el) && el !== root) {
      const r = el.getBoundingClientRect()
      if (r.top < -1 || r.bottom > innerHeight + 1) add(`taller than the screen: ${say(el)}`)
    }
  }

  // Text, one entry for each line of each piece of text.
  const lines: { el: Element; node: Node; box: Box; text: string }[] = []
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT)
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const el = node.parentElement!
    const text = node.textContent!.trim().replace(/\s+/g, ' ')
    if (!text || el.closest('option, script, style, title') || !shown(el)) continue
    const what = `"${text.slice(0, 50)}"`
    const range = document.createRange()
    range.selectNodeContents(node)
    for (const r of range.getClientRects()) {
      if (r.width < 1) continue
      // A line's box is taller than its letters.
      const slack = r.height * 0.2
      const letters = {
        left: r.left,
        right: r.right,
        top: r.top + slack,
        bottom: r.bottom - slack,
      }
      const box = visible(el, letters, what)
      if (!box) continue
      if (outside(box, screen) > 1) add(`off screen: ${what}`)
      // The nearest box a person can see around the text.
      for (let up: Element | null = el; up && up !== root; up = up.parentElement) {
        const style = getComputedStyle(up)
        if (style.display === 'inline') continue
        const drawn =
          parseFloat(style.borderLeftWidth) > 0 || !/^rgba\(.*, 0\)$/.test(style.backgroundColor)
        if (!drawn) continue
        if (outside(letters, up.getBoundingClientRect()) > 1.5)
          add(`spills out of its box: ${what}`)
        break
      }
      lines.push({ el, node, box, text: what })
    }
    // A word split over two lines reads as two words ("Runnin" / "g"). One that takes most
    // of the screen, or an address, has no other way.
    for (const word of node.textContent!.matchAll(/[\p{L}\p{N}.:]+/gu)) {
      if (/\p{L}\.\p{L}/u.test(word[0])) continue
      range.setStart(node, word.index)
      range.setEnd(node, word.index + word[0].length)
      const parts = [...range.getClientRects()]
      const width = parts.reduce((sum, r) => sum + r.width, 0)
      if (width < innerWidth * 0.55 && new Set(parts.map(r => Math.round(r.top))).size > 1)
        add(`broken word: ${word[0]} in ${what}`)
    }
  }
  for (let i = 0; i < lines.length; i++)
    for (let j = i + 1; j < lines.length; j++) {
      const [a, b] = [lines[i]!, lines[j]!]
      if (a.node !== b.node && overlap(a.box, b.box) > 2) add(`overlap: ${a.text} and ${b.text}`)
    }

  // Controls
  const controls: { el: Element; box: Box }[] = []
  for (const el of root.querySelectorAll(
    'button, a[href], input, select, textarea, summary, [role="menuitem"], [role="tab"]',
  )) {
    if (!shown(el)) continue
    const r = el.getBoundingClientRect()
    const box = visible(el, r, say(el))
    if (!box) continue
    if (outside(box, screen) > 1) add(`off screen: ${say(el)}`)
    const inline = getComputedStyle(el).display === 'inline'
    if (!inline && !el.matches('input[type="checkbox"], input[type="radio"], input[type="range"]'))
      if (r.width < 24 || r.height < 24)
        add(`too small to press: ${say(el)}, ${Math.round(r.width)} by ${Math.round(r.height)} px`)
    if (!inline) controls.push({ el, box })
  }
  for (let i = 0; i < controls.length; i++)
    for (let j = i + 1; j < controls.length; j++) {
      const [a, b] = [controls[i]!, controls[j]!]
      if (!a.el.contains(b.el) && !b.el.contains(a.el) && overlap(a.box, b.box) > 2)
        add(`overlap: ${say(a.el)} and ${say(b.el)}`)
    }
  return faults
}
