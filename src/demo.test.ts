import { expect, test } from 'vitest'
import { distribution, duration, hhmm, initialEntries, overlaps } from './demo'

test('сумма по группам соответствует ленте', () => {
  expect(distribution(initialEntries).map(g => g.minutes)).toEqual([90, 60, 45, 30])
  expect(distribution([])).toEqual([])
})
test('длительность и переход через полночь', () => {
  expect(duration(60)).toBe('1 ч')
  expect(duration(90)).toBe('1 ч 30 мин')
  expect(hhmm(1445)).toBe('00:05')
})
test('редактирование и соседние записи не создают пересечений', () => {
  const first = initialEntries[0]
  expect(overlaps(initialEntries, first)).toBe(false)
  expect(overlaps(initialEntries, { ...first, start: first.start - 1 })).toBe(true)
})
import {defaults,score} from './survey'
test('нормализация учитывает отрицательные баллы',()=>{
 const qs=defaults[0].fields[0].questions
 expect(score(qs,[0,1,1])).toBe(6.3)
 expect(score(qs,[2,0,2])).toBe(0)
 expect(score(qs,[0,2,0])).toBe(10)
})
import {sleepMinutes} from './day'
test('сон с засыпанием после полуночи',()=>{
 expect(sleepMinutes('2026-02-02T00:10','2026-02-02T07:40')).toBe(450)
})
import {elapsed,pauseTimer,type Timer} from './timer'
test('паузы исключаются, отсчёт после цели продолжается',()=>{
 const t:Timer={activity:initialEntries[0].activity,notified:false,intervals:[[0,null]]}
 pauseTimer(t,1000);expect(elapsed(t,6000)).toBe(1000)
 pauseTimer(t,6000);expect(elapsed(t,3600000)).toBe(3595000)
})
