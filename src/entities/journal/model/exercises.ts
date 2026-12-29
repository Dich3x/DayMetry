import type { Field } from './survey'
import { z } from 'zod'

export type Exercise = NonNullable<Field['exercise']>
export const exerciseLabels: Record<Exercise, string> = {
  readiness: 'Память, счёт и внимание',
  distractions: 'Частота отвлечений и доля времени',
  pace: 'Отклонение от темпа',
  volume: 'Доля выполненного объёма',
  plan: 'Выполнение плана с учётом приоритета',
}

export const exerciseDescriptions: Record<Exercise, string> = {
  readiness:
    'По баллу за каждый верный ответ. Четыре последовательности в обратном порядке, три примера за 30 секунд и три строки за 20 секунд.',
  distractions:
    'Две шкалы по 0–5 баллов. Добавьте по баллу за каждый превышенный порог. Частота за час — 0, 2, 4, 6 и 9. Доля потерянного времени — 0, 5, 10, 20 и 30%.',
  pace: 'Отклонение от плана до 5, 10, 15, 20 и 30% даёт соответственно 10, 8, 6, 4 и 2 балла. Свыше 30% — 0.',
  volume: 'Выполненный объём делится на план и умножается на 10. Максимум — 10 баллов.',
  plan: 'Средний процент выполнения с весами 1, 2 и 3 для низкого, среднего и высокого приоритета делится на 10.',
}

export const inputs = {
  distractions: ['Длительность занятия, мин', 'Количество отвлечений', 'Потерянное время, мин'],
  volume: ['Запланированный объём', 'Выполненный объём'],
  pace: ['Плановый темп', 'Фактический темп'],
}

function band(value: number, limits: number[]) {
  return limits.filter((limit) => value - limit > 1e-10).length
}

// Numeric exercises require all operands. An empty string never counts as zero.
export function numericScore(kind: keyof typeof inputs, values: string[]) {
  const [a, b, c] = values.map((x) => (x.trim() ? Number(x) : NaN))
  if (!(a > 0 && b >= 0) || !Number.isFinite(a + b)) return
  if (kind === 'volume') return Math.min(10, Math.round((100 * b) / a) / 10)
  if (kind === 'pace') return 10 - 2 * band((Math.abs(b - a) * 100) / a, [5, 10, 15, 20, 30])
  if (!(c >= 0 && c <= a && Number.isInteger(b))) return
  return band((b * 60) / a, [0, 2, 4, 6, 9]) + band((c * 100) / a, [0, 5, 10, 20, 30])
}

export const planRow = z.object({
  name: z.string(),
  weight: z.number().int().min(1).max(3),
  percent: z.string(),
})
export function planScore(rows: z.infer<typeof planRow>[]) {
  let total = 0,
    weight = 0
  for (const row of rows) {
    const value = Number(row.percent)
    if (!row.percent.trim() || !(value >= 0 && value <= 100)) return
    total += value * row.weight
    weight += row.weight
  }
  if (weight) return Math.round(total / weight) / 10
}

const random = (min: number, max: number) => min + Math.floor(Math.random() * (max - min + 1))
export function readinessTasks() {
  const memory = Array.from({ length: 4 }, (_, i) =>
    Array.from({ length: i + 3 }, () => random(0, 9)).join(''),
  )
  const a = random(20, 59),
    b = random(12, 39),
    c = random(60, 99),
    d = random(12, 49),
    e = random(11, 19),
    f = random(3, 9)
  const target = random(0, 9)
  const rows = Array.from({ length: 3 }, () => {
    const row = Array.from({ length: 12 }, () => (target + random(1, 9)) % 10)
    const count = random(2, 5)
    row.fill(target, 0, count)
    for (let i = 11; i > 0; i--) {
      const k = random(0, i)
      ;[row[i], row[k]] = [row[k], row[i]]
    }
    return row.join(' ')
  })
  return {
    memory,
    sums: [a + ' + ' + b, c + ' − ' + d, e + ' × ' + f],
    target,
    rows,
    expected: [
      ...memory.map((s) => s.split('').reverse().join('')),
      String(a + b),
      String(c - d),
      String(e * f),
      ...rows.map((row) => String(row.split(' ').filter((x) => x === String(target)).length)),
    ],
  }
}
export const readinessRecord = z.object({
  memory: z.array(z.string()).length(4),
  sums: z.array(z.string()).length(3),
  target: z.number(),
  rows: z.array(z.string()).length(3),
  expected: z.array(z.string()).length(10),
  responses: z.array(z.string()).length(10),
})
export function readinessScore(record: z.infer<typeof readinessRecord>) {
  return record.responses.filter((x, i) => x === record.expected[i]).length
}
