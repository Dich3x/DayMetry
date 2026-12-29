import { useState } from 'react'
import {
  VisibilityActions,
  tasksForCompletion,
  completeData,
  project,
  projectStateLabels,
  workedProjectIds,
  requiredWork,
  completionReason,
  saveProject,
  update,
  deleteProject,
  attachments,
  type Journal,
  type Project,
} from '@/entities/journal'
import { AppearancePicker } from '@/shared/ui/AppearancePicker'
import { Hint } from '@/shared/ui/Hint'
import './projects.css'
import { readAppearance } from '@/shared/lib/appearance'
export function ProjectEditor({
  data,
  initial,
  close,
}: {
  data: Journal
  initial?: Project
  close: (id?: string | null) => void
}) {
  const [error, warn] = useState('')
  const [openedState] = useState(initial?.state)
  const started = initial && workedProjectIds(completeData(data).tasks).has(initial.id)
  const reason =
    initial && initial.state !== 'Завершён'
      ? completionReason(requiredWork(tasksForCompletion(data)).projects.get(initial.id))
      : undefined
  return (
    <form
      data-editor
      className="panel box stack project-editor"
      onSubmit={async (e) => {
        e.preventDefault()
        if (openedState !== initial?.state)
          return warn('Статус проекта изменился. Откройте проект заново.')
        const fd = new FormData(e.currentTarget)
        if (!fd.has('state') && reason) return warn(reason)
        const result = project.safeParse({
          ...Object.fromEntries(fd),
          private: fd.has('private'),
          ...readAppearance(fd),
          id: initial?.id ?? crypto.randomUUID(),
          name: String(fd.get('name')).trim(),
        })
        if (!result.success) return warn('Укажите название проекта.')
        const item = result.data
        if (item.until && item.from > item.until) return warn('Проверьте сроки проекта.')
        let problem: string | undefined
        await update((d) => {
          if (initial && d.projects.find((p) => p.id === item.id)?.state !== openedState) {
            problem = 'Статус проекта изменился. Откройте проект заново.'
            return
          }
          problem = saveProject(d, item)
        })
        if (problem) return warn(problem)
        close(item.id)
      }}
    >
      {initial && (
        <VisibilityActions
          data={data}
          target={{ kind: 'project', id: initial.id }}
          done={() => close(null)}
        />
      )}
      <h2>{initial ? 'Изменить проект' : 'Новый проект'}</h2>
      <section className="project-editor-section stack" aria-label="Основная информация">
        <h3>Основная информация</h3>
        <label>
          Название проекта
          <input required name="name" defaultValue={initial?.name} />
        </label>
        <label>
          Цель
          <input name="goal" defaultValue={initial?.goal} />
        </label>
        <Hint
          short="Сформулируйте цель проекта."
          detailed="Цель помогает понять, для чего нужен проект и какой результат ожидается. Например, «Изучить алгоритмы и разработать собственные модели»."
        />
      </section>
      <section className="project-editor-section stack" aria-label="Оформление">
        <h3>Оформление</h3>
        <AppearancePicker value={initial} fallback="Folder" />
      </section>
      <section className="project-editor-section stack" aria-label="Параметры проекта">
        <h3>Параметры проекта</h3>
        <div className="fields">
          <label>
            Занятие
            <select name="activity" defaultValue={initial?.activity}>
              <option value="">Без занятия</option>
              {data.catalog.map((a) => (
                <option key={a.title}>{a.title}</option>
              ))}
            </select>
          </label>
          <label>
            Статус
            <select name="state" defaultValue={openedState ?? 'Не начат'} aria-description={reason}>
              {project.shape.state.options.map((s) => (
                <option
                  key={s}
                  value={s}
                  disabled={(s === 'Завершён' && !!reason) || (s === 'Не начат' && started)}
                >
                  {projectStateLabels[s]}
                </option>
              ))}
            </select>
          </label>
        </div>
        {reason && <p className="text-sm">Проект пока нельзя завершить. {reason}</p>}
      </section>
      <section className="project-editor-section stack" aria-label="Сроки">
        <h3>Сроки</h3>
        <div className="fields">
          <label>
            Начало
            <input type="date" name="from" defaultValue={initial?.from} />
          </label>
          <label>
            Завершение
            <input type="date" name="until" defaultValue={initial?.until} />
          </label>
        </div>
      </section>
      <section className="project-editor-section stack" aria-label="Приватность">
        <h3>Приватность</h3>
        <label className="choice">
          <input
            type="checkbox"
            name="private"
            defaultChecked={initial ? !!initial.private : data.defaultPrivate}
          />
          Приватный проект
        </label>
        <small>
          При экспорте общедоступных данных исключаются проект, все его задачи, страницы и файлы.
        </small>
      </section>
      {error && <p role="alert">{error}</p>}
      <div className="project-editor-actions">
        <button className="primary">Сохранить проект</button>
        <button type="button" onClick={() => close()}>
          Отмена
        </button>
      </div>
      {initial && (
        <button
          type="button"
          className="danger"
          onClick={async () => {
            const pages = data.projectPages.filter((p) => p.projectId === initial.id)
            if (
              !confirm(
                'Удалить проект «' +
                  initial.name +
                  '»? Будут удалены все его страницы (' +
                  pages.length +
                  ') и их файлы (' +
                  attachments(pages).length +
                  '). Задачи останутся без проекта. История сохранится.',
              )
            )
              return
            await deleteProject(initial.id)
            close(null)
          }}
        >
          Удалить проект
        </button>
      )}
    </form>
  )
}
