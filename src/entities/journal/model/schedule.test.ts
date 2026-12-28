import { addTimerTask } from './testTask'
import { expect, test } from 'vitest'
import { schema, validate } from './schema'
import { autoEndDay, dayReminder, dueDayEnd, saveDaySchedule } from './schedule'
import { begin, togglePause } from './timer'
import { makeField } from './survey'
import { canStartDay, hasOpenDay, sleepMinutes } from './day'

const day = {
  date: '2026-12-31',
  woke: '2026-12-31T08:00',
  bed: '',
  asleep: '',
  end: '',
  zone: Intl.DateTimeFormat().resolvedOptions().timeZone,
}
const activity = { title: 'Книга', subject: '', group: '', minutes: 45, icon: 'BookOpen' as const }
const at = (time: string) => Date.parse(day.date + 'T' + time)
const schedule = { morning: '07:30', evening: '22:30', autoEnd: '23:00', timeZone: '' }

test('после отбоя новый день доступен со следующей даты расписания, открытый день продолжается за полночь', () => {
  const data = schema.parse({
    entries: [],
    timeZone: 'Asia/Vladivostok',
    days: [{ ...day, zone: 'Asia/Vladivostok' }],
  })
  const midnight = Date.parse('2026-12-31T14:00Z')
  expect(hasOpenDay(data)).toBe(true)
  expect(canStartDay(data, midnight)).toBe(false)
  data.days[0].end = '2026-12-31T23:00'
  expect(hasOpenDay(data)).toBe(false)
  expect(canStartDay(data, midnight - 1)).toBe(false)
  expect(canStartDay(data, midnight)).toBe(true)
})

test('старое расписание сохраняет подсказки, автозавершение выключено', () => {
  const data = validate({ entries: [], morning: '07:30', evening: '23:00', days: [day] })
  expect(data.timeZone).toBe('')
  const old = validate({ entries: [], days: [{ ...day, zone: 'Local' }], autoEnd: '23:00' })
  expect(dueDayEnd(old, at('23:10'))).toBe(at('23:00'))
  expect(() => validate({ ...data, timeZone: 'Unknown/City' })).toThrow()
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

test('старый таймер занятия завершается один раз, с паузой и назначенным опросом', () => {
  const form = {
    id: 't',
    name: 'Опрос',
    version: 'v',
    date: 1,
    comment: '',
    fields: [makeField('Фокус')],
  }
  const data = schema.parse({ entries: [], days: [day], templates: [form], ...schedule })
  data.timer = {
    id: 'legacy',
    activity: { ...activity, template: 't' },
    notified: false,
    intervals: [
      [at('22:15'), at('22:20')],
      [at('22:30'), null],
    ],
  }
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
  begin(data, addTimerTask(data, activity), at('21:00'))
  togglePause(data, at('21:15'))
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
  begin(data, addTimerTask(data, activity), at('23:05'))
  saveDaySchedule(data, schedule, at('23:10'))
  expect(data.days[0].end).toBe(day.date + 'T23:10')
  expect(data.entries[0].duration).toBe(5)
})

test('расписание и таймер используют выбранный пояс с неполным смещением часа', () => {
  const timeZone = 'Asia/Kathmandu'
  const data = validate({ entries: [], ...schedule, timeZone })
  expect(dayReminder(data, Date.parse('2026-12-31T01:44:59Z'))).toBeUndefined()
  expect(dayReminder(data, Date.parse('2026-12-31T01:45Z'))?.at).toBe('2026-12-31T07:30')
  data.days.push({ ...day, zone: timeZone })
  expect(dayReminder(data, Date.parse('2026-12-31T16:44Z'))).toBeUndefined()
  expect(dayReminder(data, Date.parse('2026-12-31T16:45Z'))?.at).toBe('2026-12-31T22:30')
  const end = Date.parse('2026-12-31T17:15Z')
  begin(data, addTimerTask(data, activity), end - 9 * 60000)
  expect(dueDayEnd(data, end - 1)).toBeUndefined()
  expect(dueDayEnd(data, end)).toBe(end)
  expect(dayReminder(data, end)).toBeUndefined()
  const restored = validate(JSON.parse(JSON.stringify(data)))
  autoEndDay(restored, Date.parse('2027-01-01T04:30Z'))
  expect(restored.days[0].end).toBe('2026-12-31T23:00')
  expect(restored.entries[0].intervals).toEqual([[end - 9 * 60000, end]])
  expect(restored.pausedTimers[0].carry?.elapsedMs).toBe(9 * 60000)
})

test('утро и отбой после полуночи относятся к дате пользователя, даже если в UTC ещё вчера', () => {
  const data = schema.parse({ entries: [], ...schedule, timeZone: 'Asia/Vladivostok', autoEnd: '01:00' })
  const wake = Date.parse('2026-12-30T22:00Z')
  expect(dayReminder(data, wake)?.at).toBe('2026-12-31T07:30')
  data.days.push({ ...day, zone: data.timeZone })
  autoEndDay(data, Date.parse('2026-12-31T14:59Z'))
  expect(data.days[0].end).toBe('')
  autoEndDay(data, Date.parse('2026-12-31T15:00Z'))
  expect(data.days[0].end).toBe('2027-01-01T01:00')
  expect(dayReminder(data, Date.parse('2026-12-31T21:30Z'))?.at).toBe('2027-01-01T07:30')
})

test('смена пояса учитывает момент подъёма, пропущенный отбой не обрезает работу', () => {
  const moscow = { ...day, zone: 'Europe/Moscow' }
  const data = schema.parse({ entries: [], days: [moscow], ...schedule, timeZone: moscow.zone })
  // 08:00 in Moscow is 21:00 on the previous date in Los Angeles.
  const next = { ...schedule, timeZone: 'America/Los_Angeles' }
  const end = Date.parse('2026-12-31T07:00Z')
  expect(dueDayEnd({ ...data, ...next }, end)).toBe(end)
  begin(data, addTimerTask(data, activity), end - 10 * 60000)
  saveDaySchedule(data, next, end + 5 * 60000)
  expect(validate(data).days[0]).toMatchObject({
    zone: moscow.zone,
    woke: day.woke,
    endZone: next.timeZone,
    end: '2026-12-30T23:05',
  })
  expect(data.entries[0].duration).toBe(15)
})

test('весенний пропуск часа сдвигает отбой, осенью выбирается первое наступление после подъёма', () => {
  const timeZone = 'America/New_York'
  const makeDay = (woke: string, autoEnd: string) =>
    schema.parse({
      entries: [],
      timeZone,
      autoEnd,
      days: [{ ...day, date: woke.slice(0, 10), woke, zone: timeZone }],
    })
  const spring = makeDay('2026-03-07T08:00', '02:30')
  autoEndDay(spring, Date.parse('2026-03-08T07:30Z'))
  expect(spring.days[0].end).toBe('2026-03-08T03:30')
  expect(sleepMinutes('2026-03-08T01:30', '2026-03-08T03:30', timeZone)).toBe(60)
  const autumn = makeDay('2026-10-31T08:00', '01:30')
  const later = makeDay('2026-11-01T01:45', '01:30')
  const now = Date.parse('2026-11-01T08:00Z')
  expect(dueDayEnd(autumn, now)).toBe(Date.parse('2026-11-01T05:30Z'))
  expect(dueDayEnd(later, now)).toBe(Date.parse('2026-11-01T06:30Z'))
})
