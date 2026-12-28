import { useState } from 'react'
import { Copy, RotateCcw } from 'lucide-react'
import {
  reopenReason,
  reopenTask,
  taskHistory,
  update,
  type Journal,
  type Task,
  type TaskHistory,
} from '@/entities/journal'
import { useEditing } from '@/shared/lib/editing'
import { Modal } from '@/shared/ui/Modal'

export function CompletedTaskActions({
  data,
  task,
  copy,
  returned,
}: {
  data: Journal
  task: Task
  copy: () => void
  returned: () => void
}) {
  const canEdit = useEditing()
  const [history, preview] = useState<TaskHistory>()
  const [error, warn] = useState('')
  const [saving, setSaving] = useState(false)
  const deleting = history && (history.entryCount > 0 || history.observationCount > 0)
  const hasHistory = deleting || history?.hasShared || history?.hasMarks

  function request() {
    const reason = reopenReason(data, task)
    warn(reason ?? '')
    if (!reason) preview(taskHistory(data, task))
  }

  function cancel() {
    if (saving) return
    preview(undefined)
    warn('')
  }

  async function confirm() {
    if (!history || saving) return
    setSaving(true)
    let problem: string | undefined
    try {
      await update((d) => {
        problem = reopenTask(d, history)
      })
      if (problem) return warn(problem)
      preview(undefined)
      returned()
    } catch {
      warn('Не удалось вернуть задачу. Попробуйте ещё раз.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <>
      <div className="flex flex-wrap gap-x-4 mt-1">
        <button
          type="button"
          className="link"
          disabled={!canEdit}
          aria-label={'Вернуть ' + task.title}
          aria-description="Отменить завершение с удалением истории"
          aria-haspopup="dialog"
          onClick={request}
        >
          <RotateCcw size={14} /> Вернуть
        </button>
        <button
          type="button"
          className="link"
          disabled={!canEdit}
          aria-label={'Копировать ' + task.title}
          onClick={copy}
        >
          <Copy size={14} /> Копировать
        </button>
      </div>
      {!history && error && <small role="alert">{error}</small>}
      {canEdit && history && (
        <Modal title="Отменить завершение?" close={cancel}>
          <div className="stack">
            <p>«{history.title}» вернётся в список «Не начаты».</p>
            {deleting && (
              <p>
                История работы над задачей будет удалена безвозвратно.
                <small className="mt-1">
                  {[
                    history.entryCount && 'Записей к удалению · ' + history.entryCount,
                    history.observationCount && 'Замеров · ' + history.observationCount,
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </small>
              </p>
            )}
            {history.hasShared && (
              <p>Из общих записей уберём только связь с задачей. Их время сохранится.</p>
            )}
            {history.hasMarks && <p>Отметки о выполнении в календаре сбросятся. План останется.</p>}
            {hasHistory && (
              <button type="button" className="secondary" disabled={saving} onClick={copy}>
                <Copy size={16} /> Копировать и сохранить историю
              </button>
            )}
            <button
              type="button"
              className={hasHistory ? 'danger' : 'primary'}
              disabled={saving}
              onClick={confirm}
            >
              {hasHistory ? 'Удалить историю и вернуть' : 'Вернуть задачу'}
            </button>
            <button type="button" className="link" disabled={saving} onClick={cancel}>
              Отмена
            </button>
            {error && <p role="alert">{error}</p>}
          </div>
        </Modal>
      )}
    </>
  )
}
