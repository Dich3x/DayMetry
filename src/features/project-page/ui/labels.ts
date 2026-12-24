import type { TextKind } from '@/entities/journal'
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
  type LucideIcon,
} from 'lucide-react'
import type { BlockKind } from '../model/commands'
export const blockLabels: Record<TextKind, string> = {
  paragraph: 'Текст',
  heading: 'Заголовок',
  bullet: 'Список',
  todo: 'Чекбокс',
  quote: 'Цитата',
  code: 'Код',
}

export const tools: Record<BlockKind, { icon: LucideIcon; label: string; aliases: string }> = {
  paragraph: { icon: Type, label: blockLabels.paragraph, aliases: 'text paragraph абзац' },
  heading: { icon: Heading2, label: blockLabels.heading, aliases: 'heading h1 h2 title название' },
  bullet: { icon: List, label: blockLabels.bullet, aliases: 'list bullet маркеры' },
  todo: { icon: SquareCheck, label: blockLabels.todo, aliases: 'todo to-do checkbox задача флажок' },
  page: { icon: FilePlus2, label: 'Вложенная страница', aliases: 'page subpage документ' },
  quote: { icon: TextQuote, label: blockLabels.quote, aliases: 'quote' },
  code: { icon: CodeXml, label: blockLabels.code, aliases: 'code' },
  divider: { icon: Minus, label: 'Линия', aliases: 'divider line разделитель' },
  file: { icon: Paperclip, label: 'Файл', aliases: 'file upload прикрепить вложение' },
}
export const commands = Object.keys(tools) as BlockKind[]
export function filteredCommands(query: string) {
  return commands.filter((kind) =>
    (tools[kind].label.toLowerCase() + ' ' + tools[kind].aliases).includes(query),
  )
}
