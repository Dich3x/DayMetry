import { initialEntries, metrics } from './activities'
import { shift } from './plans'
import { today } from './day'
import { type Observation } from './survey'
import { type Entry } from './schema'

// Stable examples belong only to the isolated demo database.
export function examples() {
  const entries: Entry[] = []
  const observations: Observation[] = []
  for (let offset = 27; offset >= 0; offset--) {
    const date = shift(today(), -offset)
    const midnight = Date.parse(date + 'T00:00')
    const add = (id: string, at: number, session?: Entry) => {
      const step = observations.length
      const results = Object.fromEntries(metrics.map((m) => [m.label, m.values[step % m.values.length]]))
      observations.push({
        id,
        at: midnight + at * 60000,
        method: 'Быстро',
        event: session?.activity.title ?? 'Утро',
        session: session?.id,
        version: 'state',
        answers: {},
        results,
      })
    }
    add('morning-' + offset, 450)
    for (const e of initialEntries.slice().reverse()) {
      if (offset && e.id === 'c' && offset % 4 === 0) continue
      const duration = offset && e.id === 'a' ? 30 + ((offset * 7) % 11) * 15 : e.duration
      const row = { ...e, duration, date, id: e.id + '-' + offset }
      entries.push(row)
      add('post-' + row.id, row.start + duration, row)
    }
  }
  const values = metrics.map((m) => m.values.at(-1)!)
  observations.at(-1)!.results = Object.fromEntries(metrics.map((m, i) => [m.label, values[i]]))
  return { entries, observations, values }
}
