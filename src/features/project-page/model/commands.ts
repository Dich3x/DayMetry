import type { Block, BlockPosition } from '@/entities/journal'

export type BlockKind = Block['kind']
export type SlashCommand = { query: string; position: BlockPosition }
export function readCommand(id: string, source: string, caret: number): SlashCommand | undefined {
  const before = source.slice(0, caret)
  const match = before.match(/(?:^|\s)\/([\p{L}\p{N}-]*)$/u)
  if (!match) return
  const start = before.lastIndexOf('/')
  const prefix = before.slice(0, start)
  const suffix = source.slice(caret)
  return {
    query: match[1].toLowerCase(),
    position: {
      id,
      command: {
        source,
        remaining: (!suffix || suffix.startsWith(' ') ? prefix.replace(/ $/, '') : prefix) + suffix,
      },
    },
  }
}
