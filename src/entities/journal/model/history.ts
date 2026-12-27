import { type Journal } from './schema'
import type { Observation } from './survey'

// Cards and recommendations use the last measurement in chronological order.
export function recordObservation(data: Journal, answer: Observation) {
  const rows = data.observations
  if (!rows.length || rows.at(-1)!.at <= answer.at) rows.push(answer)
  else
    rows.splice(
      rows.findIndex((o) => o.at > answer.at),
      0,
      answer,
    )
}

export function reviseObservation(data: Journal, answer: Observation) {
  const index = data.observations.findIndex((o) => o.id === answer.id)
  const existing = data.observations[index]
  if (!existing || existing.version !== answer.version) throw Error('Замер изменён или удалён.')
  const { at, answers, results, method } = answer
  const revised = { ...existing, at, answers, results, method }
  if (existing.at === at) data.observations[index] = revised
  else {
    data.observations.splice(index, 1)
    recordObservation(data, revised)
  }
}

export function removeSession(data: Journal, id: string) {
  if (data.pending?.id === id || data.pending?.queue?.some((ref) => ref.id === id))
    throw Error('Сначала завершите опрос.')
  data.entries = data.entries.filter((e) => e.id !== id)
  data.observations = data.observations.filter((o) => o.session !== id)
}
