import { type Journal } from './schema'
import { metrics } from './activities'

export function removeSession(data: Journal, id: string) {
  if (data.pending?.id === id) throw Error('Сначала завершите опрос.')
  data.entries = data.entries.filter((e) => e.id !== id)
  const removed = data.observations.filter((o) => o.session === id)
  data.observations = data.observations.filter((o) => o.session !== id)
  // A previous rating may become current again. Manual check-ins have no session.
  metrics.forEach(({ label }, i) => {
    if (!removed.some((o) => typeof o.results[label] === 'number')) return
    const last = data.observations.findLast((o) => typeof o.results[label] === 'number')
    data.values[i] = last ? Number(last.results[label]) : null
  })
}
