import { Hint } from '@/shared/ui/Hint'
import { useState } from 'react'
import { parentConflict, completionConflict, update, type Journal } from '@/entities/journal'
import { planSync, applySync, planning, type Preview } from '../api/notion'

export function NotionPanel({ server, data }: { server: string; data: Journal }) {
  const [plan, set] = useState<Preview>()
  const [source, remember] = useState('')
  const [choices, choose] = useState<Record<string, string>>({})
  const [busy, wait] = useState(false)
  const [status, message] = useState('')
  const changed = source !== JSON.stringify(planning(data))
  async function run(apply: boolean) {
    wait(true)
    message('')
    try {
      if (!apply) {
        const preview = await planSync(server, data)
        set(preview)
        remember(JSON.stringify(planning(data)))
        choose({})
        if (!preview.changes.length) message('Проекты и задачи совпадают.')
      } else if (plan && !changed) {
        const result = await applySync(server, plan.token, choices)
        const reason = parentConflict(data, result.tasks) ?? completionConflict(data, result)
        if (reason) {
          set(undefined)
          message('Изменения не применены. ' + reason)
          return
        }
        let retained = 0
        await update((d) => {
          if (source !== JSON.stringify(planning(d))) throw Error('Данные изменились')
          if (parentConflict(d, result.tasks)) throw Error('Таймер изменился')
          // Notion only owns planning data. A local notebook still needs its parent project.
          const imported = new Set(result.projects.map((p) => p.id))
          const notebooks = new Set(d.projectPages.map((p) => p.projectId))
          const local = d.projects.filter((p) => notebooks.has(p.id) && !imported.has(p.id))
          retained = local.length
          // Older Notion bridges may omit DayMetry-only visibility fields.
          const keep = (id: string, items: Journal['tasks'] | Journal['projects']) => {
            const item = items.find((x) => x.id === id)
            return { private: item ? item.private : d.defaultPrivate, hidden: item?.hidden }
          }
          d.projects = [...result.projects.map((p) => ({ ...p, ...keep(p.id, d.projects) })), ...local]
          d.tasks = result.tasks.map((t) => ({ ...t, ...keep(t.id, d.tasks) }))
        })
        message(
          retained
            ? 'Обмен завершён. Сохранено проектов с локальными страницами вне Notion — ' + retained
            : 'Обмен завершён.',
        )
        set(undefined)
      }
    } catch {
      message(
        'Не удалось выполнить обмен. Проверьте подключение Notion на сервере и обновите сравнение.',
      )
    } finally {
      wait(false)
    }
  }
  return (
    <div className="stack">
      <h3>Notion · Проекты и задачи</h3>
      <small>
        Нужна интеграция на вашем сервере. Сравнение отправляет только проекты и задачи. Перед записью
        проверьте список изменений.
      </small>
      <Hint short="Сравните данные перед обменом." detailed="При сравнении видно, какие проекты и задачи отличаются. Затем выберите нужную версию при конфликте." />
      <button className="secondary" disabled={busy} onClick={() => run(false)}>
        Сравнить с Notion
      </button>
      {plan?.changes.map((c) => (
        <div key={c.id}>
          <small>
            {c.action === 'conflict'
              ? 'Конфликт'
              : c.action === 'import'
                ? 'Из Notion в DayMetry'
                : 'Из DayMetry в Notion'}
          </small>
          <div>DayMetry · {c.local || '—'}</div>
          <div>Notion · {c.remote || '—'}</div>
          {c.action === 'conflict' && (
            <select
              aria-label="Решение конфликта"
              value={choices[c.id] ?? ''}
              onChange={(e) => choose({ ...choices, [c.id]: e.target.value })}
            >
              <option value="">Выберите версию</option>
              <option value="local">DayMetry</option>
              <option value="remote">Notion</option>
            </select>
          )}
        </div>
      ))}
      {plan &&
        plan.changes.length > 0 &&
        (changed ? (
          <p>Список изменился. Повторите сравнение.</p>
        ) : (
          <button
            className="primary"
            disabled={busy || plan.changes.some((c) => c.action === 'conflict' && !choices[c.id])}
            onClick={() => run(true)}
          >
            Применить изменения
          </button>
        ))}
      <p role="status">{status}</p>
    </div>
  )
}
