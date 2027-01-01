import { markTaskDone } from './taskRepeats'
import { local } from './day'
import { recordObservation } from './history'
import { completionReason, requiredWork } from './requiredTasks'
import { dueDayEnd } from './schedule'
import type { Journal } from './schema'
import { assignedForms, latest, type Observation } from './survey'
import { activityFor, startRestriction, type Task } from './tasks'
import { finish, unfinished, type Timer } from './timer'

type Completion = {
  at: number
  timer?: Timer
  answer?: Observation | Observation[]
  expectedVersions?: string[]
}

export function taskSurvey(d: Journal, task: Task, timer?: Timer) {
  const forms = assignedForms(d.templates, timer?.activity ?? activityFor(d, task))
  if (forms.length) return { forms, form: forms[0], choices: latest(d.templates) }
}

// Commit the task, time and answers together, using the instant before the survey opened.
export function completeTask(
  d: Journal,
  id: string,
  { at, timer, answer, expectedVersions }: Completion,
) {
  const task = d.tasks.find((t) => t.id === id)
  if (!task || task.status === 'Готово') return
  const reason =
    (task.status === 'В планах'
      ? startRestriction(task, local(new Date(at), d.timeZone))
      : undefined) ?? completionReason(requiredWork(d.tasks).parents.get(id))
  if (reason) return reason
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

  const answers = Array.isArray(answer) ? answer : answer ? [answer] : []
  if (answers.length) {
    const survey = taskSurvey(d, task, current)
    const matches = (versions: string[]) =>
      survey?.forms.length === versions.length &&
      versions.every((version, index) => survey.forms[index].version === version)
    if (
      !survey ||
      (expectedVersions && !matches(expectedVersions)) ||
      (survey.forms.length > 1
        ? !matches(answers.map((o) => o.version))
        : answers.length !== 1 || !survey.choices.some((t) => t.version === answers[0].version))
    )
      return 'Набор метрик изменился. Откройте опрос заново.'
  }
  // Explicit completion replaces the normal post-session survey, including when metrics are omitted.
  const session = current && finish(d, at, current.id, 'task')
  markTaskDone(d, task, at)
  for (const answer of answers)
    recordObservation(d, { ...answer, taskId: id, event: task.title, at, session })
}
