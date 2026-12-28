import { recordObservation } from './history'
import { dueDayEnd } from './schedule'
import type { Journal } from './schema'
import { latest, publishTemplate, type Observation, type Template } from './survey'
import { finish, unfinished, type Timer } from './timer'

type Completion = {
  at: number
  timer?: Timer
  metrics?: { answer: Observation; preset?: Template }
}

// Commit the task, time and answers together, using the instant before the survey opened.
export function completeTask(d: Journal, id: string, { at, timer, metrics }: Completion) {
  const task = d.tasks.find((t) => t.id === id)
  if (!task || task.status === 'Готово') return
  const current = unfinished(d).find((t) => t.activity.taskId === id)
  // Don't backdate a different session, a resumed interval or a timer parked at bedtime.
  if (
    current?.id !== timer?.id ||
    current?.intervals.length !== timer?.intervals.length ||
    current?.intervals.at(-1)?.[0] !== timer?.intervals.at(-1)?.[0] ||
    current?.intervals.at(-1)?.[1] !== timer?.intervals.at(-1)?.[1] ||
    current?.step?.index !== timer?.step?.index ||
    (current && dueDayEnd(d, at) !== undefined)
  )
    return 'Таймер изменился. Закройте окно и проверьте время задачи.'

  if (metrics) {
    const { answer, preset } = metrics
    const sets = latest(d.templates)
    if (preset && !sets.length && preset.version === answer.version) publishTemplate(d, preset)
    else if (!sets.some((t) => t.version === answer.version))
      return 'Набор метрик изменился. Откройте опрос заново.'
  }
  // Explicit completion replaces the normal post-session survey, including when metrics are omitted.
  const session = current && finish(d, at, current.id, 'task')
  task.status = 'Готово'
  if (metrics) recordObservation(d, { ...metrics.answer, taskId: id, event: task.title, at, session })
}
