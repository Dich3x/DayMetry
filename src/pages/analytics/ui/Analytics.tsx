import { download } from '../../../shared/lib/download'
import { useState } from 'react'
import { ChevronLeft, ChevronRight, Download } from 'lucide-react'
import { type Journal, groups, duration, today, local, clip, progress } from '@/entities/journal'
import {
  average,
  bars,
  csv,
  exportRows,
  movePeriod,
  periodBounds,
  summarize,
  total,
} from '../model/report'
import { Breakdown } from '@/widgets/dashboard'

const format = (ms: number) =>
  new Date(ms).toLocaleDateString('ru', { day: 'numeric', month: 'short', year: 'numeric' })
export default function Analytics({ data }: { data: Journal }) {
  const [period, choose] = useState('Неделя')
  const [date, set] = useState(today())
  const [from, setFrom] = useState(today() + 'T00:00')
  const [to, setTo] = useState(local(new Date(periodBounds(today(), 'День')[1])))
  const [group, select] = useState('')
  const [activity, pick] = useState('')
  const [project, setProject] = useState('')
  const [task, setTask] = useState('')
  const [method, setMethod] = useState('')
  const [version, setVersion] = useState('')
  const [compare, toggle] = useState(true)
  const custom = period === 'Диапазон'
  const [a, b] = custom ? [Date.parse(from), Date.parse(to)] : periodBounds(date, period)
  const all = { ...groups, ...data.customGroups }
  const tasks = data.tasks.filter((t) => !project || t.project === project)
  const source = data.entries.filter(
    (e) =>
      (!group || e.activity.group === group) &&
      (!activity || e.activity.title === activity) &&
      ((!task && !project) ||
        tasks.some((t) => (!task || t.id === task) && (e.links?.[t.id] || e.activity.taskId === t.id))),
  )
  const controls = (
    <section className="panel box stack">
      <div className="tabs">
        {['День', 'Неделя', 'Месяц', 'Диапазон'].map((x) => (
          <button key={x} aria-pressed={x === period} onClick={() => choose(x)}>
            {x}
          </button>
        ))}
      </div>
      {custom ? (
        <div className="fields">
          <label>
            С<input type="datetime-local" value={from} onChange={(e) => setFrom(e.target.value)} />
          </label>
          <label>
            До (не включая)
            <input type="datetime-local" value={to} onChange={(e) => setTo(e.target.value)} />
          </label>
        </div>
      ) : (
        <div className="flex gap-2 items-center flex-wrap">
          <button
            className="round"
            aria-label="Предыдущий период"
            onClick={() => set(movePeriod(date, period, -1))}
          >
            <ChevronLeft />
          </button>
          <input
            style={{ width: 158 }}
            type="date"
            aria-label="Дата отчёта"
            value={date}
            onChange={(e) => {
              if (e.target.value) set(e.target.value)
            }}
          />
          <button
            className="round"
            aria-label="Следующий период"
            onClick={() => set(movePeriod(date, period, 1))}
          >
            <ChevronRight />
          </button>
          <span>
            {format(a)}
            {period !== 'День' && ' — ' + format(b - 1)}
          </span>
        </div>
      )}
      <details>
        <summary>Фильтры и сравнение</summary>
        <div className="fields mt-3">
          <select aria-label="Группа" value={group} onChange={(e) => select(e.target.value)}>
            <option value="">Все группы</option>
            {Object.entries(all).map(([k, g]) => (
              <option key={k} value={k}>
                {g.name}
              </option>
            ))}
          </select>
          <select aria-label="Занятие" value={activity} onChange={(e) => pick(e.target.value)}>
            <option value="">Все занятия</option>
            {Array.from(new Set(data.entries.map((e) => e.activity.title))).map((x) => (
              <option key={x}>{x}</option>
            ))}
          </select>
          <select
            aria-label="Проект"
            value={project}
            onChange={(e) => {
              setProject(e.target.value)
              setTask('')
            }}
          >
            <option value="">Все проекты</option>
            {data.projects.map((x) => (
              <option key={x.id} value={x.id}>
                {x.name}
              </option>
            ))}
          </select>
          <select aria-label="Задача" value={task} onChange={(e) => setTask(e.target.value)}>
            <option value="">Все задачи</option>
            {tasks.map((x) => (
              <option key={x.id} value={x.id}>
                {x.title}
              </option>
            ))}
          </select>
          <select aria-label="Метод" value={method} onChange={(e) => setMethod(e.target.value)}>
            <option value="">Все способы оценки</option>
            <option>Быстро</option>
            <option>Тест</option>
            <option>Пропуск</option>
          </select>
          <select aria-label="Версия" value={version} onChange={(e) => setVersion(e.target.value)}>
            <option value="">Все версии</option>
            {data.templates.map((t) => (
              <option key={t.version} value={t.version}>
                {t.name} · {t.comment} {t.date ? format(t.date) : ''}
              </option>
            ))}
          </select>
        </div>
        <label className="choice">
          <input type="checkbox" checked={compare} onChange={() => toggle(!compare)} />
          Сравнить с предыдущим периодом
        </label>
      </details>
    </section>
  )
  if (!(b > a))
    return (
      <div className="stack">
        {controls}
        <p role="alert">Укажите начало и конец диапазона в хронологическом порядке.</p>
      </div>
    )
  const rows = clip(source, a, b)
  const prev = custom ? a - (b - a) : periodBounds(movePeriod(date, period, -1), period)[0]
  const previous = total(clip(source, prev, a))
  const minutes = total(rows)
  const obs = data.observations.filter(
    (o) =>
      o.at >= a &&
      o.at < b &&
      (!method || o.method === method) &&
      (!version || o.version === version) &&
      (!(task || group || project || activity) || rows.some((e) => e.id === o.session)),
  )
  const { changes, hours, distractions, difficulty } = summarize(obs, rows)
  const days = data.days.filter((d) => Date.parse(d.woke) >= a && Date.parse(d.woke) < b)
  const buckets = bars(rows, a, b)
  const max = Math.max(1, ...buckets.map((x) => x.minutes))
  const sessions = exportRows(data, rows)
  const projects = data.projects
    .map((p) => ({
      name: p.name,
      minutes: total(
        rows.filter((e) =>
          data.tasks.some((t) => t.project === p.id && (e.links?.[t.id] || t.id === e.activity.taskId)),
        ),
      ),
    }))
    .filter((p) => p.minutes)
  return (
    <div className="stack">
      {controls}
      <section className="panel box stack">
        <div className="heading">
          <div>
            <small>Время занятий · {rows.length} записей</small>
            <h2 className="text-2xl">{duration(minutes)}</h2>
          </div>
          {compare && (
            <div className="text-right">
              <small>Предыдущий период</small>
              <b>{duration(previous)}</b>
            </div>
          )}
        </div>
        <div className="bar-scroll">
          <div className="bars">
            {buckets.map((bucket, i) => (
              <div key={i} title={bucket.label + ' · ' + duration(bucket.minutes)}>
                <b>{bucket.minutes || ''}</b>
                <span style={{ height: Math.max(2, (118 * bucket.minutes) / max) }} />
                <small>{bucket.label}</small>
              </div>
            ))}
          </div>
        </div>
        <small>Длительность в минутах · Паузы исключены</small>
      </section>
      <div className="columns">
        <Breakdown entries={rows.map((e) => ({ ...e, duration: Math.round(e.duration) }))} />
        <section className="panel box stack">
          <h2>Состояние</h2>
          <small>Среднее из 10 · изменение после занятия</small>
          {changes.map((x) => (
            <div key={x.label} className="heading">
              <span>
                {x.label}
                <small>
                  {x.count} оценок · {x.pairs} пар
                </small>
              </span>
              <b>
                {x.mean ?? '—'} · {x.change !== null && x.change > 0 ? '+' : ''}
                {x.change ?? '—'}
              </b>
            </div>
          ))}
          <small>Пропущено опросов — {obs.filter((o) => o.method === 'Пропуск').length}</small>
        </section>
      </div>
      <section className="panel box stack">
        <h2>Наблюдения</h2>
        <details>
          <summary>Сон и утренняя энергия · {days.length}</summary>
          {days.map((d) => (
            <p key={d.date}>
              {d.date} · {d.sleep === undefined ? '—' : duration(d.sleep)} · Энергия{' '}
              {obs.find((o) => o.event === 'Утро' && today(new Date(o.at)) === d.date)?.results[
                'Энергия'
              ] ?? '—'}
            </p>
          ))}
        </details>
        <details>
          <summary>Концентрация по часам · {hours.size}</summary>
          {Array.from(hours)
            .sort(([a], [b]) => a - b)
            .map(([h, v]) => (
              <p key={h}>
                {h}:00 · {average(v)}/10 · {v.length} замеров
              </p>
            ))}
        </details>
        <details>
          <summary>Отвлечения · {distractions.size}</summary>
          {Array.from(distractions).map(([k, v]) => (
            <p key={k}>
              {k} · {v}
            </p>
          ))}
        </details>
        <details>
          <summary>Выполнение по сложности · {difficulty.size}</summary>
          {Array.from(difficulty).map(([k, v]) => (
            <p key={k}>
              {k}/10 · выполнено {average(v)}%
            </p>
          ))}
        </details>
        <details>
          <summary>Время по проектам · {projects.length}</summary>
          {projects.map((p) => (
            <p key={p.name}>
              {p.name} · {duration(p.minutes)}
            </p>
          ))}
        </details>
        <details>
          <summary>Цели на конец периода · {data.goals.length}</summary>
          {data.goals.map((g) => (
            <p key={g.id}>
              {all[g.target]?.name ?? g.target} · {progress(data, g, today(new Date(b - 1)))} /{' '}
              {g.amount} {g.unit}
            </p>
          ))}
        </details>
      </section>
      <section className="panel box stack">
        <h2>Экспорт выборки</h2>
        <div className="flex gap-2 flex-wrap">
          <button
            className="secondary"
            disabled={!rows.length}
            onClick={() => download('sessions.csv', csv(sessions), 'text/csv')}
          >
            <Download size={15} />
            Занятия CSV
          </button>
          <button
            className="secondary"
            disabled={!obs.some((o) => Object.keys(o.results).length)}
            onClick={() =>
              download(
                'metrics.csv',
                csv(
                  obs.flatMap((o) =>
                    Object.entries(o.results).map(([metric, value]) => ({
                      id: o.id,
                      at: new Date(o.at).toISOString(),
                      method: o.method,
                      session: o.session,
                      version: o.version,
                      metric,
                      value,
                    })),
                  ),
                ),
                'text/csv',
              )
            }
          >
            Метрики CSV
          </button>
          <button
            className="secondary"
            onClick={() =>
              download(
                'selection.json',
                JSON.stringify(
                  {
                    from: a,
                    to: b,
                    sessions,
                    observations: obs,
                    days,
                    templates: data.templates.filter((t) => obs.some((o) => o.version === t.version)),
                  },
                  null,
                  2,
                ),
              )
            }
          >
            JSON
          </button>
        </div>
      </section>
    </div>
  )
}
