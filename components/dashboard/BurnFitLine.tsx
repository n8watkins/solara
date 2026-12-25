import { ShieldAlert, ShieldCheck, TriangleAlert } from 'lucide-react'
import type { BurnFit, TimeFit } from '@solara/core/sun-safety'
import { burnFitText } from '@solara/core/sunscreen'
import { useUnits } from '@/lib/use-units'
import { timeRange } from '@/lib/time'

const LOOK = {
  fits: { Icon: ShieldCheck, text: 'text-ink-2', icon: 'text-success' },
  sunscreen: { Icon: ShieldAlert, text: 'text-notice-ink', icon: '' },
  'too-long': { Icon: TriangleAlert, text: 'text-notice-ink', icon: '' },
} as const

interface Span {
  from: number
  to: number
}

/**
 * Whether a planned activity fits the burn time, and what makes it fit (ROADMAP item 56,
 * burnFit in @solara/core/sun-safety): the activity card's recommended slot (or the card
 * itself) and the hero. `move` is where an activity too long even with sunscreen fits;
 * `time` is the time judged, said first where nothing beside the line names it.
 */
export default function BurnFitLine({
  fit,
  move = null,
  time = null,
  className = '',
}: {
  fit: BurnFit
  move?: Span | null
  time?: Span | null
  className?: string
}) {
  const fmt = useUnits()
  const { Icon, text, icon } = LOOK[fit.verdict]
  const range = (span: Span) => timeRange(fmt.time(span.from), fmt.time(span.to))
  const words = `${time ? `${range(time)} · ` : ''}${burnFitText(fit, move && range(move))}`
  return (
    <p
      data-testid="burn-fit"
      data-verdict={fit.verdict}
      className={`flex items-start gap-1.5 text-12 leading-[1.4] font-medium ${text} ${className}`}
    >
      <Icon size={14} aria-hidden="true" className={`mt-px shrink-0 ${icon}`} />
      {/* A time range ("5pm–5:45pm", or "5 p.m. – 5:45 p.m." with no-break spaces) never
          breaks at its dash. */}
      <span className="min-w-0">
        {words.split(/([^ ]+–[^ ]+)/).map((part, i) =>
          i % 2 ? (
            <span key={i} className="whitespace-nowrap">
              {part}
            </span>
          ) : (
            part
          ),
        )}
      </span>
    </p>
  )
}

/**
 * That line only when the activity is too long at a time, even with sunscreen: for the
 * places that name a time without judging it otherwise (Plan ahead, the next slot once
 * today's have passed, a window's calendar button, "Change time").
 */
export function TooLongLine({
  at,
  time,
  className,
}: {
  at: TimeFit | null | undefined
  time?: Span
  className?: string
}) {
  if (at?.fit.verdict !== 'too-long') return null
  return <BurnFitLine fit={at.fit} move={at.fitMove} time={time} className={className} />
}
