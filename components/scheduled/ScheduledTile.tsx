import type { ReactNode } from 'react'
import clsx from 'clsx'

/**
 * An activity's icon on its color, with the green check that marks it as scheduled.
 * `small` is the list row size.
 */
export default function ScheduledTile({
  color,
  small,
  children,
}: {
  color: string
  small?: boolean
  children: ReactNode
}) {
  return (
    <span
      aria-hidden="true"
      className={clsx(
        'relative grid shrink-0 place-items-center rounded-[10px]',
        small ? 'size-[2rem] text-16' : 'size-[2.25rem] text-18',
      )}
      style={{ background: color }}
    >
      {children}
      <span className="absolute -right-1 -bottom-1 grid size-[1rem] place-items-center rounded-full bg-[#047857] text-10 leading-none font-extrabold text-white shadow-[0_0_0_2px_var(--bg-card)]">
        ✓
      </span>
    </span>
  )
}
