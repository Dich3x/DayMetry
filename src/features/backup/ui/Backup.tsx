import { useState } from 'react'
import {
  exportJournal,
  importJournal,
  demo,
  mode,
  restoreJournal,
  type Journal,
} from '@/entities/journal'
import { download } from '@/shared/lib/download'
export function Backup({ data }: { data: Journal }) {
  const [error, setError] = useState('')
  async function backup() {
    download('daymetry-' + mode + '.json', await exportJournal(data))
  }
  return (
    <section className="panel box stack">
      <h2>{mode}</h2>
      <p>
        {demo
          ? 'Вымышленные примеры. Для своих записей откройте отдельный личный дневник.'
          : 'Данные хранятся в этом браузере. Скачивайте резервные копии перед очисткой данных сайта.'}
      </p>
      <button
        className="primary"
        onClick={() => {
          localStorage.setItem('profile', demo ? 'personal' : 'demo')
          location.hash = '/'
          location.reload()
        }}
      >
        {demo ? 'Открыть личный дневник' : 'Посмотреть демо'}
      </button>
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
      {error && <p role="alert">{error}</p>}
    </section>
  )
}
