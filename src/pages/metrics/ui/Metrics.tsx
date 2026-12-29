import { Link, useSearchParams } from 'react-router-dom'
import { ChartLine, Plus, SlidersHorizontal, PanelsTopLeft } from 'lucide-react'
import { useState } from 'react'
import {
  latest,
  measurements,
  update,
  reviseObservation,
  type Journal,
  type Template,
  type Observation,
} from '@/entities/journal'
import { Survey } from '@/features/check-in'
import { useEditing } from '@/shared/lib/editing'
import { Modal } from '@/shared/ui/Modal'
import { Mark } from '@/shared/ui/AppearancePicker'
import { Builder } from './Builder'
import './metrics.css'
import { Hint } from '@/shared/ui/Hint'

type Props = { data: Journal; run: (t: Template) => void }

export function Metrics(props: Props) {
  const [params] = useSearchParams()
  const editing = useEditing()
  if (!editing) return <Measurements {...props} />
  const manage = params.get('view') === 'manage'
  return (
    <div className="stack">
      <div className="metric-views" role="group" aria-label="Разделы метрик">
        <Link to="/metrics" aria-current={!manage ? 'page' : undefined}>
          <ChartLine size={17} /> Замеры
        </Link>
        <Link
          to={manage ? '/metrics?' + params.toString() : '/metrics?view=manage'}
          aria-current={manage ? 'page' : undefined}
        >
          <SlidersHorizontal size={17} /> Настройка метрик
        </Link>
      </div>
      {manage ? <Builder key={params.toString()} {...props} /> : <Measurements {...props} />}
    </div>
  )
}

function Measurements({ data, run }: Props) {
  const forms = latest(data.templates)
  const readings = measurements(data)
  const editing = useEditing()
  const [draft, setDraft] = useState<Observation>()
  const version = data.templates.find((t) => t.version === draft?.version)
  return (
    <div className="stack">
      {!forms.length ? (
        <section className="panel box empty-state">
          <ChartLine size={30} />
          <h2>Пока нет метрик</h2>
          <p>
            {editing
              ? 'Создайте свой набор или выберите готовый шаблон для первого замера.'
              : 'Включите редактирование, чтобы добавить набор метрик.'}
          </p>
          <div className="flex flex-wrap justify-center gap-3">
            {editing && (
              <Link className="primary" to="/metrics?view=manage&new=1">
                <Plus size={18} />
                Создать набор
              </Link>
            )}
            <Link className="secondary" to="/templates">
              <PanelsTopLeft size={17} />
              {editing ? 'Выбрать шаблон' : 'Посмотреть шаблоны'}
            </Link>
          </div>
        </section>
      ) : (
        <section className="panel box stack">
          <div className="heading">
            <h2>Новый замер</h2>
            {editing && (
              <Link className="link" to="/templates">
                Выбрать шаблон
              </Link>
            )}
          </div>
          <Hint short="Последние значения метрик в каждом наборе." detailed="Набор объединяет показатели. Здесь показано последнее совместимое измерение каждого показателя. Прочерк означает, что замера ещё нет; 0 — записанное значение." />
          <div>
            {forms.map((t) => (
              <button className="entry metric-set-entry" key={t.id} onClick={() => run(t)}>
                <span className="metric-set-icon"><Mark item={t} size={22} /></span>
                <span className="grow">
                  <b>{t.name}</b>
                  <span className="metric-set-values">
                    {readings.filter((m) => m.form.id === t.id).map((m) => {
                      const sample = m.samples.at(-1)
                      return (
                        <span className="metric-value" key={m.key}>
                          <small>{m.field.name}</small>
                          <span className="metric-value-number" data-empty={!sample || undefined}>
                            {sample ? sample.value : '—'}
                            {sample && m.field.unit && <span className="metric-value-unit"> {m.field.unit}</span>}
                          </span>
                        </span>
                      )
                    })}
                  </span>
                </span>
                <span className="link metric-set-action">Пройти опрос</span>
              </button>
            ))}
          </div>
        </section>
      )}
      <section className="panel box stack metric-history">
        <h2>История замеров</h2>
        {!data.observations.length && <p>Замеров пока нет.</p>}
        {data.observations
          .slice()
          .reverse()
          .map((o) => {
            const version = data.templates.find((t) => t.version === o.version)
            return (
              <details key={o.id}>
                <summary>
                  {new Date(o.at).toLocaleString('ru')} · {o.event} · {o.method}
                </summary>
                {version && (
                  <small>
                    {version.name} · {version.comment}
                  </small>
                )}
                {Object.entries(o.results).map(([k, v]) => (
                  <p key={k}>
                    {k} — {v}
                  </p>
                ))}
                {editing && (
                  <div className="flex flex-wrap items-center gap-3 mt-2">
                    {version && (
                      <button className="link" onClick={() => setDraft(o)}>
                        Изменить замер
                      </button>
                    )}
                    <button
                      className="danger"
                      onClick={async () => {
                        if (
                          !confirm(
                            'Удалить замер «' +
                              o.event +
                              '» от ' +
                              new Date(o.at).toLocaleString('ru') +
                              '? Остальные замеры и занятия сохранятся.',
                          )
                        )
                          return
                        await update((d) => {
                          d.observations = d.observations.filter((row) => row.id !== o.id)
                        })
                      }}
                    >
                      Удалить замер
                    </button>
                  </div>
                )}
              </details>
            )
          })}
      </section>
      {editing && draft && version && (
        <Modal title="Изменить замер" close={() => setDraft(undefined)}>
          <Survey
            form={version}
            event={draft.event}
            initial={draft}
            done={async (answer) => {
              await update((d) => reviseObservation(d, answer))
              setDraft(undefined)
            }}
          />
        </Modal>
      )}
    </div>
  )
}
