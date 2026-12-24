import { useState } from 'react'
import { z } from 'zod'
import { demo, mode, update, validate, type Journal } from '@/entities/journal'
import { download } from '../../../shared/lib/download'
export function Backup({ data }: { data: Journal }) {
  const [error, setError] = useState('')
  function backup() {
    download('daymetry-' + mode + '.json', JSON.stringify({ version: 1, data }, null, 2))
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
      <button className="secondary" onClick={backup}>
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
              const copy = z
                .object({ version: z.literal(1), data: z.unknown().transform(validate) })
                .parse(JSON.parse(await f.text()))
              if (
                !confirm(
                  'Заменить дневник данными из копии? Записей занятий — ' +
                    copy.data.entries.length +
                    '. Сначала будет скачана текущая копия.',
                )
              )
                return
              backup()
              await update((d) => Object.assign(d, copy.data))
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
