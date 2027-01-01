import { useState } from 'react'
import { Repeat2 } from 'lucide-react'
import {
  exhausted,
  createManualRepeat,
  repeatBlock,
  repeatLabel,
  update,
  type Journal,
  type Task,
} from '@/entities/journal'
import { useEditing } from '@/shared/lib/editing'

export function TaskRepeats({
  data,
  task,
  showPlanned,
}: {
  data: Journal
  task: Task
  showPlanned: () => void
}) {
  const canEdit = useEditing()
  const [saving, setSaving] = useState(false)
  const [error, warn] = useState('')
  const rule = task.repeat
  if (!rule) return null
  const reason = rule.mode === 'auto' && exhausted(rule) ? undefined : repeatBlock(data, task)

  async function create() {
    if (saving) return
    setSaving(true)
    let problem: string | undefined
    try {
      await update((d) => {
        problem = createManualRepeat(d, task, Date.now())
      })
      warn(problem ?? '')
      if (!problem) showPlanned()
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="mt-1">
      <div className="flex items-start gap-1 text-[var(--muted)] text-xs">
        <Repeat2 size={14} className="mt-0.5 shrink-0" />
        <span>{repeatLabel(rule, !!reason || task.status !== 'Готово')}</span>
      </div>
      {reason && <small>Повторы приостановлены. {reason}</small>}
      {canEdit && rule.mode === 'manual' && (
        <button
          type="button"
          className="link"
          disabled={saving || !!reason}
          aria-label={'Создать повтор ' + task.title}
          aria-description={reason}
          onClick={create}
        >
          Создать повтор
        </button>
      )}
      {error && <small role="alert">{error}</small>}
    </div>
  )
}
