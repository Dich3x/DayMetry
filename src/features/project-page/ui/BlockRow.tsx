import { startTransition, useOptimistic, useState } from 'react'
import {
  ArrowDown,
  ArrowUp,
  Ellipsis,
  FileDown,
  ChevronRight,
  CornerLeftUp,
  Plus,
  Trash2,
} from 'lucide-react'
import {
  editPage,
  getFile,
  moveBlock,
  textKind,
  type Block,
  type DocumentPage,
  type BlockPosition,
} from '@/entities/journal'
import { AppearancePicker, Mark } from '@/shared/ui/AppearancePicker'
import { readAppearance } from '@/shared/lib/appearance'
import { download } from '@/shared/lib/download'
import { blockLabels } from './labels'
import { DragHandle } from './DragHandle'
import { TextField } from './TextField'
import { useEditing } from '@/shared/lib/editing'

type RowProps = {
  child?: DocumentPage
  open: (id: string) => void
  pageId: string
  block: Block
  index: number
  count: number
  focus: boolean
  expanded: boolean
  toggle: () => void
  insert: (kind: Block['kind'], position?: BlockPosition) => void
}

export function BlockRow({
  pageId,
  child,
  open,
  block,
  index,
  count,
  focus,
  expanded,
  toggle,
  insert,
}: RowProps) {
  const [unavailable, missing] = useState(false)
  const editing = useEditing()
  const { id, kind } = block
  const [checked, mark] = useOptimistic(kind === 'todo' && block.checked)
  function change(fn: (item: Block) => void) {
    return editPage(pageId, (p) => {
      const item = p.blocks.find((b) => b.id === id)
      if (item) fn(item)
    })
  }
  function move(offset: number) {
    return editPage(pageId, (p) => moveBlock(p.blocks, id, offset))
  }
  function remove() {
    if (
      (block.kind === 'file' || ('text' in block && block.text)) &&
      !confirm('Удалить блок со всем содержимым?')
    )
      return
    return editPage(
      pageId,
      (p) => {
        p.blocks = p.blocks.filter((b) => b.id !== id)
      },
      kind === 'file' ? { remove: [id] } : undefined,
    )
  }
  return (
    <div className="page-block" data-block-id={id} data-kind={kind}>
      <div className="block-content">
        {editing && <DragHandle id={id} pageId={pageId} index={index} toggle={toggle} move={move} />}
        {kind !== 'page' && <Mark item={block} size={17} />}
        {child && (
          <button
            className="child-page"
            aria-label={'Открыть страницу ' + child.title}
            onClick={() => open(child.id)}
          >
            <Mark item={{ ...child, icon: child.icon ?? 'BookOpen' }} />
            <span>{child.title}</span>
            <ChevronRight size={16} />
          </button>
        )}
        {kind === 'todo' && (
          <input
            type="checkbox"
            disabled={!editing}
            aria-label="Выполнено"
            checked={checked}
            onChange={(e) => {
              const next = e.target.checked
              startTransition(async () => {
                mark(next)
                await change((b) => {
                  if (b.kind === 'todo') b.checked = next
                })
              })
            }}
          />
        )}
        {kind === 'bullet' && <span className="bullet">•</span>}
        {'text' in block && !editing && <p className="block-text">{block.text}</p>}
        {'text' in block && editing && (
          <TextField
            block={block}
            focus={focus}
            insert={insert}
            change={(value) =>
              change((b) => {
                if ('text' in b) b.text = value
              })
            }
          />
        )}
        {kind === 'divider' && <hr />}
        {kind === 'file' && (
          <button
            className="file-block"
            onClick={async () => {
              const file = await getFile(id)
              missing(!file)
              if (file) download(block.name, file.blob)
            }}
          >
            <FileDown size={20} />
            <span>
              {block.name}
              <small>{block.size.toLocaleString('ru')} Б</small>
            </span>
          </button>
        )}
        {editing && (
          <button
            className="round block-options"
            aria-label={'Действия блока ' + (index + 1)}
            aria-expanded={expanded}
            onClick={toggle}
          >
            <Ellipsis />
          </button>
        )}
      </div>
      {unavailable && (
        <small role="alert">
          Файл хранится на другом устройстве. Для переноса используйте копию JSON с того устройства.
        </small>
      )}
      {editing && expanded && (
        <div className="block-settings">
          {'text' in block && (
            <select
              aria-label="Тип блока"
              value={kind}
              onChange={(e) => {
                const value = textKind.parse(e.target.value)
                void change((b) => {
                  if ('text' in b) b.kind = value
                })
              }}
            >
              {textKind.options.map((k) => (
                <option key={k} value={k}>
                  {blockLabels[k]}
                </option>
              ))}
            </select>
          )}
          <button
            className="round"
            disabled={index === 0}
            aria-label="Переместить вверх"
            onClick={() => move(-1)}
          >
            <ArrowUp />
          </button>
          <button
            className="round"
            disabled={index === count - 1}
            aria-label="Переместить вниз"
            onClick={() => move(1)}
          >
            <ArrowDown />
          </button>
          <button
            className="round"
            aria-label="Вставить текст ниже"
            onClick={() => insert('paragraph', { id })}
          >
            <Plus />
          </button>
          {kind === 'page' ? (
            <button className="link" onClick={remove}>
              <CornerLeftUp size={16} />
              На верхний уровень
            </button>
          ) : (
            <>
              <button className="round danger" aria-label="Удалить блок" onClick={remove}>
                <Trash2 />
              </button>
              {kind === 'file' && (
                <form
                  className="stack"
                  data-editor
                  onSubmit={async (e) => {
                    e.preventDefault()
                    const fd = new FormData(e.currentTarget)
                    const name = String(fd.get('name')).trim()
                    const file = fd.get('file')
                    if (file instanceof File && file.name) {
                      if (
                        !confirm(
                          'Заменить файл «' +
                            block.name +
                            '»? Старая копия будет удалена с устройства.',
                        )
                      )
                        return
                      const replacement = crypto.randomUUID()
                      await editPage(
                        pageId,
                        (p) => {
                          const row = p.blocks.find((b) => b.id === id)
                          if (row?.kind !== 'file') throw Error('Файл уже удалён.')
                          row.id = replacement
                          row.name = name === block.name ? file.name : name
                          row.size = file.size
                        },
                        { remove: [id], put: [{ id: replacement, blob: file }] },
                      )
                    } else {
                      await change((b) => {
                        if (b.kind === 'file') b.name = name
                      })
                    }
                    toggle()
                  }}
                >
                  <label>
                    Имя файла
                    <input required pattern=".*\S.*" name="name" defaultValue={block.name} />
                  </label>
                  <label>
                    Заменить файл
                    <input type="file" name="file" />
                  </label>
                  <button className="secondary">Сохранить файл</button>
                </form>
              )}
              <form
                onSubmit={async (e) => {
                  e.preventDefault()
                  const appearance = readAppearance(new FormData(e.currentTarget))
                  await change((b) => Object.assign(b, appearance))
                  toggle()
                }}
              >
                <AppearancePicker value={block} fallback="PenLine" />
                <button className="link">Применить оформление</button>
                {block.icon && (
                  <button
                    type="button"
                    className="link ml-3"
                    onClick={async () => {
                      await change((b) => {
                        if (b.kind === 'page') return
                        delete b.icon
                        delete b.color
                      })
                      toggle()
                    }}
                  >
                    Сбросить
                  </button>
                )}
              </form>
            </>
          )}
        </div>
      )}
    </div>
  )
}
