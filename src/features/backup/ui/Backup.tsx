import { Hint } from '@/shared/ui/Hint'
import { useState } from 'react'
import {
  exportJournal,
  readArchive,
  applyImport,
  importOptions,
  importPreview,
  attachments,
  type Copy,
  type ExportKind,
  type ImportMode,
  type Journal,
  forExport,
} from '@/entities/journal'
import { download } from '@/shared/lib/download'
import { useEditing } from '@/shared/lib/editing'
import { Modal } from '@/shared/ui/Modal'
const labels = {
  full: 'Резервная копия',
  configuration: 'Конфигурация',
  public: 'Экспорт общедоступных данных',
}
function summary(d: Journal) {
  return [
    'Групп — ' + Object.keys(d.customGroups).length,
    'занятий — ' + d.catalog.length,
    'проектов — ' + d.projects.length,
    'задач — ' + d.tasks.length,
    'страниц — ' + d.projectPages.length,
    'вложений — ' + attachments(d.projectPages).length,
    'записей — ' + d.entries.length,
    'замеров — ' + d.observations.length,
  ].join(', ')
}
export async function backup(data: Journal) {
  download('daymetry-дневник.json', await exportJournal(data))
}
export function Backup({ data, advanced = false }: { data: Journal; advanced?: boolean }) {
  const editing = useEditing()
  const [kind, pick] = useState<ExportKind>()
  const [pages, setPages] = useState(false),
    [files, setFiles] = useState(false)
  const [copy, setCopy] = useState<Copy>()
  const [mode, choose] = useState<ImportMode>('replace')
  const [selected, select] = useState(new Set<string>())
  const [busy, wait] = useState(false),
    [error, warn] = useState(''),
    [notice, info] = useState('')
  function close() {
    setCopy(undefined)
    pick(undefined)
    setFiles(false)
    setPages(false)
    select(new Set())
  }
  async function run(action: () => Promise<void>) {
    wait(true)
    warn('')
    info('')
    try {
      await action()
    } catch (e) {
      warn(
        e instanceof Error && e.name === 'Error'
          ? e.message
          : 'Не удалось обработать копию. Проверьте формат, версию файла и свободное место.',
      )
    } finally {
      wait(false)
    }
  }
  async function restore(input: Copy, method: ImportMode) {
    await backup(data)
    await applyImport(data, input, method, selected)
    close()
    info('Импорт завершён. Предыдущая версия доступна в журнале.')
  }
  const options = { pages, files }
  const outgoing = kind && forExport(data, kind, options)
  const alert = error && <p role="alert">{error}</p>
  return (
    <section className="panel box stack">
      <h2>{advanced ? 'Обмен данными' : 'Резервное копирование и обмен данными'}</h2>
      <small>
        Резервная копия содержит записи дневника, настройки, задачи, проекты и доступные файлы, включая приватные данные. Храните её в безопасном месте.
      </small>
      <Hint short="Скачайте копию перед переносом дневника." detailed="Скачайте копию, если хотите перенести дневник на другое устройство. Чтобы загрузить её там, воспользуйтесь импортом JSON." />
      <button
        className="secondary"
        disabled={busy}
        onClick={() => (advanced ? pick('full') : run(() => backup(data)))}
      >
        {advanced ? 'Скачать резервную копию' : 'Скачать копию JSON'}
      </button>
      <div className="flex flex-wrap gap-2">
        <button className="secondary" onClick={() => pick('configuration')}>
          Скачать конфигурацию
        </button>
        <button className="primary" onClick={() => pick('public')}>
          Поделиться
        </button>
      </div>
      {editing && (
        <label>
          Восстановить из копии
          <input
            disabled={busy}
            type="file"
            accept=".json,application/json"
            onChange={(e) => {
              const f = e.target.files?.[0]
              e.target.value = ''
              if (f)
                void run(async () => {
                  const input = await readArchive(await f.text())
                  if (!advanced && input.kind === 'full') {
                    if (
                      confirm(
                        'Заменить дневник данными из копии? ' +
                          summary(input.data) +
                          '. Отсутствующих файлов — ' +
                          input.unavailable.length +
                          '. Сначала будет скачана текущая копия.',
                      )
                    )
                      await restore(input, 'replace')
                  } else {
                    choose(input.kind === 'full' ? 'replace' : 'merge')
                    setCopy(input)
                  }
                })
            }}
          />
        </label>
      )}
      {notice && <p role="status">{notice}</p>}
      {!kind && !copy && alert}
      {kind && (
        <Modal title={labels[kind]} close={close}>
          <div className="stack">
            {kind === 'public' ? (
              <>
                <p>
                  Публичные проекты и задачи, включая скрытые. Без истории, приватных объектов и
                  результатов.
                </p>
                <label className="choice">
                  <input
                    type="checkbox"
                    checked={pages}
                    onChange={(e) => {
                      setPages(e.target.checked)
                      setFiles(false)
                    }}
                  />
                  Включить страницы публичных проектов
                </label>
                {pages && (
                  <label className="choice">
                    <input
                      type="checkbox"
                      checked={files}
                      onChange={(e) => setFiles(e.target.checked)}
                    />
                    Включить файлы со страниц
                  </label>
                )}
                <small>
                  Проверьте названия, тексты и поля исполнителей. Личные сведения в произвольном тексте
                  останутся в файле.
                </small>
              </>
            ) : (
              <p>
                Включает приватные и скрытые данные, файлы и{' '}
                {kind === 'full' ? 'историю обеих веток' : 'историю конфигурации'}. Не передавайте этот
                файл другим людям.
              </p>
            )}
            {outgoing && (
              <>
                <p>{summary(outgoing)}</p>
                {kind === 'public' && (
                  <details>
                    <summary>Посмотреть состав файла</summary>
                    <div className="max-h-52 overflow-auto">
                      {importOptions(outgoing).map((item) => (
                        <p key={item.id}>{item.label}</p>
                      ))}
                      {outgoing.projectPages.map((p) => (
                        <p key={p.id}>Страница · {p.title}</p>
                      ))}
                      {attachments(outgoing.projectPages).map((f) => (
                        <p key={f.id}>Файл · {f.name}</p>
                      ))}
                    </div>
                  </details>
                )}
              </>
            )}
            {alert}
            <button
              className="primary"
              disabled={busy}
              onClick={() =>
                run(async () => {
                  download('daymetry-' + kind + '.json', await exportJournal(data, kind, options))
                  close()
                })
              }
            >
              Скачать JSON
            </button>
          </div>
        </Modal>
      )}
      {copy && (
        <Modal title="Импорт JSON" close={close}>
          <div className="stack">
            <b>{labels[copy.kind]}</b>
            <p>{summary(copy.data)}</p>
            <small>
              Версий в файле — {copy.history.length}. Недоступно вложений — {copy.unavailable.length}.
            </small>
            <label>
              Как импортировать
              <select value={mode} onChange={(e) => choose(e.target.value as ImportMode)}>
                <option value="replace">
                  {copy.kind === 'full' ? 'Заменить весь дневник' : 'Заменить конфигурацию'}
                </option>
                <option value="merge">Объединить конфигурации</option>
                <option value="select">Выбрать элементы</option>
              </select>
            </label>
            {mode !== 'replace' && (
              <small>
                Добавятся независимые копии с новыми ID. При совпадении имён добавим номер. Текущие
                настройки, история и записи сохранятся. Связанные объекты добавятся автоматически.
              </small>
            )}
            {mode === 'select' && (
              <div className="max-h-56 overflow-y-auto">
                {importOptions(copy.data).map((o) => (
                  <label key={o.id} className="choice">
                    <input
                      type="checkbox"
                      checked={selected.has(o.id)}
                      onChange={() => {
                        const s = new Set(selected)
                        if (s.has(o.id)) s.delete(o.id)
                        else s.add(o.id)
                        select(s)
                      }}
                    />
                    {o.label}
                  </label>
                ))}
              </div>
            )}
            <b>После импорта</b>
            <p>{summary(importPreview(data, copy, mode, selected).data)}</p>
            <small>Сначала скачается текущая копия и будет создан коммит.</small>
            {alert}
            <button
              className="primary"
              disabled={busy || (mode === 'select' && !selected.size)}
              onClick={() => run(() => restore(copy, mode))}
            >
              Импортировать
            </button>
          </div>
        </Modal>
      )}
    </section>
  )
}
