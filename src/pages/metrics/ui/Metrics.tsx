import { Link } from 'react-router-dom'
import { ChartLine, Plus } from 'lucide-react'
import { latest, type Journal, type Template } from '@/entities/journal'
import { Mark } from '@/shared/ui/AppearancePicker'

export function Metrics({ data, run }: { data: Journal; run: (t: Template) => void }) {
  const forms = latest(data.templates)
  if (!forms.length && !data.observations.length)
    return (
      <section className="panel box empty-state">
        <ChartLine size={30} />
        <h2>Пока нет метрик</h2>
        <p>Создайте шаблон с нужными полями, чтобы записать первый замер.</p>
        <Link className="primary" to="/templates">
          <Plus size={18} />
          Создать шаблон
        </Link>
      </section>
    )
  return (
    <div className="stack">
      <section className="panel box stack">
        <div className="heading">
          <h2>Новый замер</h2>
          <Link className="link" to="/templates">
            Управлять шаблонами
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
