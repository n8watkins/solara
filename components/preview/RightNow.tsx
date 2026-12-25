import { ChevronDown, CloudOff, Moon } from 'lucide-react'
import type { ReactNode } from 'react'
import { rightNowView, type RightNowInput } from '@/lib/right-now'
import { formatUV, uvBand, uvLabel } from '@/lib/weather'
import { skinTypeSkin } from '@solara/core/skin'
import Tooltip from '../Tooltip'
import { UV_BG } from '../dashboard/uv-classes'
import dashboard from '@/messages/dashboard'

export interface RightNowProps extends RightNowInput {
  /** Opens the skin type setting; absent where Settings is elsewhere. */
  onEditSkin?: () => void
  /** What the briefing below is about ("Today at a glance"). */
  moreHeading: string
  /** The rest of the briefing, folded. */
  children: ReactNode
}

/**
 * The dashboard's first card: whether it is fine to go out now, what protection to use and
 * how long unprotected skin has, in one headline and at most two lines. The rest of the
 * day's briefing is folded under it.
 */
export default function RightNow({ onEditSkin, moreHeading, children, ...input }: RightNowProps) {
  const view = rightNowView(input)
  const { uv } = view
  const skin = skinTypeSkin(input.skinType)
  const Icon = view.state === 'night' ? Moon : CloudOff
  return (
    <section
      className="card pb-1.5"
      aria-labelledby="right-now-heading"
      data-testid="right-now"
      data-state={view.state}
    >
      <div className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-4 gap-y-3 sm:gap-x-5 sm:gap-y-1.5">
        {uv ? (
          <p
            className={`flex min-w-[5.25rem] flex-col items-center rounded-xl p-2.5 text-center text-uv-ink sm:row-span-2 sm:min-w-[6.5rem] sm:py-4 ${UV_BG[uvBand(uv.value)]}`}
            data-testid="right-now-uv"
          >
            <span className="text-[0.75rem] leading-tight font-medium">{uv.label} </span>
            <span className="text-[2rem] leading-[1.15] font-bold">{formatUV(uv.value)} </span>
            <span className="text-[0.8125rem] leading-tight font-semibold">
              {uvLabel(uv.value)}
            </span>
          </p>
        ) : (
          <span className="flex size-14 items-center justify-center rounded-xl bg-surface-metric text-ink-2 sm:row-span-2">
            <Icon size={28} strokeWidth={1.75} aria-hidden="true" />
          </span>
        )}
        <h2
          id="right-now-heading"
          className="text-[1.375rem] leading-[1.2] font-bold text-balance text-ink sm:self-end sm:text-[1.625rem]"
        >
          {view.headline}
        </h2>
        <div className="col-span-2 flex max-w-[68ch] flex-col gap-1.5 text-[0.9375rem] leading-[1.45] sm:col-span-1 sm:col-start-2 sm:self-start">
          {view.protection && <p className="font-medium text-ink">{view.protection}</p>}
          {view.time && (
            <p className="text-ink-2">
              {view.time}
              {uv && (
                <>
                  {onEditSkin && (
                    <>
                      {' '}
                      {/* The larger tap area lies outside the text, which keeps its line. */}
                      <button
                        type="button"
                        onClick={onEditSkin}
                        aria-label={dashboard.editSkinType}
                        className="relative font-semibold text-accent underline-offset-2 before:absolute before:-inset-x-2 before:-inset-y-3 hover:underline"
                      >
                        {dashboard.edit}
                      </button>
                    </>
                  )}{' '}
                  <Tooltip
                    text={dashboard.burnHelp(
                      input.person ? dashboard.burnWhoseGroup(input.person, skin) : skin,
                    )}
                  >
                    <></>
                  </Tooltip>
                </>
              )}
            </p>
          )}
        </div>
      </div>
      <details className="group mt-3 border-t-[0.5px] border-line-strong">
        <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-2 rounded-lg text-[0.875rem] font-semibold text-ink-2 [&::-webkit-details-marker]:hidden">
          {moreHeading}
          <ChevronDown
            size={18}
            aria-hidden="true"
            className="shrink-0 text-ink-3 transition-transform group-open:rotate-180"
          />
        </summary>
        <div className="pb-2.5">{children}</div>
      </details>
    </section>
  )
}
