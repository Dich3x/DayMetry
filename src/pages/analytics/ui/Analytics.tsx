import { FiltersPanel } from './FiltersPanel'
import { filterEntries, emptyFilters } from '../model/filters'
import { download } from '../../../shared/lib/download'
import { useState } from 'react'
import { ChevronLeft, ChevronRight, Download } from 'lucide-react'
import {
  type Journal,
  measurements,
  duration,
  today,
  local,
  localInstant,
  clip,
  progress,
} from '@/entities/journal'
import {
  average,
  detailsFor,
  bars,
  csv,
  exportRows,
  movePeriod,
  periodBounds,
  summarize,
  total,
} from '../model/report'
import { Breakdown } from '@/widgets/dashboard'
import { Hint } from '@/shared/ui/Hint'
import './analytics.css'

const format = (ms: number) =>
  new Date(ms).toLocaleDateString('ru', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  })
export default function Analytics({ data }: { data: Journal }) {
  const [period, choose] = useState('Неделя')
  const [date, set] = useState(today())
  const [from, setFrom] = useState(today() + 'T00:00')
  const [to, setTo] = useState(local(new Date(periodBounds(today(), 'День')[1])))
  const [metricKey, selectMetric] = useState('')
  const [outcomeKey, selectOutcome] = useState('')
  const [filters, setFilters] = useState(emptyFilters)
  const activeFilters = Object.values(filters).flat().length
  const [compare, toggle] = useState(true)
  const custom = period === 'Диапазон'
  const [a, b] = custom ? [Date.parse(from), Date.parse(to)] : periodBounds(date, period)
  const all = data.customGroups
  const source = filterEntries(data, filters)
  const constrained = [filters.groups, filters.activities, filters.tasks, filters.projects].some(
    (ids) => ids.length > 0,
  )
  const controls = (
    <section className="panel box stack analytics-controls" aria-label="Период и фильтры">
      <h2>Период и фильтры</h2>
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
            С
            <input type="datetime-local" value={from} onChange={(e) => setFrom(e.target.value)} />
          </label>
          <label>
            До (не включая)
            <input type="datetime-local" value={to} onChange={(e) => setTo(e.target.value)} />
          </label>
        </div>
      ) : (
        <div className="flex gap-2 items-center flex-wrap analytics-date-switch">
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
        <summary>Фильтры и сравнение {activeFilters ? ' · ' + activeFilters : ''}</summary>
        <FiltersPanel data={data} value={filters} change={setFilters} />
        <label className="choice">
          <input type="checkbox" checked={compare} onChange={() => toggle(!compare)} />
          Сравнить с предыдущим периодом
        </label>
        <Hint
          short="Сравнение с предыдущим интервалом того же типа."
          detailed="Сравнение показывает время занятий в выбранном и предыдущем интервалах: например, этой и прошлой недели. Для произвольного диапазона берётся предыдущий интервал той же длины."
        />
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
      (!filters.methods.length || filters.methods.includes(o.method)) &&
      (!filters.versions.length || filters.versions.includes(o.version)) &&
      (!constrained || rows.some((e) => e.id === o.session)),
  )
  const fields = measurements(data, obs, true).filter((m) => m.samples.length)
  const changes = summarize(fields, rows)
  const metric = fields.find((m) => m.key === metricKey) ?? fields[0]
  const outcomes = fields.filter(
    (m) => m.field.kind === 'Да / нет' && m.form.id === metric?.form.id && m !== metric,
  )
  const outcome = outcomes.find((m) => m.key === outcomeKey)
  const { hours, answers, completion } = detailsFor(metric, outcome)
  const days = data.days.filter((d) => {
    const wake = localInstant(d.woke, d.zone)
    return wake >= a && wake < b
  })
  const buckets = bars(rows, a, b)
  const max = Math.max(1, ...buckets.map((x) => x.minutes))
  const sessions = exportRows(data, rows)
  const projects = data.projects
    .map((p) => ({
      name: p.name,
      minutes: total(
        rows.filter((e) =>
          data.tasks.some(
            (t) => t.project === p.id && (e.links?.[t.id] || t.id === e.activity.taskId),
          ),
        ),
      ),
    }))
    .filter((p) => p.minutes)
  return (
    <div className="stack">
      {controls}
      <section className="panel box stack analytics-duration">
        <div className="analytics-summary">
          <div>
            <small>Время занятий · {rows.length} записей</small>
            <h2 className="analytics-total">{duration(minutes)}</h2>
          </div>
          {compare && (
            <div className="analytics-previous">
              <small>Предыдущий период</small>
              <b>{duration(previous)}</b>
            </div>
          )}
        </div>
        {!minutes && <p className="analytics-empty">Нет времени занятий за выбранный период.</p>}
        <div className="bar-scroll">
          <div className="bars">
            {buckets.map((bucket, i) => (
              <div key={i} title={bucket.label + ' · ' + duration(bucket.minutes)}>
                <b>{bucket.minutes}</b>
                <span style={{ height: Math.max(2, (118 * bucket.minutes) / max) }} />
                <small>{bucket.label}</small>
              </div>
            ))}
          </div>
        </div>
        <small>Длительность в минутах · Паузы исключены</small>
      </section>
      <div className="columns">
        <Breakdown
          entries={rows.map((e) => ({
            ...e,
            duration: Math.round(e.duration),
          }))}
        />
        <section className="panel box stack">
          <h2>Метрики</h2>
          {changes.length ? (
            <small>Среднее · изменение после занятия</small>
          ) : (
            <p>Пока нет числовых замеров за этот период.</p>
          )}
          {changes.map((x) => (
            <div key={x.key} className="heading analytics-metric">
              <span>
                {x.label}
                <small>
                  {x.count} оценок · {x.pairs} пар
                </small>
              </span>
              <b className="analytics-metric-number">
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
          <summary>Сон и утренние замеры · {days.length}</summary>
          {days.map((d) => (
            <p key={d.date}>
              {d.date} · Сон {d.sleep === undefined ? '—' : duration(d.sleep)}
              {metric?.samples
                .filter((s) => s.event === 'Утро' && today(new Date(s.at), d.zone) === d.date)
                .map((s) => (
                  <span key={s.id}>
                    {' '}
                    · {metric.field.name} {s.value}
                  </span>
                ))}
            </p>
          ))}
        </details>
        {metric && (
          <>
            <label>
              Метрика для анализа
              <select
                value={metric.key}
                onChange={(e) => {
                  selectMetric(e.target.value)
                  selectOutcome('')
                }}
              >
                {fields.map((m) => (
                  <option key={m.key} value={m.key}>
                    {m.form.name} · {m.field.name}
                  </option>
                ))}
              </select>
            </label>
            {hours.size > 0 && (
              <details>
                <summary>Среднее по часам · {hours.size}</summary>
                {Array.from(hours)
                  .sort((a, b) => a[0] - b[0])
                  .map(([h, v]) => (
                    <p key={h}>
                      {h}:00 · {average(v)} {metric.field.unit} · {v.length} замеров
                    </p>
                  ))}
              </details>
            )}
            <details>
              <summary>Частота ответов · {answers.size}</summary>
              {Array.from(answers).map(([k, v]) => (
                <p key={k}>
                  {k} · {v}
                </p>
              ))}
            </details>
            {outcomes.length > 0 && (
              <details>
                <summary>Доля ответов «Да» по значениям метрики</summary>
                <select
                  aria-label="Поле для сравнения"
                  value={outcome?.key ?? ''}
                  onChange={(e) => selectOutcome(e.target.value)}
                >
                  <option value="">Выберите поле</option>
                  {outcomes.map((m) => (
                    <option key={m.key} value={m.key}>
                      {m.field.name}
                    </option>
                  ))}
                </select>
                {Array.from(completion).map(([k, v]) => (
                  <p key={k}>
                    {k} · {average(v)}%
                  </p>
                ))}
              </details>
            )}
          </>
        )}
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
                    templates: data.templates.filter((t) =>
                      obs.some((o) => o.version === t.version),
                    ),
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
