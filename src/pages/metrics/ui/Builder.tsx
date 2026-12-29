import { Plus, SlidersHorizontal } from 'lucide-react'
import { Link, useSearchParams } from 'react-router-dom'
import { AppearancePicker, Mark } from '@/shared/ui/AppearancePicker'
import { readAppearance } from '@/shared/lib/appearance'
import { QuestionEditor, newQuestion } from './QuestionEditor'
import { useState } from 'react'
import { Hint } from '@/shared/ui/Hint'
import {
  latest,
  exerciseLabels,
  removeTemplate,
  publishTemplate,
  score,
  kinds,
  template,
  makeField,
  type Template,
  type Field,
  update,
  type Journal,
} from '@/entities/journal'
// Keep each field's form controls mounted when its position changes.
// The template schema strips editorKey before storing the published version.
function draftField(field: Field) {
  return { ...field, editorKey: crypto.randomUUID() }
}
function createDraft(source: Template) {
  return { ...source, fields: source.fields.map(draftField) }
}

function editQuestions(f: Field) {
  if (f.exercise) return exerciseLabels[f.exercise]
  return f.questions
    .map((q) => [q.text, ...q.options.map((o) => o.label + '=' + o.score)].join(' | '))
    .join('\n')
}
function newDraft() {
  return createDraft({
    id: crypto.randomUUID(),
    name: '',
    fields: [],
    version: '',
    date: 0,
    comment: '',
  })
}

