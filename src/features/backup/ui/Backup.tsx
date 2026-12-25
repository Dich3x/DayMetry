import { useState } from 'react'
import { exportJournal, importJournal, restoreJournal, type Journal } from '@/entities/journal'
import { download } from '@/shared/lib/download'
import { useEditing } from '@/shared/lib/editing'

const title = 'Личный дневник'

export function Backup({ data }: { data: Journal }) {
  const editing = useEditing()
  const [error, setError] = useState('')
  async function backup() {
    download('daymetry-' + title + '.json', await exportJournal(data))
  }
  return (
    <section className="panel box stack">
      <h2>{title}</h2>
      <p>Данные хранятся в этом браузере. Скачивайте резервные копии перед очисткой данных сайта.</p>
      <small>Копия JSON включает страницы и файлы, доступные на этом устройстве.</small>
      <button
        className="secondary"
        onClick={() =>
          backup().catch(() =>
            setError('Не удалось создать копию. Проверьте доступность файлов и свободное место.'),
          )
        }
      >
        Скачать копию JSON
      </button>
      {editing && (
        <label>
          Восстановить из копии
          <input
            type="file"
            accept=".json"
            onChange={async (e) => {
              const f = e.target.files?.[0]
              e.target.value = ''
              if (!f) return
              try {
                const copy = importJournal(await f.text())
                if (
                  !confirm(
                    'Заменить дневник данными из копии? Записей занятий — ' +
                      copy.data.entries.length +
                      (copy.unavailable.length
                        ? '. В копии отсутствуют файлы — ' + copy.unavailable.length
                        : '') +
                      '. Сначала будет скачана текущая копия.',
                  )
                )
                  return
                await backup()
                await restoreJournal(copy.data, copy.files)
                setError('')
              } catch {
                setError('Не удалось восстановить копию. Проверьте формат и версию файла.')
              }
            }}
          />
        </label>
      )}
      {error && <p role="alert">{error}</p>}
    </section>
  )
}
