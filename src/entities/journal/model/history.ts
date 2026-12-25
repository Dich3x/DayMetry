import { type Journal } from './schema'

export function removeSession(data: Journal, id: string) {
  if (data.pending?.id === id) throw Error('Сначала завершите опрос.')
  data.entries = data.entries.filter((e) => e.id !== id)
  data.observations = data.observations.filter((o) => o.session !== id)
}
