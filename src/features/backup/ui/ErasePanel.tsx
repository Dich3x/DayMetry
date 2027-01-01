import { useState } from 'react'
import { Trash2 } from 'lucide-react'
import { Modal } from '@/shared/ui/Modal'
import { clearDiary, eraseText, useRevisionCount, type Journal, attachments } from '@/entities/journal'
import { backup } from './Backup'
type Mode = keyof typeof eraseText
const names = { journal: 'Очистить журнал', all: 'Очистить журнал и конфигурацию' }
export function ErasePanel({ data }: { data: Journal }) {
  const count = useRevisionCount()
  const [request, open] = useState<{ mode: Mode; source: Journal; total: number; removed: number }>()
  const [text, type] = useState(''),
    [error, warn] = useState(''),
    [busy, wait] = useState(false)
  const all = request?.mode === 'all'
  const d = request?.source ?? data
  function close() {
    if (!busy) open(undefined)
  }
  async function run(remove: boolean) {
    if (!request || busy) return
    wait(true)
    warn('')
    try {
      if (remove) {
        await clearDiary(d, request.mode, text, request.total)
        open(undefined)
      } else await backup(d)
    } catch (e) {
      warn(e instanceof Error ? e.message : 'Не удалось завершить операцию.')
    } finally {
      wait(false)
    }
  }
  return (
    <section className="panel box stack erase-panel">
      <h2>Очистка дневника</h2>
      <small>
        Удаление затрагивает этот браузер и отключает синхронизацию. Уже скачанные файлы и копии на
        сервере сохранятся.
      </small>
      {(['journal', 'all'] as const).map((mode) => (
        <button
          key={mode}
          className="secondary erase"
          disabled={!count}
          onClick={() => {
            if (!count) return
            warn('')
            type('')
            open({
              mode,
              source: data,
              total: count.total,
              removed: mode === 'all' ? count.total : count.journal,
            })
          }}
        >
          <Trash2 size={16} />
          {names[mode]}
        </button>
      ))}
      {request && (
        <Modal title={names[request.mode] + '?'} close={close}>
          <div className="stack">
            <p>
              Будут безвозвратно удалены записи занятий ({d.entries.length}), дни ({d.days.length}),
              замеры ({d.observations.length}), таймеры ({d.pausedTimers.length + Number(!!d.timer) + Number(!!d.activityTimer)}) и
              версии ({request.removed}).
            </p>
            {all ? (
              <p>
                Исчезнут также проекты ({d.projects.length}), задачи ({d.tasks.length}), страницы (
                {d.projectPages.length}), файлы ({attachments(d.projectPages).length}), все настройки и
                архивные вложения.
              </p>
            ) : (
              <p>
                Прогресс задач, проектов, повторений и планов сбросится. Конфигурация, страницы, файлы и
                история конфигурации сохранятся.
              </p>
            )}
            <strong>
              Отменить удаление через журнал нельзя. Синхронизация отключится. Серверная копия
              сохранится.
            </strong>
            <button className="secondary" disabled={busy} onClick={() => run(false)}>
              Скачать резервную копию
            </button>
            <label>
              Для подтверждения введите <b>{eraseText[request.mode]}</b>
              <input autoComplete="off" value={text} onChange={(e) => type(e.target.value)} />
            </label>
            {error && <p role="alert">{error}</p>}
            <div className="flex flex-wrap gap-3">
              <button className="secondary" disabled={busy} onClick={close}>
                Отмена
              </button>
              <button
                type="button"
                className="primary erase-confirm"
                disabled={busy || text !== eraseText[request.mode]}
                onClick={() => run(true)}
              >
                Удалить
              </button>
            </div>
          </div>
        </Modal>
      )}
    </section>
  )
}
