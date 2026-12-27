import { expect, test } from 'vitest'
import { schema, validate } from './schema'
import { autoEndDay, dayReminder, dueDayEnd, saveDaySchedule } from './schedule'
import { begin, pauseTimer } from './timer'
import { makeField } from './survey'

const day = {
  date: '2026-12-31',
  woke: '2026-12-31T08:00',
  bed: '',
  asleep: '',
  end: '',
  zone: 'Europe/Moscow',
}
const activity = { title: 'Книга', subject: '', group: '', minutes: 45, icon: 'BookOpen' as const }
const at = (time: string) => Date.parse(day.date + 'T' + time)
const schedule = { morning: '07:30', evening: '22:30', autoEnd: '23:00' }

test('старое расписание сохраняет подсказки, автозавершение выключено', () => {
  const data = validate({ entries: [], morning: '07:30', evening: '23:00', days: [day] })
  expect(data.autoEnd).toBe('')
  autoEndDay(data, at('23:59'))
  expect(data.days[0].end).toBe('')
  expect(dayReminder(data, at('23:59'))?.kind).toBe('evening')
  expect(() => validate({ ...data, autoEnd: '25:30' })).toThrow()
})

test('напоминания учитывают состояние дня, автоматическое закрытие имеет приоритет', () => {
  const data = schema.parse({ entries: [], ...schedule })
  expect(dayReminder(data, at('07:29'))).toBeUndefined()
  expect(dayReminder(data, at('07:30'))?.kind).toBe('morning')
  autoEndDay(data, at('23:00'))
  expect(data.days).toHaveLength(0)
  data.days.push({ ...day })
  expect(dayReminder(data, at('22:29'))).toBeUndefined()
  expect(dayReminder(data, at('22:30'))?.kind).toBe('evening')
  expect(dayReminder(data, at('23:00'))).toBeUndefined()
  data.days[0].end = day.date + 'T22:45'
  autoEndDay(data, at('23:15'))
  expect(data.days[0].end).toBe(day.date + 'T22:45')
  expect(dayReminder(data, at('23:15'))).toBeUndefined()
})

test('после полуночи расписание привязано к подъёму, пропущенный отбой сохраняет своё время', () => {
  const data = schema.parse({
    entries: [],
    days: [day],
    morning: '07:30',
    evening: '00:00',
    autoEnd: '01:00',
  })
  expect(dayReminder(data, at('23:59'))).toBeUndefined()
  expect(dayReminder(data, Date.parse('2027-01-01T00:00'))?.at).toBe('2027-01-01T00:00')
  const now = Date.parse('2027-01-01T09:00')
  autoEndDay(data, now)
  expect(data.days[0]).toMatchObject({ end: '2027-01-01T01:00', autoEnded: true })
  expect(dayReminder(data, now)?.kind).toBe('morning')
})

test('таймер завершается один раз, с паузой и назначенным опросом', () => {
  const form = {
    id: 't',
    name: 'Опрос',
    version: 'v',
    date: 1,
    comment: '',
    fields: [makeField('Фокус')],
  }
  const data = schema.parse({ entries: [], days: [day], templates: [form], ...schedule })
  begin(data, { ...activity, template: 't' }, at('22:15'))
  pauseTimer(data.timer!, at('22:20'))
  pauseTimer(data.timer!, at('22:30'))
  autoEndDay(data, at('22:59'))
  expect(data.timer).toBeDefined()
  autoEndDay(data, at('23:25'))
  autoEndDay(data, at('23:30'))
  expect(data.timer).toBeUndefined()
  expect(data.entries).toHaveLength(1)
  expect(data.entries[0].duration).toBe(35)
  expect(data.entries[0].intervals?.at(-1)?.[1]).toBe(at('23:00'))
  expect(validate(data).pending?.version).toBe('v')
})

test('пауза до отбоя не попадает в историю, отложенный запуск отменяется', () => {
  const data = schema.parse({ entries: [], days: [day], ...schedule })
  begin(data, activity, at('21:00'))
  pauseTimer(data.timer!, at('21:15'))
  autoEndDay(data, at('23:00'))
  expect(data.entries[0].duration).toBe(15)
  expect(data.entries[0].intervals).toEqual([[at('21:00'), at('21:15')]])
  const other = schema.parse({ entries: [], days: [day], ...schedule })
  other.pending = { version: 'v', id: 'e', next: activity }
  autoEndDay(other, at('23:00'))
  expect(other.pending).toEqual({ version: 'v', id: 'e' })
})

test('новая настройка не обрезает уже записанное время и может быть отключена', () => {
  const data = schema.parse({ entries: [], days: [day] })
  saveDaySchedule(data, schedule, at('16:00'))
  saveDaySchedule(data, { ...schedule, autoEnd: '' }, at('17:00'))
  expect(dueDayEnd(data, at('23:10'))).toBeUndefined()
  begin(data, activity, at('23:05'))
  saveDaySchedule(data, schedule, at('23:10'))
  expect(data.days[0].end).toBe(day.date + 'T23:10')
  expect(data.entries[0].duration).toBe(5)
})
