import {
  blocked,
  sameActivity,
  timeProgress,
  type Journal,
  type Entry,
  type Template,
} from '@/entities/journal'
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
  const { active, step } = timer
  const progress = step
    ? timeProgress(step.current, Math.floor(step.elapsedMs / 1000))
    : active && timeProgress(active, timer.seconds)
  const canSwitch =
    !timer.locked &&
    active &&
    (data.pausedTimers.length > 0 ||
      data.catalog.some((a) => !sameActivity(a, active)) ||
      data.tasks.some((t) => t.id !== active.taskId && !blocked(data, t)))
  const editing = useEditing()
  const cards = recommendations(data, new Date())
  return (
    <>
      <Hero cards={cards} pausedTimers={data.pausedTimers} {...timer} />
      {(progress || canSwitch) && (
        <div className="heading mt-3 flex-wrap">
          {progress && <span role="status">{progress}</span>}
          {canSwitch && (
            <button className="link ml-auto" onClick={() => timer.select(true)}>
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
