import { Hint } from '@/shared/ui/Hint'
import { useRef, useState } from 'react'
import {
  editPage,
  insertBlocks,
  textBlock,
  type Block,
  type BlockPosition,
  type DocumentPage,
} from '@/entities/journal'
import type { BlockKind } from '../model/commands'
import { BlockRow } from './BlockRow'
import { commands, tools } from './labels'
import { useEditing } from '@/shared/lib/editing'

type EditorProps = {
  page: DocumentPage
  byId: Map<string, DocumentPage>
  open: (id: string) => void
  createChild: (position?: BlockPosition) => void
}

export function BlockEditor({ page, byId, open, createChild }: EditorProps) {
  const editing = useEditing()
  const [focus, setFocus] = useState<string>()
  const [settings, showSettings] = useState<string>()
  const upload = useRef<HTMLInputElement>(null)
  const filePosition = useRef<BlockPosition | undefined>(undefined)
  function insert(kind: BlockKind, position?: BlockPosition) {
    showSettings(undefined)
    if (kind === 'page') return createChild(position)
    if (kind === 'file') {
      filePosition.current = position
      upload.current?.click()
      return
    }
    const block: Block = kind === 'divider' ? { id: crypto.randomUUID(), kind } : textBlock(kind)
    if (kind !== 'divider') setFocus(block.id)
    return editPage(page.id, (p) => insertBlocks(p.blocks, [block], position))
  }
  async function attach(files: File[], position?: BlockPosition) {
    if (!files.length) return
    const put = files.map((blob) => ({ id: crypto.randomUUID(), blob }))
    const blocks = put.map(({ id, blob }): Block => ({
      kind: 'file',
      id,
      name: blob.name,
      size: blob.size,
    }))
    await editPage(page.id, (p) => insertBlocks(p.blocks, blocks, position), { put })
  }
  return (
    <>
      <div className="page-blocks">
        {page.blocks.map((block, i) => (
          <BlockRow
            pageId={page.id}
            key={block.id}
            block={block}
            index={i}
            count={page.blocks.length}
            child={block.kind === 'page' ? byId.get(block.pageId) : undefined}
            open={open}
            focus={block.id === focus}
            expanded={settings === block.id}
            toggle={() => showSettings(settings === block.id ? undefined : block.id)}
            insert={insert}
          />
        ))}
      </div>
      {editing && (
        <>
          <div className="block-tools" role="group" aria-label="Добавить блок">
            {commands.map((kind) => {
              const { icon: Icon, label } = tools[kind]
              return (
                <button key={kind} onClick={() => insert(kind)}>
                  <Icon size={16} />
                  {label}
                </button>
              )
            })}
            <input
              ref={upload}
              type="file"
              hidden
              multiple
              aria-label="Прикрепить файлы"
              onChange={(e) => {
                const files = Array.from(e.target.files ?? [])
                e.target.value = ''
                void attach(files, filePosition.current)
              }}
            />
          </div>
          <Hint short="/ — выбор блока." detailed="Введите символ / в редакторе, чтобы открыть меню блоков. Например, добавьте заголовок, список или дочернюю страницу." />
          <small className="mt-3">Автосохранение в браузере · Вложения доступны на этом устройстве и в копии JSON.</small>
        </>
      )}
    </>
  )
}
