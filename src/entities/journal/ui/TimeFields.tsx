import { useState } from 'react'
import { Hint } from '@/shared/ui/Hint'
import { timeMode, type TimeLimits } from '../model/timeLimits'

const modes = {
  maximum: 'Максимальное',
  minimum: 'Минимальное',
  exact: 'Точное',
  range: 'Диапазон',
  none: 'Без ограничения',
}
const shortHints = {
  maximum: 'По истечении времени появится напоминание.',
  minimum: 'Можно закончить раньше, подтвердив завершение.',
  exact: 'Напоминание при достижении лимита.',
  range: 'Укажите минимум и максимум времени.',
  none: 'Таймер считает только затраченное время.',
}
const hints = {
  maximum:
    'Укажите время, которое планируете потратить на задачу. Например, через 30 минут приложение напомнит о достижении лимита. Таймер продолжит отсчёт, пока вы его не остановите.',
  minimum: 'Можно закончить раньше, подтвердив завершение.',
  exact: 'При раннем завершении появится предупреждение, а в конце — напоминание.',
  range:
    'Если закончить раньше минимума, потребуется подтверждение. При достижении максимума появится напоминание.',
  none: 'Таймер считает только затраченное время.',
}

export function readTimeLimits(fd: FormData, prefix = ''): TimeLimits {
  const mode = fd.get(prefix + 'timeMode')
  const amount = Number(fd.get(prefix + 'minutes'))
  if (mode === 'none') return { minutes: null, minMinutes: undefined }
  if (mode === 'minimum') return { minutes: null, minMinutes: amount }
  if (mode === 'exact') return { minutes: amount, minMinutes: amount }
  return {
    minutes: amount,
    minMinutes: mode === 'range' ? Number(fd.get(prefix + 'minMinutes')) : undefined,
  }
}

export function TimeFields({
  initial,
  max,
  prefix = '',
}: {
  initial?: TimeLimits
  max?: number
  prefix?: string
}) {
  const [mode, setMode] = useState<keyof typeof modes>(initial ? timeMode(initial) : 'maximum')
  const [amount, setAmount] = useState(String(initial?.minutes ?? initial?.minMinutes ?? 30))
  const [minimum, setMinimum] = useState(String(initial?.minMinutes ?? 15))
  const range = mode === 'range'
  const invalid = range && !!amount && Number(amount) < Number(minimum)
  return (
    <div>
      <div className="fields">
        <label>
          Ограничение времени
          <select
            name={prefix + 'timeMode'}
            value={mode}
            onChange={(e) => {
              const next = e.target.value as keyof typeof modes
              if (next === 'range' && mode === 'minimum') {
                setMinimum(amount)
                setAmount(String(Math.max(30, Number(amount))))
              } else if (next === 'range' && Number(amount) < Number(minimum)) {
                setMinimum('1')
              }
              if (range && next === 'minimum') setAmount(minimum)
              setMode(next)
            }}
          >
            {Object.entries(modes).map(([id, label]) => (
              <option key={id} value={id}>
                {label}
              </option>
            ))}
          </select>
        </label>
        {range && (
          <label>
            Минимум, мин
            <input
              required
              name={prefix + 'minMinutes'}
              type="number"
              min={1}
              max={max}
              value={minimum}
              onChange={(e) => setMinimum(e.target.value)}
            />
          </label>
        )}
        {mode !== 'none' && (
          <label>
            {mode === 'minimum' ? 'Минимум' : mode === 'exact' ? 'Длительность' : 'Максимум'}
            , мин
            <input
              required
              name={prefix + 'minutes'}
              type="number"
              min={range ? Number(minimum) || 1 : 1}
              max={max}
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
            />
          </label>
        )}
      </div>
      {invalid ? (
        <small role="alert" className="mt-2">
          Максимум не может быть меньше минимума.
        </small>
      ) : (
        !prefix && <Hint short={shortHints[mode]} detailed={hints[mode]} />
      )}
    </div>
  )
}
