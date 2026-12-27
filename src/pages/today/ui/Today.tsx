import { blocked, sameActivity, type Journal, type Entry, type Template } from '@/entities/journal'
import { Hero, StateCards, Timeline, Breakdown } from '@/widgets/dashboard'
import { recommendations, Preferences } from '@/features/recommendations'
import { Unfinished, type useTimer } from '@/widgets/session'
import { useEditing } from '@/shared/lib/editing'
export function Today({
  data,
  entries,
  timer,
  edit,
  run,
}: {
  data: Journal
  entries: Entry[]
  timer: ReturnType<typeof useTimer>
  edit: (e: Entry) => void
  run: (t: Template) => void
}) {
  const { active } = timer
  const editing = useEditing()
  const cards = recommendations(data, new Date())
  return (
    <>
      <Hero cards={cards} pausedTimers={data.pausedTimers} {...timer} />
      {active && (
        <div className="heading mt-3">
          <span role="status">
            {timer.over ? 'Время вышло · сверх плана ' : 'До цели '}
            {Math.floor(Math.abs(active.minutes * 60 - timer.seconds) / 60)}:
            {String(Math.abs(active.minutes * 60 - timer.seconds) % 60).padStart(2, '0')}
          </span>
          {(data.pausedTimers.length > 0 ||
            data.catalog.some((a) => !sameActivity(a, active)) ||
            data.tasks.some((t) => t.id !== active.taskId && !blocked(data, t))) && (
            <button className="link" onClick={() => timer.select(true)}>
              Сменить занятие
            </button>
          )}
        </div>
      )}
      <Unfinished data={data} timer={timer} />
      {editing && !active && cards.length > 0 && (
        <div className="mt-4">
          <Preferences data={data} />
        </div>
      )}
      <StateCards data={data} run={run} />
      <div className="columns">
        <Timeline entries={entries} edit={edit} preview />
        <Breakdown entries={entries} />
      </div>
    </>
  )
}
