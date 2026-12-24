import type { TextKind } from '@/entities/journal'
export const blockLabels: Record<TextKind, string> = {
  paragraph: 'Текст',
  heading: 'Заголовок',
  bullet: 'Список',
  todo: 'Чекбокс',
  quote: 'Цитата',
  code: 'Код',
}
