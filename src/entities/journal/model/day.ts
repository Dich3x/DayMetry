import { z } from 'zod'
export const daySchema = z.object({
  date: z.string(),
  woke: z.string(),
  bed: z.string(),
  asleep: z.string(),
  end: z.string(),
  autoEnded: z.boolean().optional(),
  sleep: z.number().nonnegative().optional(),
  zone: z.string(),
})
export function local(when = new Date()) {
  return new Date(when.getTime() - when.getTimezoneOffset() * 60000).toISOString().slice(0, 16)
}
export function today(when = new Date()) {
  return local(when).slice(0, 10)
}
export function sleepMinutes(start: string, end: string) {
  return Math.round((Date.parse(end) - Date.parse(start)) / 60000)
}
