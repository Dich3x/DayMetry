import { Repeat2 } from 'lucide-react'
import { Hint } from '@/shared/ui/Hint'
import {
  nextDay,
  repeatDateLabel,
  repeatDates,
  taskRepeat,
  weekdays,
  type Frequency,
  type TaskRepeat,
} from '@/entities/journal'

const frequencies = {
  daily: 'Каждый день',
  weekdays: 'По дням недели',
  weekly: 'Несколько раз в неделю',
  monthly: 'Несколько раз в месяц',
}

function defaultFrequency(kind: Frequency['kind']): Frequency {
  if (kind === 'weekdays') return { kind, days: [] }
  if (kind === 'daily') return { kind }
  return { kind, times: kind === 'weekly' ? 2 : 4 }
}

function preview(value: TaskRepeat) {
  const parsed = taskRepeat.safeParse(value)
  if (!parsed.success || parsed.data.mode !== 'auto') return
  const dates = []
  for (const date of repeatDates(parsed.data)) {
    dates.push(repeatDateLabel(date))
    if (dates.length === 3) break
  }
  return dates.length ? 'Ближайшие повторы · ' + dates.join(', ') : 'Все повторы созданы.'
}

export function RepeatFields({
  date,
  initial,
  value,
  change,
}: {
  date: string
  initial?: TaskRepeat
  value?: TaskRepeat
  change: (rule?: TaskRepeat) => void
}) {
  const auto = value?.mode === 'auto' ? value : undefined
  const frequency = auto?.frequency
  function choose(mode: string) {
    if (mode === 'once') change(undefined)
    else if (initial?.mode === mode) change(initial)
    else if (mode === 'auto')
      change({ mode, from: nextDay(date), frequency: { kind: 'daily' }, limit: 3, created: 0 })
    else change({ mode: 'manual', created: 0 })
  }
  return (
    <fieldset className="stack min-w-0 rounded-2xl border border-[var(--line)] p-4">
      <legend className="px-1 font-semibold">
        <span className="flex items-center gap-2">
          <Repeat2 size={17} className="text-accent" />
          Повторение
        </span>
      </legend>
      <div className="fields">
        <label>
          Повторение задачи
          <select
            value={value ? 'repeat' : 'once'}
            onChange={(e) => choose(e.target.value === 'once' ? 'once' : (initial?.mode ?? 'manual'))}
          >
            <option value="once">Одноразовая</option>
            <option value="repeat">Повторяющаяся</option>
          </select>
        </label>
        {value && (
          <label>
            Создание повторов
            <select value={value.mode} onChange={(e) => choose(e.target.value)}>
              <option value="manual">Вручную</option>
              <option value="auto">Автоматически</option>
            </select>
          </label>
        )}
      </div>
      {value?.mode === 'manual' && (
        <Hint short="Нажмите «Создать повтор» у исходной задачи." detailed="Нажмите «Создать повтор» у исходной задачи, когда понадобится новая. Лимита нет." />
      )}
      {auto && frequency && (
        <>
          <div className="fields">
            <label>
              Частота создания
              <select
                value={frequency.kind}
                onChange={(e) =>
                  change({ ...auto, frequency: defaultFrequency(e.target.value as Frequency['kind']) })
                }
              >
                {Object.entries(frequencies).map(([id, name]) => (
                  <option key={id} value={id}>
                    {name}
                  </option>
                ))}
              </select>
            </label>
            {(frequency.kind === 'weekly' || frequency.kind === 'monthly') && (
              <label>
                {frequency.kind === 'weekly' ? 'Раз в неделю' : 'Раз в месяц'}
                <input
                  type="number"
                  min={1}
                  required
                  value={frequency.times || ''}
                  onChange={(e) =>
                    change({ ...auto, frequency: { ...frequency, times: Number(e.target.value) } })
                  }
                />
              </label>
            )}
          </div>
          {frequency.kind === 'weekdays' && (
            <fieldset>
              <legend className="mb-2">Дни недели</legend>
              <div className="flex gap-1">
                {weekdays.map((label, index) => {
                  const day = index + 1
                  const selected = frequency.days.includes(day)
                  return (
                    <button
                      key={day}
                      type="button"
                      aria-pressed={selected}
                      className={
                        'flex-1 rounded-lg py-2 text-sm font-medium ' +
                        (selected ? 'bg-accent text-[var(--panel)]!' : 'bg-[var(--bg)]')
                      }
                      onClick={() =>
                        change({
                          ...auto,
                          frequency: {
                            kind: 'weekdays',
                            days: selected
                              ? frequency.days.filter((d) => d !== day)
                              : [...frequency.days, day].sort(),
                          },
                        })
                      }
                    >
                      {label}
                    </button>
                  )
                })}
              </div>
              {!frequency.days.length && (
                <small className="mt-2">Выберите хотя бы один день недели.</small>
              )}
            </fieldset>
          )}
          <div className="fields">
            <label>
              Создавать с
              <input
                type="date"
                required
                min={
                  initial?.mode === 'auto' && (initial.created > 0 || initial.from < date)
                    ? initial.from
                    : date
                }
                max="9999-12-31"
                value={auto.from}
                onChange={(e) => change({ ...auto, start: e.target.value, from: e.target.value })}
              />
            </label>
            <label>
              Количество повторов
              <input
                type="number"
                required
                min={Math.max(1, auto.created)}
                value={auto.limit || ''}
                onChange={(e) => change({ ...auto, limit: Number(e.target.value) })}
              />
            </label>
          </div>
          <div>
            <small>Исходная задача не входит в число повторов. Уже создано · {auto.created}</small>
            <Hint short="Лимит учитывает только новые задачи." detailed="Лимит учитывает только новые повторяющиеся задачи. Например, при лимите 3 помимо исходной задачи появятся ещё три." />
            {(frequency.kind === 'weekly' || frequency.kind === 'monthly') && (
              <small>
                {frequency.kind === 'weekly'
                  ? 'Даты распределяются по неделе с понедельника.'
                  : 'Даты распределяются по месяцу с первого числа.'}
              </small>
            )}
            <div className="text-accent text-sm mt-2" aria-live="polite">
              {preview(auto)}
            </div>
            <small className="mt-2">
              Повторы продолжатся после завершения задачи. Чтобы их остановить, выберите «Одноразовая».
            </small>
          </div>
        </>
      )}
    </fieldset>
  )
}
