import { timeProgress, type Journal, type Entry, type Template } from '@/entities/journal'
import { Hero, StateCards, Timeline, Breakdown } from '@/widgets/dashboard'
import { TaskPicker, Unfinished, type useTimer } from '@/widgets/session'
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
    !timer.locked && active && [...timer.options.keys()].some((id) => id !== active.taskId)
  return (
    <>
      {active ? <Hero {...timer} active={active} /> : <TaskPicker data={data} {...timer} />}
      {(progress || canSwitch) && (
        <div className="heading mt-3 flex-wrap">
          {progress && <span role="status">{progress}</span>}
          {canSwitch && (
            <button className="link ml-auto" onClick={() => timer.select(true)}>
              Сменить задачу
            </button>
          )}
        </div>
      )}
      <Unfinished data={data} timer={timer} />
      <StateCards data={data} run={run} />
      <div className="columns">
        <Timeline entries={entries} edit={edit} preview />
        <Breakdown entries={entries} />
      </div>
    </>
  )
}
