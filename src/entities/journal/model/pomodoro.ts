import { z } from 'zod'
import { timeLabel, timeLimits, type TimeLimits } from './timeLimits'

const step = timeLimits.safeExtend({
  title: z.string().trim().min(1),
  subtaskId: z.string().min(1).optional(),
})

export const pomodoro = z
  .object({
    steps: z.array(step).min(1),
    repeats: z.number().int().positive(),
  })
  .refine((p) => Number.isSafeInteger(p.steps.length * p.repeats))

export type Pomodoro = z.infer<typeof pomodoro>
export type PomodoroStep = z.infer<typeof step>

// Both timestamps and step boundaries use accumulated working time, excluding pauses.
export const stepCursor = z.object({
  index: z.number().int().nonnegative(),
  startMs: z.number().nonnegative(),
})

export function timerLabel(item: TimeLimits & { pomodoro?: Pomodoro }) {
  const plan = item.pomodoro
  return plan ? 'Помодоро · ' + plan.steps.length + ' × ' + plan.repeats : timeLabel(item)
}

export function positionAt(plan: Pomodoro, ms: number, cursor = { index: 0, startMs: 0 }) {
  const { steps, repeats } = plan
  const size = steps.length
  const total = size * repeats
  let { index, startMs } = cursor
  // Catch up after a sleeping tab or a reload. Stop at the first manual step.
  while (index < total) {
    const limit = steps[index % size].minutes
    if (limit === null || ms < startMs + limit * 60000) break
    startMs += limit * 60000
    index++
    if (index % size === 0 && index < total) {
      const roundMs = steps.reduce((sum, s) => sum + (s.minutes ?? Infinity) * 60000, 0)
      const skip = Math.min(Math.floor((ms - startMs) / roundMs), (total - index) / size)
      if (skip > 0) {
        startMs += roundMs * skip
        index += size * skip
      }
    }
  }
  const complete = index === total
  const shown = complete ? total - 1 : index
  const current = steps[shown % size]
  return {
    index,
    startMs,
    complete,
    current,
    total,
    size,
    repeats,
    elapsedMs: complete ? (current.minutes ?? 0) * 60000 : Math.max(0, ms - startMs),
    number: (shown % size) + 1,
    round: Math.floor(shown / size) + 1,
    next: index + 1 < total ? steps[(index + 1) % size] : undefined,
  }
}

export type PomodoroPosition = ReturnType<typeof positionAt>
