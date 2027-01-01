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
    !timer.locked &&
    active &&
    [...timer.options.keys()].some((id) => id !== data.timer?.activity.taskId)
  const canStartActivity =
    !timer.locked && active && data.catalog.some((a) => a.id !== data.activityTimer?.activity.id)
  return (
    <>
      {active ? <Hero {...timer} active={active} /> : <TaskPicker data={data} {...timer} />}
      {(progress || canSwitch || canStartActivity) && (
        <div className="heading mt-3 flex-wrap">
          {progress && <span role="status">{progress}</span>}
          <div className="ml-auto flex gap-4 flex-wrap">
            {canStartActivity && (
              <button className="link" onClick={() => timer.select('activity')}>
                {timer.pickerLabels.activity}
              </button>
            )}
            {canSwitch && (
              <button className="link" onClick={() => timer.select('task')}>
                {timer.pickerLabels.task}
              </button>
            )}
          </div>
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
