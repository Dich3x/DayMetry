import { Hint } from '@/shared/ui/Hint'
import { useState, useRef, useEffect } from 'react'
import { EyeOff, Network, Undo2 } from 'lucide-react'
import { Link } from 'react-router-dom'
import { Modal } from '@/shared/ui/Modal'
import { useEditing } from '@/shared/lib/editing'
import { update } from '../api/repository'
import type { Journal } from '../model/schema'
import {
  connections,
  visibility,
  completeData,
  kindNames,
  setHidden,
  type Identity,
} from '../model/visibility'

export function VisibilityActions({
  data,
  target,
  done,
}: {
  data: Journal
  target: Identity
  done?: () => void
}) {
  const mounted = useRef(false)
  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
    }
  }, [])
  const d = completeData(data)
  const [view, show] = useState<Identity>()
  const [preview, set] = useState<ReturnType<typeof setHidden>>()
  const [snapshot, capture] = useState<Journal>()
  const [error, warn] = useState('')
  const editing = useEditing()
  const c = view && connections(d, view)
  function close() {
    show(undefined)
    set(undefined)
    warn('')
  }
  function ask() {
    try {
      capture(d)
      set(setHidden(structuredClone(d), target, true))
      show(target)
    } catch (e) {
      warn((e as Error).message)
    }
  }
  async function change(hide: boolean) {
    let message = ''
    await update((current) => {
      if (JSON.stringify(current) !== JSON.stringify(snapshot)) {
        message = 'Данные изменились. Проверьте связи заново.'
        return
      }
      setHidden(current, target, hide)
    })
    if (message) {
      close()
      warn(message)
      return
    }
    close()
    if (mounted.current) done?.()
  }
  return (
    <div className="flex flex-wrap gap-3">
      <button className="link" type="button" onClick={() => show(target)}>
        <Network size={16} />
        Связи
      </button>
      {editing && done && (
        <button type="button" className="link" onClick={ask}>
          <EyeOff size={16} />
          Скрыть
        </button>
      )}
      {error && <p role="alert">{error}</p>}
      {c && (
        <Modal
          title={preview ? 'Скрыть «' + c.item.name + '»?' : 'Связи · ' + c.item.name}
          close={close}
        >
          <div className="stack">
            {preview ? (
              <>
                <p>
                  Объекты исчезнут из рабочих списков, календаря и рекомендаций. Связанные данные
                  сохранятся. Восстановить видимость можно в настройках.
                </p>
                <ul className="max-h-48 overflow-auto">
                  {preview.items.map((s, i) => (
                    <li key={i}>{s}</li>
                  ))}
                </ul>
                <small>
                  Планов — {preview.plans} · целей — {preview.goals} · записей — {preview.entries}
                </small>
                <p>Скрытие не меняет приватность и не исключает объект из публичного файла.</p>
                <button type="button" className="primary" onClick={() => change(true)}>
                  Подтвердить скрытие
                </button>
                <button type="button" className="link" onClick={() => set(undefined)}>
                  Посмотреть связи
                </button>
              </>
            ) : (
              <>
                {c.item.reason && <small>{c.item.reason}</small>}
                {c.linked.map((x) => (
                  <button
                    type="button"
                    className="link text-left"
                    key={x.kind + x.id}
                    onClick={() => show({ kind: x.kind, id: x.id })}
                  >
                    {kindNames[x.kind]} · {x.name}
                    {x.reason ? ' (скрыто)' : ''} →
                  </button>
                ))}
                {!c.linked.length && (
                  <p>Прямых связей с группами, занятиями, проектами и задачами нет.</p>
                )}
                {c.pages.map((p) => (
                  <Link
                    className="link"
                    key={p.id}
                    to={'/projects?' + new URLSearchParams({ project: p.projectId, page: p.id })}
                    onClick={close}
                  >
                    Страница · {p.title}
                  </Link>
                ))}
                {c.plans.map((p) => (
                  <p key={p.id}>План · {p.name}</p>
                ))}
                {c.goals.map((g) => (
                  <p key={g.id}>
                    Цель · {g.amount} {g.unit} · {g.period}
                  </p>
                ))}
                {c.templates.map((t) => (
                  <Link
                    className="link"
                    to={'/metrics?view=manage&set=' + encodeURIComponent(t.id)}
                    onClick={close}
                    key={t.version}
                  >
                    Метрики · {t.name}
                  </Link>
                ))}
                <details>
                  <summary>Записи дневника · {c.records.length}</summary>
                  {c.records.map((e) => (
                    <p key={e.id}>
                      {e.date} · {e.activity.title} · {e.duration} мин
                    </p>
                  ))}
                </details>
                {view !== target && (
                  <button type="button" className="secondary" onClick={() => show(target)}>
                    К исходному объекту
                  </button>
                )}
              </>
            )}
            <button type="button" className="secondary" onClick={close}>
              {preview ? 'Отмена' : 'Закрыть окно'}
            </button>
          </div>
        </Modal>
      )}
    </div>
  )
}

export function HiddenItems({ data }: { data: Journal }) {
  const items = [...visibility(data).items.values()].filter((x) => x.reason)
  const editing = useEditing()
  return (
    <section className="panel box stack">
      <p>
        Скрытие убирает элементы из рабочих списков. Если объект скрыт из-за связи, сначала верните
        видимость его группы, занятия, проекта или основной задачи.
      </p>
      <Hint short="Здесь перечислены скрытые объекты и их связи." detailed="Здесь можно проверить, почему объект скрыт. Например, задача может отсутствовать в рабочих списках, если скрыт её проект." />
      {!items.length && <small>Скрытых объектов пока нет.</small>}
      {items.map((item) => (
        <div key={item.kind + item.id} className="entry flex-wrap">
          <div className="grow">
            <strong>
              {kindNames[item.kind]} · {item.name}
            </strong>
            <small>{item.reason}</small>
          </div>
          <VisibilityActions data={data} target={item} />
          {editing && item.row.hidden && (
            <button
              className="secondary"
              onClick={() =>
                update((d) => {
                  setHidden(d, item, false)
                })
              }
            >
              <Undo2 size={16} />
              Показать
            </button>
          )}
        </div>
      ))}
    </section>
  )
}
