import { Hint } from '@/shared/ui/Hint'
import { download } from '@/shared/lib/download'
import { NotionPanel } from './NotionPanel'
import { useEffect, useState } from 'react'
import {
  exportJournal,
  connect,
  synchronize,
  resolveConflict,
  useSyncState,
  validate,
  type Journal,
  endpoint,
} from '@/entities/journal'

export function useSync() {
  const meta = useSyncState()
  useEffect(() => {
    if (!meta || meta.conflict) return
    const run = () => void synchronize()
    const t = setTimeout(run, 800)
    const interval = setInterval(run, meta.error ? 60000 : 30000)
    window.addEventListener('focus', run)
    window.addEventListener('online', run)
    return () => {
      clearTimeout(t)
      clearInterval(interval)
      window.removeEventListener('focus', run)
      window.removeEventListener('online', run)
    }
  }, [meta?.endpoint, meta?.pending, !!meta?.error, !!meta?.conflict])
}
export function SyncPanel({ data }: { data: Journal }) {
  const meta = useSyncState()
  const [error, warn] = useState('')
  return (
    <section className="panel box stack">
      <h2>Синхронизация устройств</h2>
      {!meta ? (
        <form
          className="stack"
          onSubmit={async (e) => {
            e.preventDefault()
            try {
              const url = endpoint(String(new FormData(e.currentTarget).get('server')))
              if (
                confirm('Передавать весь личный дневник, включая сведения о здоровье, на ' + url + '?')
              )
                await connect(url)
            } catch {
              warn('Проверьте HTTPS-адрес сервера.')
            }
          }}
        >
          <small>
            Отключена. Для подключения потребуется свой сервер DayMetry с активной авторизацией. Ему
            будут доступны записи дневника, тексты страниц проектов и названия файлов. Сами файлы
            остаются на устройстве.
          </small>
          <input type="url" required name="server" placeholder="https://…" aria-label="Адрес API" />
          <Hint short="Введите HTTPS-адрес вашего сервера." detailed="Введите HTTPS-адрес сервера DayMetry, который вы настроили для своего дневника. После подключения обмен будет происходить через этот сервер." />
          {error && <p role="alert">{error}</p>}
          <button className="secondary">Подключить сервер</button>
        </form>
      ) : (
        <>
          <p>{meta.endpoint}</p>
          <small>
            {meta.at
              ? 'Обмен · ' + new Date(meta.at).toLocaleString('ru')
              : 'Нет подтверждённых обновлений'}{' '}
            {meta.pending && '· Ожидается отправка'}
          </small>
          {meta.error && <p role="alert">{meta.error}</p>}
          {meta.conflict ? (
            <div className="stack">
              {error && <p role="alert">{error}</p>}
              <h3>Дневник изменён на двух устройствах</h3>
              <p>Выберите версию целиком. Вторая версия будет скачана отдельным файлом.</p>
              {[false, true].map((remote) => {
                const copy = remote ? validate(meta.conflict!.data) : data
                return (
                  <button
                    key={String(remote)}
                    className="secondary"
                    onClick={async () => {
                      if (!confirm('Подтвердить замену другой версии дневника?')) return
                      try {
                        const other = remote ? data : validate(meta.conflict!.data)
                        download('other-version.json', await exportJournal(other, 'full', {}, true))
                        await resolveConflict(remote)
                        warn('')
                      } catch {
                        warn('Не удалось сохранить копию и заменить дневник. Повторите попытку.')
                      }
                    }}
                  >
                    {remote ? 'Сервер' : 'Это устройство'} · {copy.entries.length} записей{' '}
                    {[copy.timer?.activity.title, copy.activityTimer?.activity.title]
                      .filter(Boolean)
                      .join(' · ')}
                  </button>
                )
              })}
            </div>
          ) : (
            <button className="link" onClick={synchronize}>
              Обновить сейчас
            </button>
          )}
          {!meta.conflict && <NotionPanel server={meta.endpoint} data={data} />}
          <button className="secondary" onClick={() => connect()}>
            Отключить сервер
          </button>
        </>
      )}
    </section>
  )
}
