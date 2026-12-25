import m from '@/messages/dashboard'
/** The Activities section with nothing to show: a prompt to add the first activity. */
export default function ActivityEmptyState({ onAdd }: { onAdd: () => void }) {
  return (
    <div className="card px-6 py-11 text-center">
      <p className="mb-2.5 text-30">🏃</p>
      <p className="mb-[7px] text-16 font-[650] text-ink">{m.noActivitiesTitle}</p>
      <p className="mb-5 text-14 leading-[1.55] text-ink-3">{m.noActivitiesBody}</p>
      <button className="btn btn-primary rounded-xl px-6 py-2.5 text-14" onClick={onAdd}>
        {m.addActivity}
      </button>
    </div>
  )
}
