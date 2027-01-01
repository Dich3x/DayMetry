import { useState } from 'react'
import { importanceLabels } from '@/shared/lib/taskLabels'
import {
  VisibilityActions,
  completeData,
  groupOf,
  task,
  taskActivity,
  taskRequirement,
  taskError,
  parentRestriction,
  parentConflict,
  completionConflict,
  scheduleHabit,
  startRestriction,
  local,
  taskStatusLabels,
  today,
  workedTaskIds,
  nextPriority,
  update,
  removeTask,
  updateSubtaskSteps,
  readTimeLimits,
  type Journal,
  type Task,
} from '@/entities/journal'
import { AppearancePicker } from '@/shared/ui/AppearancePicker'
import { readAppearance } from '@/shared/lib/appearance'
import { PomodoroFields, readPomodoro } from './PomodoroFields'
import { RepeatFields } from './RepeatFields'
import { Hint } from '@/shared/ui/Hint'
import './task-editor.css'
function Select({
  name,
  label,
  values,
  selected,
  labels,
}: {
  name: string
  label: string
  values: string[]
  selected?: string
  labels?: Record<string, string>
}) {
  return (
    <label>
      {label}
      <select name={name} defaultValue={selected}>
        {values.map((v) => (
          <option key={v} value={v}>
            {labels?.[v] ?? v}
          </option>
        ))}
      </select>
    </label>
  )
}

