import { useState } from 'react'
import { Hint } from '@/shared/ui/Hint'
import { ArrowDown, ArrowUp, Plus, Timer, Trash2 } from 'lucide-react'
import {
  TimeFields,
  readTimeLimits,
  type Pomodoro,
  type PomodoroStep,
  type Task,
} from '@/entities/journal'

function draft(step: PomodoroStep) {
  return { ...step, key: crypto.randomUUID() }
}

export function readPomodoro(fd: FormData): Pomodoro | undefined {
  if (!fd.has('usePomodoro')) return
  return {
    repeats: Number(fd.get('repeats')),
    steps: fd.getAll('stepKey').map((key) => {
      const prefix = key + '.'
      return {
        title: String(fd.get(prefix + 'title')).trim(),
        subtaskId: String(fd.get(prefix + 'subtaskId') ?? '') || undefined,
        ...readTimeLimits(fd, prefix),
      }
    }),
  }
}

export function PomodoroFields({ task, hasChildren }: { task?: Task; hasChildren: boolean }) {
  const [enabled, enable] = useState(!!task?.pomodoro)
  const [rows, setRows] = useState(() => task?.pomodoro?.steps.map(draft) ?? [])

  function toggle() {
    enable(!enabled)
    if (rows.length) return
    const preset = [
      { title: 'Рабочий блок', minMinutes: 15, minutes: 45 },
      { title: 'Отдых', minutes: 5 },
    ]
    setRows(preset.map(draft))
  }

  function move(index: number, to: number) {
    const next = [...rows]
    next.splice(to, 0, ...next.splice(index, 1))
    setRows(next)
  }

  return (
    <div className="stack">
      <label className="choice self-start font-semibold">
        <input
          type="checkbox"
          name="usePomodoro"
          disabled={hasChildren && !enabled}
          checked={enabled}
          onChange={toggle}
        />
        <Timer size={17} className="text-accent" /> Помодоро
      </label>
      {hasChildren && (
        <small>
          Задача с подзадачами служит для навигации. Помодоро доступно только у задач без подзадач.
        </small>
      )}
      <fieldset hidden={enabled} disabled={enabled}>
        <TimeFields initial={task} />
      </fieldset>
      <fieldset hidden={!enabled} disabled={!enabled}>
        <div className="stack">
          <label className="flex items-center gap-3">
            Количество повторений
            <input
              name="repeats"
              type="number"
              min={1}
              required
              defaultValue={task?.pomodoro?.repeats ?? 3}
            />
          </label>
          <Hint short="Одно повторение — вся последовательность." detailed="Одно повторение — вся последовательность. По достижении максимума или точного времени следующий шаг начнётся сам. Для остальных шагов нажмите «Далее»." />
          {rows.map((row, i) => {
            const n = i + 1
            const prefix = row.key + '.'
            return (
              <fieldset
                key={row.key}
                aria-label={'Шаг ' + n}
                className="rounded-2xl border border-[var(--line)] p-4"
              >
                <input type="hidden" name="stepKey" value={row.key} />
                <div className="mb-3 flex items-center justify-between">
                  <b className="text-accent">Шаг {n}</b>
                  <div className="flex gap-2">
                    <button
                      className="round"
                      type="button"
                      disabled={!i}
                      aria-label={'Шаг ' + n + ' выше'}
                      onClick={() => move(i, i - 1)}
                    >
                      <ArrowUp />
                    </button>
                    <button
                      className="round"
                      type="button"
                      disabled={n === rows.length}
                      aria-label={'Шаг ' + n + ' ниже'}
                      onClick={() => move(i, i + 1)}
                    >
                      <ArrowDown />
                    </button>
                    <button
                      className="round"
                      type="button"
                      disabled={rows.length === 1}
                      aria-label={'Удалить шаг ' + n}
                      onClick={() => setRows(rows.filter((r) => r.key !== row.key))}
                    >
                      <Trash2 />
                    </button>
                  </div>
                </div>
                <div className="mb-3">
                  {row.subtaskId ? (
                    <>
                      <input type="hidden" name={prefix + 'subtaskId'} value={row.subtaskId} />
                      <input type="hidden" name={prefix + 'title'} value={row.title} />
                      <b>{row.title}</b>
                      <small>Подзадача</small>
                      <Hint short="Время этого шага можно настроить отдельно." detailed="Время этого шага можно настроить отдельно, не меняя параметры самой подзадачи." />
                    </>
                  ) : (
                    <label>
                      Название шага
                      <input
                        required
                        name={prefix + 'title'}
                        defaultValue={row.title}
                        pattern=".*\S.*"
                      />
                    </label>
                  )}
                </div>
                <TimeFields initial={row} prefix={prefix} />
              </fieldset>
            )
          })}
          <div className="flex flex-wrap gap-3 items-center">
            <button
              type="button"
              className="secondary"
              onClick={() => setRows([...rows, draft({ title: '', minutes: null })])}
            >
              <Plus size={16} /> Добавить шаг
            </button>
          </div>
          <Hint short="Собственные шаги сохраняются только в этой задаче." detailed="Собственные шаги сохраняются только в этой задаче. Один шаг можно повторять с разным временем." />
        </div>
      </fieldset>
    </div>
  )
}
