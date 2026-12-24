import { expect, test } from 'vitest'
import { insertBlocks, textBlock } from '@/entities/journal'
import { readCommand } from './commands'

test('ссылки, дроби и даты не вызывают меню команд', () => {
  for (const value of ['https://site.test/path', '1/2', '21/11/2026'])
    expect(readCommand('id', value, value.length)).toBeUndefined()
  const value = 'Встреча /ЗАГ завтра'
  const caret = value.indexOf(' завтра')
  const cmd = readCommand('id', value, caret)
  expect(cmd?.query).toBe('заг')
  expect(cmd?.position.command?.remaining).toBe('Встреча завтра')
})
test('добавление блока после долгого выбора файла не удаляет более свежий текст', () => {
  const source = { ...textBlock(), text: '/file' }
  const position = readCommand(source.id, source.text, 5)?.position
  source.text = 'Запись из другой вкладки'
  const items = [source]
  insertBlocks(items, [textBlock('quote')], position)
  expect(items.map((b) => b.text)).toEqual(['Запись из другой вкладки', ''])
})
