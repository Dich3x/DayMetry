import { useState } from 'react'
import {
  activityFor,
  belowMinimum,
  completeTask,
  currentStep,
  elapsed,
  latest,
  presets,
  presetTemplate,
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

type Draft = { at: number; timer?: Timer; form: Template; choices: Template[]; fromPreset: boolean }

export function TaskCompletion({
  data,
  task,
  timer,
  close,
}: {
  data: Journal
  task: Task
  timer?: Timer
  close: () => void
}) {
  const [draft, setDraft] = useState<Draft>()
  const [error, warn] = useState('')
  const [saving, setSaving] = useState(false)
  const now = Date.now()
  const step = timer && currentStep(timer, now)
  const cancel = () => !saving && close()

  function chooseMetrics() {
    const assigned = timer?.activity.template ?? activityFor(data, task).template
    const sets = latest(data.templates)
    const choices = sets.length ? sets : presets.map((preset) => presetTemplate(preset))
    const form =
      choices.find((f) => (sets.length ? f.id === assigned : f.presetId === 'focus')) ?? choices[0]
    setDraft({ at: Date.now(), timer, choices, form, fromPreset: !sets.length })
  }

  async function save(answer?: Observation) {
    if (saving) return
    setSaving(true)
    const { at, timer: expected } = draft ?? { at: Date.now(), timer }
    const metrics =
      draft && answer ? { answer, preset: draft.fromPreset ? draft.form : undefined } : undefined
    let reason: string | undefined
    try {
      await update((d) => {
        reason = completeTask(d, task.id, { at, timer: expected, metrics })
      })
      if (reason) warn(reason)
      else close()
    } catch {
      warn('Не удалось завершить задачу. Попробуйте ещё раз.')
    } finally {
      setSaving(false)
    }
  }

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
            {draft.fromPreset && (
              <small>Выбранный шаблон добавится в «Метрики» при сохранении ответов.</small>
            )}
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
            <button type="button" className="primary" disabled={saving} onClick={chooseMetrics}>
              Завершить с метриками
            </button>
            <button type="button" className="secondary" disabled={saving} onClick={() => save()}>
              Завершить без метрик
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