export function Builder({ data, run }: { data: Journal; run: (t: Template) => void }) {
  const [params, setParams] = useSearchParams()
  const id = params.get('set')
  const choose = (set: string) => setParams({ view: 'manage', set }, { replace: true })
  const forms = latest(data.templates)
  const current = forms.find((t) => t.id === id) ?? forms[0]
  const versions = data.templates.filter((t) => t.id === current?.id)
  const [draft, set] = useState(() => (params.has('new') ? newDraft() : undefined))

  const [error, warn] = useState('')
  async function remove() {
    const note = draft ? 'Вы убираете последнюю метрику. ' : ''
    if (
      !confirm(
        note +
          'Удалить набор «' +
          current.name +
          '» из метрик? Он будет отключён в занятиях и рекомендациях. Прошлые замеры и версии сохранятся.',
      )
    )
      return
    await update((d) => removeTemplate(d, current.id))
    set(undefined)
    setParams({ view: 'manage' }, { replace: true })
  }
  const change = (i: number, patch: Partial<Field>) =>
    set({ ...draft!, fields: draft!.fields.map((f, j) => (i === j ? { ...f, ...patch } : f)) })
  function cancel() {
    if (params.has('new')) setParams({}, { replace: true })
    set(undefined)
    warn('')
  }
  if (!draft && !current)
    return (
      <section className="panel box empty-state">
        <SlidersHorizontal size={30} />
        <h2>Пока нет наборов метрик</h2>
        <p>Объедините несколько показателей в один опрос или создайте набор с одной метрикой.</p>
        <div className="flex flex-wrap justify-center gap-3">
          <button className="primary" onClick={() => set(newDraft())}>
            <Plus size={18} />
            Создать набор
          </button>
          <Link className="secondary" to="/templates">
            Выбрать шаблон
          </Link>
        </div>
      </section>
    )
  if (!draft)
    return (
      <div className="stack">
        <section className="panel box stack">
          <div className="heading">
            <h2 className="flex items-center gap-2">
              <Mark item={current} />
              Мои наборы
            </h2>
            <button className="link" onClick={() => set(newDraft())}>
              <Plus size={16} /> Новый набор
            </button>
          </div>
          <select aria-label="Набор метрик" value={current.id} onChange={(e) => choose(e.target.value)}>
            {forms.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>
          <div className="metric-members">
            {current.fields.map((f) => (
              <div className="metric-member" key={f.name}>
                <Mark item={f} />
                <span>{f.name}</span>
                <small>{f.unit || f.kind}</small>
              </div>
            ))}
          </div>
          <div className="flex gap-3 flex-wrap">
            <button className="primary" onClick={() => run(current)}>
              Пройти опрос
            </button>
            <button className="secondary" onClick={() => set(createDraft(current))}>
              Изменить
            </button>
            <button
              className="link"
              onClick={() =>
                set(
                  createDraft({
                    ...current,
                    presetId: undefined,
                    presetRevision: undefined,
                    id: crypto.randomUUID(),
                    name: current.name + ' — копия',
                  }),
                )
              }
            >
              Создать копию
            </button>
            <button type="button" className="danger" onClick={remove}>
              Удалить набор
            </button>
          </div>
        </section>
        <section className="panel box stack">
          <h2>История версий</h2>
          {versions
            .slice()
            .reverse()
            .map((t) => (
              <details key={t.version}>
                <summary>
                  {t.date ? new Date(t.date).toLocaleString('ru') : ''} {t.comment}
                </summary>
                {t.fields.map((f) => (
                  <p className="whitespace-pre-line my-3" key={f.name}>
                    <b>{f.name}</b> · {f.kind}{' '}
                    {JSON.stringify(f) !== JSON.stringify(current.fields.find((x) => x.name === f.name))
                      ? '· отличается от текущей'
                      : ''}
                    <br />
                    {editQuestions(f)} {f.options.join(', ')}
                  </p>
                ))}
                {current !== t && (
                  <button
                    className="link"
                    onClick={() =>
                      update((d) =>
                        publishTemplate(d, {
                          ...t,
                          parent: current.version,
                          version: crypto.randomUUID(),
                          date: Date.now(),
                          comment: 'Восстановлено · ' + t.comment,
                        }),
                      )
                    }
                  >
                    Восстановить новой версией
                  </button>
                )}
              </details>
            ))}
        </section>
      </div>
    )
  return (
    <form
      data-editor
      className="stack"
      onSubmit={async (e) => {
        e.preventDefault()
        const inputs = new FormData(e.currentTarget)
        try {
          const name = draft.name.trim()
          if (
            !name ||
            forms.some((t) => t.id !== draft.id && t.name.toLowerCase() === name.toLowerCase())
          ) {
            warn('Введите уникальное название набора.')
            return
          }
          const names = new Set<string>()
          const fields = draft.fields.map((field, index) => {
            const f = { ...field, name: field.name.trim(), ...readAppearance(inputs, 'field' + index) }
            if (!f.name.trim() || names.has(f.name)) throw Error()
            if (
              f.kind === 'Вычисление' &&
              (!names.has(f.options[0]) ||
                !names.has(f.options[2]) ||
                !['+', '-'].includes(f.options[1]))
            )
              throw Error()
            names.add(f.name)
            if (
              f.kind.includes('вариант') &&
              (f.options.length < 2 ||
                f.options.some((s) => !s.trim()) ||
                new Set(f.options).size !== f.options.length)
            )
              throw Error()
            if (f.kind !== 'Тест') return f
            if (f.exercise) return { ...f, questions: [] }
            const questions = f.questions
            score(
              questions,
              questions.map(() => 0),
            )
            return { ...f, questions }
          })
          const t = template.parse({
            ...draft,
            name,
            ...readAppearance(inputs),
            fields,
            version: crypto.randomUUID(),
            parent: draft.id === current?.id ? draft.version : undefined,
            date: Date.now(),
            comment:
              inputs.get('comment') ||
              (draft.id === current?.id ? 'Изменение набора' : 'Первая версия'),
          })
          await update((d) => publishTemplate(d, t))
          choose(t.id)
          set(undefined)
          warn('')
        } catch {
          warn(
            'Проверьте уникальные имена полей, варианты ответов и баллы. Нужна хотя бы одна метрика.',
          )
        }
      }}
    >
      <h2>{draft.id === current?.id ? 'Изменить набор' : 'Новый набор метрик'}</h2>
      <label>
        Название набора
        <input required value={draft.name} onChange={(e) => set({ ...draft, name: e.target.value })} />
      </label>
      <Hint
        short="Набор объединяет одну или несколько метрик в опрос."
        detailed="Например, набор «Самочувствие» может объединять энергию и настроение. После прохождения опроса сохраняется замер значений."
      />
      <AppearancePicker value={draft} fallback="ChartLine" />
      {draft.fields.map((f, i) => (
        <div className="panel box stack metric-field-editor" key={f.editorKey}>
          <h3 className="metric-field-heading">Метрика {i + 1}</h3>
          <input
            required
            placeholder="Название метрики"
            value={f.name}
            onChange={(e) => change(i, { name: e.target.value })}
          />
          <AppearancePicker value={f} prefix={'field' + i} fallback="Target" />
          <select
            value={f.kind}
            onChange={(e) =>
              change(i, {
                exercise: undefined,
                kind: e.target.value as Field['kind'],
                questions:
                  e.target.value === 'Тест' && !f.questions.length ? [newQuestion()] : f.questions,
              })
            }
          >
            {kinds.map((k) => (
              <option key={k}>{k}</option>
            ))}
          </select>
          {f.kind === 'Тест' ? (
            <>
              <label>
                Формат теста
                <select
                  value={f.exercise ?? ''}
                  onChange={(e) => {
                    const exercise = e.target.value as Field['exercise']
                    change(i, {
                      exercise: exercise || undefined,
                      questions: exercise || f.questions.length ? f.questions : [newQuestion()],
                    })
                  }}
                >
                  <option value="">Вопросы с баллами</option>
                  {Object.entries(exerciseLabels).map(([id, label]) => (
                    <option key={id} value={id}>
                      {label}
                    </option>
                  ))}
                </select>
              </label>
              {!f.exercise && (
                <QuestionEditor
                  questions={f.questions}
                  change={(questions) => change(i, { questions })}
                />
              )}
            </>
          ) : f.kind.includes('вариант') || f.kind === 'Вычисление' ? (
            <label>
              {f.kind === 'Вычисление'
                ? 'Два предыдущих поля, например А,+,Б или А,-,Б'
                : 'Варианты через запятую'}
              <input
                required
                value={f.options.join(',')}
                onChange={(e) => change(i, { options: e.target.value.split(',').map((s) => s.trim()) })}
              />
            </label>
          ) : (
            <input
              placeholder="Единица измерения"
              value={f.unit}
              onChange={(e) => change(i, { unit: e.target.value })}
            />
          )}
          <button
            className="link"
            type="button"
            onClick={() => {
              if (draft.id === current?.id && draft.fields.length === 1) return void remove()
              if (
                draft.id === current?.id &&
                !confirm('Убрать метрику «' + f.name + '» из новой версии? Прошлые замеры сохранятся.')
              )
                return
              set({ ...draft, fields: draft.fields.filter((_, j) => i !== j) })
            }}
          >
            {draft.id === current?.id ? 'Удалить метрику' : 'Убрать поле'}
          </button>
        </div>
      ))}
      <button
        type="button"
        className="secondary"
        onClick={() =>
          set({ ...draft, fields: [...draft.fields, draftField({ ...makeField('Поле'), name: '' })] })
        }
      >
        + Добавить метрику
      </button>
      <input placeholder="Комментарий к версии" name="comment" />
      {error && <p role="alert">{error}</p>}
      <button className="primary">Опубликовать версию</button>
      <button type="button" onClick={cancel}>
        Отмена
      </button>
    </form>
  )
}
