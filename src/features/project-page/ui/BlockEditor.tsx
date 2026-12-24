import { blockLabels } from './labels'
import { useState } from 'react'
import {
  Heading2,
  List,
  SquareCheck,
  TextQuote,
  CodeXml,
  Minus,
  Type,
  Paperclip,
  FilePlus2,
} from 'lucide-react'
import {
  editPage,
  textKind,
  textBlock,
  type Block,
  type DocumentPage,
  type TextKind,
} from '@/entities/journal'
import { BlockRow } from './BlockRow'

const icons = {
  heading: Heading2,
  bullet: List,
  todo: SquareCheck,
  quote: TextQuote,
  code: CodeXml,
  paragraph: Type,
}
type EditorProps = {
  page: DocumentPage
  byId: Map<string, DocumentPage>
  open: (id: string) => void
  createChild: () => void
}
export function BlockEditor({ page, byId, open, createChild }: EditorProps) {
  const [focus, setFocus] = useState<string>()
  const [settings, showSettings] = useState<string>()
  function insert(kind: TextKind | 'divider', after?: string) {
    const block: Block = kind === 'divider' ? { id: crypto.randomUUID(), kind } : textBlock(kind)
    if (kind !== 'divider') setFocus(block.id)
    showSettings(undefined)
    return editPage(page.id, (p) => {
      const index = after ? p.blocks.findIndex((b) => b.id === after) : -1
      p.blocks.splice(index === -1 ? p.blocks.length : index + 1, 0, block)
    })
  }
  async function attach(files: File[]) {
    if (!files.length) return
    const put = files.map((blob) => ({ id: crypto.randomUUID(), blob }))
    await editPage(
      page.id,
      (p) => {
        for (const { id, blob } of put)
          p.blocks.push({ kind: 'file', id, name: blob.name, size: blob.size })
      },
      { put },
    )
  }
  return (
    <>
      <div className="page-blocks">
        {page.blocks.map((block, i) => (
          <BlockRow
            pageId={page.id}
            key={block.id}
            child={block.kind === 'page' ? byId.get(block.pageId) : undefined}
            open={open}
            block={block}
            index={i}
            count={page.blocks.length}
            focus={block.id === focus}
            expanded={settings === block.id}
            toggle={() => showSettings(settings === block.id ? undefined : block.id)}
            insert={(kind) => insert(kind, block.id)}
          />
        ))}
      </div>
      <div className="block-tools" role="group" aria-label="Добавить блок">
        {textKind.options.map((kind) => {
          const Icon = icons[kind]
          return (
            <button key={kind} onClick={() => insert(kind)}>
              <Icon size={16} />
              {blockLabels[kind]}
            </button>
          )
        })}
        <button onClick={() => insert('divider')}>
          <Minus size={16} />
          Линия
        </button>
        <button onClick={createChild}>
          <FilePlus2 size={16} />
          Вложенная страница
        </button>
        <label>
          <Paperclip size={16} />
          Файл
          <input
            type="file"
            className="sr-only"
            multiple
            aria-label="Прикрепить файлы"
            onChange={(e) => {
              const files = Array.from(e.target.files ?? [])
              e.target.value = ''
              void attach(files)
            }}
          />
        </label>
      </div>
      <small className="mt-3">
        Автосохранение в браузере · Вложения доступны на этом устройстве и в копии JSON.
      </small>
    </>
  )
}