export function TaskEditor({
  data,
  initial: t,
  copy = false,
  project,
  close,
}: {
  data: Journal
  initial?: Task
  copy?: boolean
  project?: string
  close: (saved?: boolean) => void
}) {
  const [parentId, setParent] = useState(t?.parent ?? '')
  const [projectId, setProject] = useState(t?.project ?? project ?? '')
  const [activity, setActivity] = useState(t?.activity ?? '')
  const inherited = taskActivity(data, {
    parent: parentId,
    project: projectId,
    activity: '',
  })
  const source = parentId ? 'Из основной задачи' : projectId ? 'Из проекта' : ''
  const selected = activity ? data.catalog.find((a) => a.title === activity) : inherited
  const [repeat, setRepeat] = useState(t?.repeat)
  const [habit, setHabit] = useState(!!t?.habit && (!!t.repeatOf || t.repeat?.mode === 'auto'))
  const date = today(new Date(), data.timeZone)
  const sourceTask = t?.repeatOf && data.tasks.find((row) => row.id === t.repeatOf)
  const locked = copy || t?.status === 'Готово'
  const hasWork = t && workedTaskIds(completeData(data)).has(t.id)
  const [error, warn] = useState('')
  return (
    <form
      data-editor
      className="panel box stack task-editor"
      onSubmit={async (e) => {
        e.preventDefault()
        const fd = new FormData(e.currentTarget)
        const fields = Object.fromEntries(fd)
        const pomodoro = readPomodoro(fd)
        if (
          repeat?.mode === 'auto' &&
          repeat.frequency.kind === 'weekdays' &&
          !repeat.frequency.days.length
        )
          return warn('Выберите хотя бы один день недели для повторов.')
        const startFrom = String(fields.startFrom || '') || undefined
        const startUntil = String(fields.startUntil || '') || undefined
        if (startFrom && startUntil && startFrom > startUntil)
          return warn('Начало диапазона должно быть не позже его конца.')
        if (repeat?.mode === 'auto' && repeat.frequency.kind === 'intraday') {
          const times = repeat.frequency.times
          if (times.some((time, i) => i > 0 && times[i - 1] >= time))
            return warn('Укажите разные часы повторов по возрастанию.')
          if (
            times.some(
              (time) => (startFrom && time < startFrom) || (startUntil && time > startUntil),
            )
          )
            return warn('Время повторов должно попадать в диапазон старта.')
        }
        const result = task.safeParse({
          ...fields,
          parent: parentId,
          private: fd.has('private'),
          ...readAppearance(fd),
          id: t?.id ?? crypto.randomUUID(),
          status: locked ? t?.status : fields.status,
          title: String(fields.title).trim(),
          rank: Number(fields.rank ?? 1),
          ...(pomodoro
            ? { minutes: t ? t.minutes : null, minMinutes: t?.minMinutes }
            : readTimeLimits(fd)),
          pomodoro,
          repeat,
          repeatOf: t?.repeatOf,
          habit: habit || undefined,
          startsOn: t?.repeatOf || habit ? t?.startsOn : undefined,
          slotTime: t?.repeatOf || habit ? t?.slotTime : undefined,
          startFrom,
          startUntil,
          energy: Number(fields.energy ?? t?.energy ?? 5),
          focus: Number(fields.focus ?? t?.focus ?? 5),
          dependencies: [
            ...fd.getAll('dependencies'),
            ...(t?.dependencies ?? []).filter((id) => !data.tasks.some((t) => t.id === id)),
          ],
        })
        if (!result.success) return warn('Проверьте поля задачи.')
        const item = result.data
        if (t?.status !== 'В работе') scheduleHabit(item)
        let reason: string | undefined
        await update((d) => {
          const current = d.tasks.find((x) => x.id === item.id)
          if (
            copy
              ? !!current
              : current?.status !== t?.status ||
                current?.repeatOf !== t?.repeatOf ||
                JSON.stringify(current?.repeat) !== JSON.stringify(t?.repeat)
          ) {
            reason = 'Задача изменилась. Откройте её заново.'
            return
          }
          if (item.status === 'В работе' && current?.status !== 'В работе') {
            reason = startRestriction(item, local(new Date(), d.timeZone))
            if (reason) return
          }
          reason = taskError(d.tasks, item)
          if (reason) return
          const tasks = [...d.tasks.filter((x) => x.id !== item.id), item]
          reason =
            parentConflict(d, tasks) ?? completionConflict(d, { projects: d.projects, tasks })
          if (reason) return
          d.tasks = tasks
          updateSubtaskSteps(d.tasks, item.id, item)
          for (const plan of d.plans) if (plan.task === item.id) plan.name = item.title
        })
        if (reason) return warn(reason)
        close(true)
      }}
    >
      <h2>{copy ? 'Копия задачи' : t ? 'Изменить задачу' : 'Новая задача'}</h2>
      {t && !copy && (
        <VisibilityActions data={data} target={{ kind: 'task', id: t.id }} done={() => close()} />
      )}
      {copy && (
        <p className="text-sm">
          Копия появится в списке «Не начаты». Время, замеры и подзадачи останутся у оригинала.
        </p>
      )}
      <section className="task-editor-section stack" aria-label="Основное">
        <h3>Основное</h3>
        <label>
          Название задачи
          <input required name="title" defaultValue={t?.title} />
        </label>
        <AppearancePicker value={t} fallback="Check" />
        <div className="fields task-editor-grid">
          <label>
            Проект
            <select name="project" value={projectId} onChange={(e) => setProject(e.target.value)}>
              <option value="">Без проекта</option>
              {data.projects.map((x) => (
                <option key={x.id} value={x.id}>
                  {x.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            Основная задача
            <select name="parent" value={parentId} onChange={(e) => setParent(e.target.value)}>
              <option value="">Без основной задачи</option>
              {data.tasks
                .filter((x) => x.id !== t?.id)
                .map((x) => {
                  const reason = parentRestriction(data, x)
                  return (
                    <option key={x.id} value={x.id} disabled={!!reason}>
                      {x.title}
                      {reason && ' — ' + reason}
                    </option>
                  )
                })}
            </select>
          </label>

          <label>
            Занятие
            <select name="activity" value={activity} onChange={(e) => setActivity(e.target.value)}>
              <option value="">
                {source && source + ' · '}
                {inherited?.title || 'Без занятия'}
              </option>
              {data.catalog.map((a) => (
                <option key={a.title}>{a.title}</option>
              ))}
            </select>
          </label>
          {selected && <small>Группа · {groupOf(selected).name}</small>}
        </div>
        <Hint
          short="Выберите задачу, частью которой является текущая."
          detailed="Если вы разбиваете большую задачу на несколько небольших, укажите её здесь. Например, задача «Подготовить данные» может быть частью задачи «Обучить модель». Таймер можно запускать у задач без подзадач."
        />
      </section>
      <section className="task-editor-section stack" aria-label="Параметры">
        <h3>Параметры</h3>
        <label>
          Способ выполнения
          <select name="mode" defaultValue={t?.mode ?? 'S'}>
            <option value="S">Самостоятельно</option>
            <option value="AI">Делегировать ИИ</option>
          </select>
        </label>
        <div className="fields task-editor-grid">
          <Select
            name="requirement"
            label="Тип задачи"
            values={taskRequirement.options}
            selected={t?.requirement}
          />
          <label>
            Статус
            <select name="status" disabled={locked} defaultValue={t?.status}>
              {task.shape.status.options.map((status) => (
                <option
                  key={status}
                  value={status}
                  disabled={
                    (hasWork && status === 'В планах') ||
                    (status === 'Готово' && t?.status !== 'Готово')
                  }
                >
                  {taskStatusLabels[status]}
                </option>
              ))}
            </select>
            {t?.status === 'Готово' && (
              <small>Для отмены завершения нажмите «Вернуть» в списке задач.</small>
            )}
          </label>
          <Select
            name="importance"
            label="Важность задачи"
            values={task.shape.importance.options}
            labels={importanceLabels}
            selected={t?.importance || 'P1'}
          />
          {projectId && (
            <label>
              Порядок в проекте
              <input
                required
                type="number"
                min={1}
                name="rank"
                key={projectId}
                defaultValue={
                  t?.project === projectId
                    ? t.rank
                    : nextPriority(completeData(data).tasks, projectId)
                }
              />
            </label>
          )}
        </div>
        <small>
          Чтобы завершить основную задачу или проект, выполните все обязательные задачи внутри них.
        </small>
        <Hint
          short="Важность влияет на рекомендации при выборе задачи."
          detailed="Важность определяет, насколько задача приоритетна относительно других задач и занятий. P0 — высокая, P1 — средняя, P2 — низкая. Этот параметр учитывается при подборе следующей задачи."
        />
      </section>
      <section className="task-editor-section stack" aria-label="Планирование">
        <h3>Планирование</h3>
        <div className="fields task-editor-grid">
          <label>
            Срок
            <input type="date" name="due" defaultValue={t?.due} />
          </label>
          <label>
            Горизонт планирования
            <input name="horizon" list="task-horizons" defaultValue={t?.horizon} />
            <datalist id="task-horizons">
              {Array.from(new Set(data.tasks.map((x) => x.horizon).filter(Boolean)), (v) => (
                <option key={v} value={v} />
              ))}
            </datalist>
          </label>
        </div>
        {t?.repeatOf ? (
          <small>
            {habit ? 'Привычка' : 'Повтор'}
            {sourceTask && ' · Настройки серии в задаче «' + sourceTask.title + '»'}
          </small>
        ) : (
          <label className="choice">
            <input
              type="checkbox"
              checked={habit}
              onChange={(e) => {
                const enabled = e.target.checked
                setHabit(enabled)
                if (enabled && repeat?.mode !== 'auto')
                  setRepeat({
                    mode: 'auto',
                    frequency: { kind: 'daily' },
                    from: date,
                    limit: null,
                    created: 0,
                  })
                if (!enabled && (t?.habit || !t?.repeat)) setRepeat(undefined)
                warn('')
              }}
            />
            Привычка
          </label>
        )}
        {habit && (
          <small>
            После выполнения в «Не начаты» появится следующий повтор. До назначенного дня и времени
            он будет заблокирован.
          </small>
        )}
        <div className="fields task-editor-grid">
          <label>
            Начать не раньше
            <input type="time" name="startFrom" defaultValue={t?.startFrom} />
          </label>
          <label>
            Начать не позже
            <input type="time" name="startUntil" defaultValue={t?.startUntil} />
          </label>
        </div>
        <small>
          Обе границы включены. Время в поясе расписания. Уже запущенная задача продолжит идти.
        </small>
        {!t?.repeatOf && (
          <RepeatFields
            date={date}
            habit={habit}
            initial={t?.repeat}
            value={repeat}
            change={(value) => {
              setRepeat(value)
              warn('')
            }}
          />
        )}
      </section>
      <section className="task-editor-section stack" aria-label="Время">
        <h3>Время</h3>
        <PomodoroFields
          task={t}
          hasChildren={!!t && completeData(data).tasks.some((x) => x.parent === t.id)}
        />
      </section>
      {(data.signals.energy || data.signals.focus) && (
        <section className="task-editor-section stack" aria-label="Требования к состоянию">
          <h3>Требования к состоянию</h3>
          <div className="fields task-editor-grid">
            {data.signals.energy && (
              <label>
                Энергия, 0–10
                <input
                  type="number"
                  required
                  name="energy"
                  min={0}
                  max={10}
                  defaultValue={t?.energy ?? 5}
                />
              </label>
            )}
            {data.signals.focus && (
              <label>
                Концентрация, 0–10
                <input
                  type="number"
                  required
                  name="focus"
                  min={0}
                  max={10}
                  defaultValue={t?.focus ?? 5}
                />
              </label>
            )}
          </div>
        </section>
      )}
      <section className="task-editor-section stack" aria-label="Связи и дополнительные поля">
        <h3>Связи и дополнительные поля</h3>
        <details>
          <summary>Зависимости и поля Notion</summary>
          <div className="stack my-3">
            <fieldset>
              <legend>Сначала завершить</legend>
              {data.tasks
                .filter((x) => x.id !== t?.id)
                .map((x) => (
                  <label className="choice" key={x.id}>
                    <input
                      type="checkbox"
                      name="dependencies"
                      value={x.id}
                      defaultChecked={t?.dependencies.includes(x.id)}
                    />
                    {x.title}
                  </label>
                ))}
            </fieldset>
            <label>
              Код задачи
              <input name="code" defaultValue={t?.code} />
            </label>
            <label>
              Направление
              <input name="area" defaultValue={t?.area} />
            </label>
            <label>
              Исполнитель
              <input name="assignee" defaultValue={t?.assignee} />
            </label>
            <label>
              Тип работы
              <input name="kind" list="task-kinds" defaultValue={t?.kind} />
              <datalist id="task-kinds">
                {Array.from(new Set(data.tasks.map((x) => x.kind).filter(Boolean)), (v) => (
                  <option key={v} value={v} />
                ))}
              </datalist>
            </label>
          </div>
        </details>
      </section>
      <section className="task-editor-section stack" aria-label="Приватность">
        <h3>Приватность</h3>
        <label className="choice">
          <input
            type="checkbox"
            name="private"
            defaultChecked={t ? !!t.private : data.defaultPrivate}
          />
          Приватная задача
        </label>
        <small>Приватность проекта или основной задачи действует на все подзадачи.</small>
      </section>
      {error && <p role="alert">{error}</p>}
      <div className="task-editor-actions">
        <button className="primary">{copy ? 'Создать копию' : 'Сохранить'}</button>
        <button type="button" onClick={() => close()}>
          Отмена
        </button>
      </div>
      {t && !copy && (
        <button
          className="danger"
          type="button"
          onClick={async () => {
            if (
              !confirm(
                'Удалить задачу «' +
                  t.title +
                  '» и её блоки плана? ' +
                  (t.repeat
                    ? 'Новые повторы создаваться не будут. Уже созданные задачи останутся. '
                    : '') +
                  'Подзадачи и история сохранятся. Связи с удалённой задачей будут сняты.',
              )
            )
              return
            await update((d) => removeTask(d, t.id))
            close()
          }}
        >
          Удалить задачу
        </button>
      )}
    </form>
  )
}
