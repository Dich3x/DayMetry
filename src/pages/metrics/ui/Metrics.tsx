import { Link, useSearchParams } from 'react-router-dom'
import { ChartLine, Plus, SlidersHorizontal, PanelsTopLeft } from 'lucide-react'
import { latest, type Journal, type Template } from '@/entities/journal'
import { Mark } from '@/shared/ui/AppearancePicker'
import { Builder } from './Builder'
import './metrics.css'

type Props = { data: Journal; run: (t: Template) => void }

export function Metrics(props: Props) {
  const [params] = useSearchParams()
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
          <SlidersHorizontal size={17} /> Управление метриками
        </Link>
      </div>
      {manage ? <Builder key={params.toString()} {...props} /> : <Measurements {...props} />}
    </div>
  )
}

function Measurements({ data, run }: Props) {
  const forms = latest(data.templates)
  if (!forms.length && !data.observations.length)
    return (
      <section className="panel box empty-state">
        <ChartLine size={30} />
        <h2>Пока нет метрик</h2>
        <p>Создайте свой набор или выберите готовый шаблон для первого замера.</p>
        <div className="flex flex-wrap justify-center gap-3">
          <Link className="primary" to="/metrics?view=manage&new=1">
            <Plus size={18} />
            Создать набор
          </Link>
          <Link className="secondary" to="/templates">
            <PanelsTopLeft size={17} />
            Выбрать шаблон
          </Link>
        </div>
      </section>
    )
  return (
    <div className="stack">
      <section className="panel box stack">
        <div className="heading">
          <h2>Новый замер</h2>
          <Link className="link" to="/templates">
            Выбрать шаблон
          </Link>
        </div>
        <div>
          {forms.map((t) => (
            <button className="entry" key={t.id} onClick={() => run(t)}>
              <Mark item={t} />
              <span className="grow">
                <b>{t.name}</b>
                <small>{t.fields.map((f) => f.name).join(' · ')}</small>
              </span>
              <span className="link">Пройти опрос</span>
            </button>
          ))}
        </div>
      </section>
      <section className="panel box stack">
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
              </details>
            )
          })}
      </section>
    </div>
  )
}
