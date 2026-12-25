import StaticText from './StaticText'
import * as staticText from '@/messages/static'
import m from '@/messages/app'

/** Shown while the signed-in account loads (and in the app page's static HTML). */
export function AccountLoading() {
  return (
    <div className="flex min-h-screen items-center justify-center">
      <div className="text-center">
        <div className="mb-3 text-40">☀️</div>
        <p className="text-14 text-ink-3">
          <StaticText text={staticText.loading} />
        </p>
      </div>
    </div>
  )
}

/** Shown when the account could not be loaded or created; nothing was changed. */
export function AccountLoadError({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div className="flex min-h-screen items-center justify-center p-6">
      <div className="card w-full max-w-[27.5rem] text-center">
        <div className="mb-3 text-[2.25rem]">☁️</div>
        <h1 className="mb-2 text-20 font-[650] text-ink">{m.accountLoadErrorTitle}</h1>
        <p role="alert" className="mb-[18px] text-14 leading-normal text-ink-2">
          {message}
        </p>
        <button className="btn btn-primary" onClick={onRetry}>
          {m.tryAgain}
        </button>
      </div>
    </div>
  )
}
