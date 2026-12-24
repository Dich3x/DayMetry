import { demo, type Journal, picks, type Entry } from '@/entities/journal'
import { Hero, StateCards, Timeline, Breakdown } from '@/widgets/dashboard'
import { recommendations, Preferences } from '@/features/recommendations'
import { type useTimer } from '@/widgets/session'
import { DayStrip } from '@/widgets/day'
export function Today({
  data,
  entries,
  timer,
  edit,
  open,
}: {
  data: Journal
  entries: Entry[]
  timer: ReturnType<typeof useTimer>
  edit: (e: Entry) => void
  open: (title: string) => void
}) {
  const { active } = timer
  const { values } = data
  return (
    <>
      {' '}
      {!demo && (
        <DayStrip
          data={data}
          busy={!!active}
          open={() => open(data.days.at(-1)?.end === '' ? 'Завершить день' : 'Начать день')}
        />
      )}
      <Hero cards={demo && !data.tasks.length ? picks : recommendations(data, new Date())} {...timer} />
      {active && (
        <div className="heading mt-3">
          <span role="status">
            {timer.over ? 'Время вышло · сверх плана ' : 'До цели '}
            {Math.floor(Math.abs(active.minutes * 60 - timer.seconds) / 60)}:
            {String(Math.abs(active.minutes * 60 - timer.seconds) % 60).padStart(2, '0')}
          </span>
          <button className="link" onClick={() => timer.select(true)}>
            Сменить занятие
          </button>
        </div>
      )}
      {!demo && !active && (
        <div className="mt-4">
          <Preferences data={data} />
        </div>
      )}
      <StateCards
        history={demo ? undefined : data.observations}
        values={values}
        edit={() => open('Моё состояние')}
      />
      <div className="columns">
        <Timeline entries={entries} edit={edit} preview />
        <Breakdown entries={entries} />
      </div>
    </>
  )
}
