import { CloudOff, RotateCw } from 'lucide-react'
import { SHADE_FROM_UV } from '@solara/core/protection'
import { spfAdvice, sunGearText, reapplyRule } from '@solara/core/sunscreen'
import app from '@/messages/app'
import m from '@/messages/setup'

/**
 * The dashboard when no forecast has loaded and the last request failed (REVIEW8 QA L5):
 * says so in place of the empty page, and that Solara keeps trying by itself
 * (lib/forecast-store.ts), with a button to try now. Offline there is nothing to try, and
 * the notice above says when the forecast loads (ForecastNotice). With no UV to judge by,
 * the advice is the one for a very high UV, the same for every skin type.
 */
export default function ForecastUnavailable({
  message,
  onRetry,
}: {
  /** Why, from the last request; null offline, where none is made. */
  message: string | null
  onRetry: () => void
}) {
  const { spf } = spfAdvice(SHADE_FROM_UV, 'fair')
  const advice = [
    spf === null ? null : m.noForecastSpf(spf),
    sunGearText(SHADE_FROM_UV),
    reapplyRule(),
  ].filter((line): line is string => line !== null)
  return (
    <div
      className="card flex flex-col items-center px-6 py-10 text-center"
      data-testid="forecast-unavailable"
    >
      <CloudOff size={36} strokeWidth={1.75} className="mb-3 text-ink-3" aria-hidden="true" />
      <h2 className="mb-1.5 text-[18px] font-[650] text-ink">{m.noForecastYet}</h2>
      {message && (
        <>
          <p role="alert" className="mb-5 max-w-[340px] text-[14px] leading-normal text-ink-2">
            {message}
          </p>
          <button type="button" className="btn btn-primary" onClick={onRetry}>
            <RotateCw size={15} aria-hidden="true" /> {m.tryAgainNow}
          </button>
        </>
      )}
      <div
        className="mt-6 max-w-[400px] border-t-[0.5px] border-line-strong pt-5 text-left text-[13px] leading-normal text-ink-2"
        data-testid="no-forecast-advice"
      >
        <p className="font-semibold text-ink">{m.noForecastProtect}</p>
        <ul className="m-0 mt-1.5 list-disc space-y-1 pl-[18px]">
          {advice.map(line => (
            <li key={line}>{line}</li>
          ))}
        </ul>
        <p className="mt-2 text-[12px] text-ink-3">
          {m.skinNotMedical} {app.healthQualifier}
        </p>
      </div>
    </div>
  )
}
