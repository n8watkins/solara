import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

// Text follows the font size a person sets in their browser or phone, so its size is in
// rem: `text-13` and its siblings (app/globals.css) or `text-[0.78125rem]`, never px. A
// line height in px would keep its height while the letters in it grow.

const PX_TEXT = [
  // Tailwind: text-[13px], leading-[13px], and leading-4, which is 4 times --spacing (4px)
  /\b(?:text|leading)-\[(?:length:)?[^\]\s]*\dpx[^\]\s]*\]/g,
  /\bleading-\d+(?:\.\d+)?(?![\w.])/g,
  // CSS, and Tailwind's [font-size:13px]
  /(?<![\w-])(?:font-size|line-height):[^;\]]*\dpx/g,
  // Styles and SVG attributes in script, where a bare number is px too
  /\b(?:fontSize|lineHeight)(?:=|:\s*)["'{]*(?:[^"'}\s,;]*\dpx|\d+(?:\.\d+)?(?=["'}\s,]))/g,
]

/** Sizes in px in `source`. A size that names rem as well, as a clamp does, follows it. */
function pxText(source: string): string[] {
  return PX_TEXT.flatMap(pattern => source.match(pattern) ?? []).filter(
    size => !size.includes('rem') && !/^lineHeight\W+[\d.]+$/.test(size),
  )
}

function sources(dir: string): string[] {
  return readdirSync(dir, { recursive: true, encoding: 'utf8' })
    .filter(file => /\.(?:css|tsx?)$/.test(file) && !/\.test\.tsx?$/.test(file))
    .map(file => join(dir, file))
}

describe('text sizes', () => {
  it('are in rem everywhere, so text follows the font size a person sets', () => {
    const files = ['app', 'components', 'hooks', 'lib'].flatMap(sources)
    expect(files.length).toBeGreaterThan(200)
    const found = files.flatMap(file =>
      pxText(readFileSync(file, 'utf8')).map(size => `${file}: ${size}`),
    )
    expect(found, 'use a rem size such as text-13').toEqual([])
  })

  it.each([
    'className="text-[13px] font-bold"',
    'className="max-sm:text-[length:clamp(9px,2vw,11px)]"',
    'className="leading-[18px]"',
    'className="leading-4 font-bold"',
    'className="[font-size:13px]"',
    '.badge { font-size: 11px; }',
    '.badge { line-height: 16px; }',
    '<text fontSize="10.5">',
    '<p style={{ fontSize: 13 }}>',
    "<p style={{ fontSize: '13px' }}>",
    "<p style={{ lineHeight: '18px' }}>",
  ])('refuses %s', source => {
    expect(pxText(source)).toHaveLength(1)
  })

  it.each([
    'className="text-13 leading-[1.45] text-[0.65625rem] text-ink"',
    'className="text-[clamp(min(1.75rem,12vw),6vw,2.625rem)]"',
    'className="p-[13px] max-w-[45rem]"',
    '<text fontSize="min(0.65625rem, 12px)">',
    '<p style={{ lineHeight: 1.4 }}>',
    '.badge { font-size: 0.6875rem; line-height: 1.2; padding: 2px; }',
  ])('accepts %s', source => {
    expect(pxText(source)).toEqual([])
  })
})
