import { blocked, type Journal, type Entry, type Template } from '@/entities/journal'
import { Hero, StateCards, Timeline, Breakdown } from '@/widgets/dashboard'
import { recommendations, Preferences } from '@/features/recommendations'
import { type useTimer } from '@/widgets/session'
import { DayStrip } from '@/widgets/day'
import { useEditing } from '@/shared/lib/editing'
export function Today({
  data,
  entries,
  timer,
  edit,
  open,
  run,
}: {
  data: Journal
  entries: Entry[]
  timer: ReturnType<typeof useTimer>
  edit: (e: Entry) => void
  open: (title: string) => void
  run: (t: Template) => void
}) {
  const { active } = timer
  const editing = useEditing()
  const cards = recommendations(data, new Date())
  return (
    <>
      <DayStrip
        data={data}
        busy={!!active}
        open={() => open(data.days.at(-1)?.end === '' ? 'Завершить день' : 'Начать день')}
      />
      <Hero cards={cards} {...timer} />
      {active && (
        <div className="heading mt-3">
          <span role="status">
            {timer.over ? 'Время вышло · сверх плана ' : 'До цели '}
            {Math.floor(Math.abs(active.minutes * 60 - timer.seconds) / 60)}:
            {String(Math.abs(active.minutes * 60 - timer.seconds) % 60).padStart(2, '0')}
          </span>
          {(data.catalog.length > 0 ||
            data.tasks.some((t) => t.id !== active.taskId && !blocked(data, t))) && (
            <button className="link" onClick={() => timer.select(true)}>
              Сменить занятие
            </button>
          )}
        </div>
      )}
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
