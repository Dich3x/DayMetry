import {
  matchesGroups,
  measurements,
  minutesOfDay,
  today,
  activityFor,
  blocked,
  type Task,
  occurs,
  progress,
  type Journal,
  type Activity,
} from '@/entities/journal'
export const factors = [
  'Важность',
  'Срок',
  'Очередь',
  'Время',
  'Энергия',
  'Концентрация',
  'Мотивация',
  'Нагрузка',
  'Цели',
  'История',
]
export function recommendations(data: Journal, now: Date) {
  const date = today(now)
  const plans = data.plans.filter((p) => occurs(p, date))
  const minute = minutesOfDay(now)
  const remaining = Math.min(
    data.available || Infinity,
    ...plans.filter((p) => p.start > minute).map((p) => p.start - minute),
  )
  const fields = measurements(data)
  function signal(key?: string) {
    const value = fields.find((m) => m.scaled && m.key === key)?.samples.at(-1)?.value
    return typeof value === 'number' ? value : null
  }
  const energy = signal(data.signals.energy)
  const motivation = signal(data.signals.motivation)
  const focus = signal(data.signals.focus)
  const work = data.entries
    .filter((e) => e.date === date && !e.activity.rest)
    .reduce((s, e) => s + e.duration, 0)
  const last = data.entries.filter((e) => e.date === date).sort((a, b) => b.start - a.start)[0]
  function rank(a: Activity, t?: Task) {
    const parts: { reason: string; value: number }[] = []
    function add(index: number, value: number, reason: string) {
      parts.push({ reason, value: value * data.weights[index] })
    }
    const rest = a.rest
    const importance = t?.importance ?? a.importance ?? 'P1'
    add(0, { P0: 10, P1: 5, P2: 2 }[importance], 'Важность ' + importance)
    if (t) {
      if (t.due)
        add(
          1,
          t.due <= date ? 12 : Math.max(0, 7 - (Date.parse(t.due) - Date.parse(date)) / 86400000),
          'Срок ' + t.due,
        )
    }
    if (
      plans.some(
        (p) =>
          (t ? p.task === t.id : p.name === a.title) &&
          p.start <= minute &&
          p.start + p.minutes > minute,
      )
    )
      add(3, 14, 'По плану сейчас')
    const needed = a.minMinutes ?? a.minutes
    if (needed !== null && isFinite(remaining))
      add(3, needed <= remaining ? 5 : -9, 'Помещается в свободное время')
    const need = t?.energy ?? (rest ? 1 : 5)
    if (energy !== null) add(4, energy >= need ? 2 : -5, 'Хватает энергии')
    if (focus !== null && !rest) add(5, focus >= (t?.focus ?? 5) ? 3 : -4, 'Подходит по концентрации')
    if (motivation !== null)
      add(
        6,
        motivation >= 6 && !rest ? 2 : motivation < 5 && a.minutes !== null && a.minutes <= 25 ? 3 : 0,
        'Подходит по мотивации',
      )
    if (work >= 90 && rest && !last?.activity.rest) add(7, Math.min(14, work / 15), 'Время для перерыва')
    for (const g of data.goals.filter((g) => g.target === a.title || matchesGroups(a, [g.target]))) {
      const done = progress(data, g, date)
      add(
        8,
        g.limit === 'Минимум' ? Math.max(0, 1 - done / g.amount) * 7 : done >= g.amount ? -10 : 0,
        'Помогает выполнить цель',
      )
    }
    const previous = data.entries
      .filter((e) => e.activity.title === a.title)
      .map((e) => e.date ?? date)
      .sort()
      .at(-1)
    add(
      9,
      previous ? Math.min(3, (Date.parse(date) - Date.parse(previous)) / 86400000) : 2,
      previous ? 'Давно не было занятия' : 'Новое занятие',
    )
    return {
      ...a,
      score: parts.reduce((s, p) => s + p.value, 0),
      reason: parts
        .filter((p) => p.value > 0)
        .sort((a, b) => b.value - a.value)
        .slice(0, 2)
        .map((p) => p.reason)
        .join(' · '),
    }
  }

  const eligible = data.tasks.filter((t) => !blocked(data, t))
  const candidates = [
    ...eligible.map((t) => rank(activityFor(data, t), t)),
    ...data.catalog.map((a) => rank(a)),
  ].sort((a, b) => b.score - a.score)
  if (!data.weights[2]) return candidates.slice(0, 5)
  // Reorder only the slots won by each project. Ranks never compete across projects.
  const byId = new Map(eligible.map((t) => [t.id, t]))
  const slots = new Map<string, number[]>()
  candidates.forEach((card, index) => {
    const task = byId.get(card.taskId ?? '')
    if (!task?.project) return
    const list = slots.get(task.project) ?? []
    list.push(index)
    slots.set(task.project, list)
  })
  for (const indices of slots.values()) {
    const ordered = indices
      .map((i) => candidates[i])
      .sort((a, b) => {
        const priority = (card: typeof a) =>
          card.score + (data.weights[2] * 5) / Math.max(1, byId.get(card.taskId!)!.rank)
        return priority(b) - priority(a)
      })
    indices.forEach((i, j) => {
      candidates[i] = ordered[j]
    })
  }
  return candidates.slice(0, 5)
}
