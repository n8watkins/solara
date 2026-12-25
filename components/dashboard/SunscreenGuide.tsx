import { ChevronDown } from 'lucide-react'
import type { SkinType } from '@solara/core/recommendation'
import {
  BODY_AREAS,
  reapplyRule,
  teaspoonRule,
  sunscreenAmount,
  sunscreenAmountText,
} from '@solara/core/sunscreen'
import { guideToday, type GuideHour } from '@/lib/sunscreen-guide'
import activities from '@/messages/activities'
import m from '@/messages/dashboard'
import app from '@/messages/app'

/**
 * "How much sunscreen?": today's SPF for the skin type, what else to wear at today's UV,
 * the teaspoon rule and when to reapply (packages/core/src/sunscreen.ts, docs/SUNSCREEN.md). Closed until asked for,
 * so the timer card stays compact.
 */
export default function SunscreenGuide({
  today,
  skinType,
  onTint = false,
}: {
  /** Today's forecast hours; the SPF line is left out without them. */
  today?: readonly GuideHour[]
  skinType?: SkinType
  /** On the due card's accent tint, where the plain accent is too faint for small text. */
  onTint?: boolean
}) {
  const lines = [
    ...(today && skinType ? guideToday(today, skinType) : []),
    teaspoonRule(),
    `${sunscreenAmountText(sunscreenAmount(BODY_AREAS))}.`,
    reapplyRule(),
  ]

  return (
    <details className="group text-[12px] leading-[1.45] text-ink-2">
      <summary
        className={`inline-flex cursor-pointer list-none items-center gap-1 rounded-md font-semibold [&::-webkit-details-marker]:hidden ${onTint ? 'text-accent-hover' : 'text-accent'}`}
      >
        {m.howMuchSunscreen}
        <ChevronDown
          size={14}
          aria-hidden="true"
          className="transition-transform duration-150 group-open:rotate-180"
        />
      </summary>
      <ul className="m-0 mt-1.5 list-disc space-y-1 pl-[18px]">
        {lines.map(line => (
          <li key={line}>{line}</li>
        ))}
      </ul>
      <p className="mt-1.5 text-ink-3">
        {activities.sunscreenNotMedical} {app.healthQualifier}
      </p>
    </details>
  )
}
