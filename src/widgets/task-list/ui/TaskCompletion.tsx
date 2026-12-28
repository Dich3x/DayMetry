import { useState } from 'react'
import {
  belowMinimum,
  completeTask,
  currentStep,
  elapsed,
  taskSurvey,
  timerClock,
  update,
  type Journal,
  type Observation,
  type Task,
  type Template,
  type Timer,
} from '@/entities/journal'
import { Survey } from '@/features/check-in'
import { Modal } from '@/shared/ui/Modal'

type Draft = { at: number; timer?: Timer; form: Template; choices: Template[] }

export function TaskCompletion({
  data,
  task,
  reason,
  timer,
  close,
}: {
  data: Journal
  task: Task
  reason?: string
  timer?: Timer
  close: () => void
}) {
  const [draft, setDraft] = useState<Draft>()
  const [error, warn] = useState('')
  const [saving, setSaving] = useState(false)
  const now = Date.now()
  const step = timer && currentStep(timer, now)
  const cancel = () => !saving && close()

  const survey = taskSurvey(data, task, timer)

  async function save(answer?: Observation) {
    if (saving) return
    setSaving(true)
    const { at, timer: expected } = draft ?? { at: Date.now(), timer }
    let reason: string | undefined
    try {
      await update((d) => {
        reason = completeTask(d, task.id, { at, timer: expected, answer })
      })
      if (reason) warn(reason)
      else close()
    } catch {
      warn('Не удалось завершить задачу. Попробуйте ещё раз.')
    } finally {
      setSaving(false)
    }
  }

  if (reason)
    return (
      <Modal title="Задачу пока нельзя завершить" close={cancel}>
        <p>{reason}</p>
        <button className="secondary mt-4" onClick={cancel}>
          Понятно
        </button>
      </Modal>
    )
  return (
    <Modal title={draft ? 'Метрики задачи' : 'Завершить досрочно?'} close={cancel}>
      <div className="stack">
        {draft ? (
          <>
            <p>
              «{task.title}»{draft.timer && ' · Время заполнения опроса не учитывается.'}
            </p>
            <label>
              Набор метрик
              <select
                value={draft.form.id}
                onChange={(e) => {
                  const form = draft.choices.find((f) => f.id === e.target.value)!
                  setDraft({ ...draft, form })
                }}
              >
                {draft.choices.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.name}
                  </option>
                ))}
              </select>
            </label>
            <Survey
              key={draft.form.version}
              form={draft.form}
              event={task.title}
              done={save}
              cancel={cancel}
              submitLabel="Сохранить и завершить"
            />
          </>
        ) : (
          <>
            <p>Задача «{task.title}» перейдёт в список «Завершены».</p>
            {timer && (
              <p>
                Таймер задачи остановится. Время без пауз сохранится.
                {step?.next && ' Оставшиеся шаги помодоро будут пропущены.'}
              </p>
            )}
            {timer && belowMinimum(timer, now) && (
              <p role="alert">
                Минимум не достигнут. {step && 'Шаг «' + step.current.title + '» · '}
                {timerClock(Math.floor((step?.elapsedMs ?? elapsed(timer, now)) / 1000))} из{' '}
                {(step?.current ?? timer.activity).minMinutes} мин.
              </p>
            )}
            {survey && (
              <button
                type="button"
                className="primary"
                disabled={saving}
                onClick={() => setDraft({ at: Date.now(), timer, ...survey })}
              >
                Завершить с метриками
              </button>
            )}
            <button
              type="button"
              className={survey ? 'secondary' : 'primary'}
              disabled={saving}
              onClick={() => save()}
            >
              {survey ? 'Завершить без метрик' : 'Завершить'}
            </button>
            <button type="button" className="link" disabled={saving} onClick={close}>
              Отмена
            </button>
          </>
        )}
        {error && <p role="alert">{error}</p>}
      </div>
    </Modal>
  )
}
