import { useState } from 'react'
import { CircleCheck, LockKeyhole, Play, RotateCcw } from 'lucide-react'
import { changeProjectState, update, type Project } from '@/entities/journal'
import { useEditing } from '@/shared/lib/editing'

export function ProjectActions({ project, reason }: { project: Project; reason?: string }) {
  const canEdit = useEditing()
  const [saving, setSaving] = useState(false)
  const [error, warn] = useState('')
  if (!canEdit) return null
  const done = project.state === 'Завершён'
  async function change(state: 'Активен' | 'Завершён') {
    if (saving) return
    setSaving(true)
    let problem: string | undefined
    try {
      await update((data) => {
        problem = changeProjectState(data, project, state)
      })
      warn(problem ?? '')
    } finally {
      setSaving(false)
    }
  }
  return (
    <div>
      <div className="flex flex-wrap gap-x-4 gap-y-1">
        {project.state !== 'Активен' && (
          <button type="button" className="link" disabled={saving} onClick={() => change('Активен')}>
            {done ? <RotateCcw size={15} /> : <Play size={15} />}
            {done ? 'Вернуть в работу' : project.state === 'Пауза' ? 'Возобновить' : 'Начать проект'}
          </button>
        )}
        {!done && (
          <button
            type="button"
            className="link"
            disabled={saving || !!reason}
            aria-description={reason}
            onClick={() => change('Завершён')}
          >
            {reason ? <LockKeyhole size={15} /> : <CircleCheck size={15} />}
            Завершить проект
          </button>
        )}
      </div>
      {!done && reason && <small>{reason}</small>}
      {error && <small role="alert">{error}</small>}
    </div>
  )
}
