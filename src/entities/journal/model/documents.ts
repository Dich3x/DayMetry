import { z } from 'zod'
import { appearance } from '@/shared/lib/appearance'

export const textKind = z.enum(['paragraph', 'heading', 'bullet', 'todo', 'quote', 'code'])
export type TextKind = z.infer<typeof textKind>
const blockBase = { id: z.string().min(1), ...appearance }
const text = z.object({ ...blockBase, kind: textKind, text: z.string(), checked: z.boolean() })
const attachment = z.object({
  ...blockBase,
  kind: z.literal('file'),
  name: z.string().min(1),
  size: z.number().int().nonnegative(),
})
const divider = z.object({ ...blockBase, kind: z.literal('divider') })
const child = z.object({ id: blockBase.id, kind: z.literal('page'), pageId: z.string().min(1) })
export const projectBlock = z.discriminatedUnion('kind', [text, attachment, divider, child])
export const documentSchema = z.object({
  ...appearance,
  id: z.string().min(1),
  projectId: z.string().min(1),
  title: z.string().trim().min(1),
  blocks: z.array(projectBlock),
  updatedAt: z.number(),
})
export type DocumentPage = z.infer<typeof documentSchema>
export type Block = z.infer<typeof projectBlock>
export type Attachment = z.infer<typeof attachment>
export type TextBlock = z.infer<typeof text>

export function textBlock(kind: TextKind = 'paragraph'): TextBlock {
  return { id: crypto.randomUUID(), kind, text: '', checked: false }
}
export function moveBlock(blocks: Block[], id: string, offset: number) {
  const index = blocks.findIndex((b) => b.id === id)
  const target = index + offset
  if (index < 0 || target < 0 || target >= blocks.length) return
  const [item] = blocks.splice(index, 1)
  blocks.splice(target, 0, item)
}
export function attachments(pages: DocumentPage[]) {
  return pages.flatMap((p) => p.blocks.filter((b): b is Attachment => b.kind === 'file'))
}

// A command can wait for a file picker or a page name. Only consume it if
// the source text is unchanged when the IndexedDB transaction runs.
export type BlockPosition = { id: string; command?: { source: string; remaining: string } }
export function insertBlocks(blocks: Block[], items: Block[], position?: BlockPosition) {
  if (!items.length) return
  const index = position ? blocks.findIndex((b) => b.id === position.id) : -1
  if (index < 0) {
    blocks.push(...items)
    return
  }
  const row = blocks[index]
  const command = position?.command
  if (command && 'text' in row && row.text === command.source) {
    if (!command.remaining.trim()) {
      blocks.splice(index, 1, ...items)
      return
    }
    row.text = command.remaining
  }
  blocks.splice(index + 1, 0, ...items)
}

export function moveBeside(blocks: Block[], id: string, anchorId: string, edge: 'before' | 'after') {
  const from = blocks.findIndex((block) => block.id === id)
  const anchor = blocks.findIndex((block) => block.id === anchorId)
  if (from < 0 || anchor < 0 || anchor === from) return
  // Removing a block shifts subsequent positions left by one.
  const to = anchor + Number(edge === 'after') - Number(from < anchor)
  if (to !== from) moveBlock(blocks, id, to - from)
}
