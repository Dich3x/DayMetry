import { z } from 'zod'

// Earlier journals store only minutes, which has always been the upper limit.
export const timeLimits = z
  .object({
    minutes: z.number().positive().nullable(),
    minMinutes: z.number().positive().optional(),
  })
  .refine(({ minMinutes, minutes }) => !minMinutes || minutes === null || minMinutes <= minutes, {
    message: 'Максимум не может быть меньше минимума.',
  })

export type TimeLimits = z.infer<typeof timeLimits>

export function timeMode({ minMinutes, minutes }: TimeLimits) {
  if (minutes === null) return minMinutes ? 'minimum' : 'none'
  if (!minMinutes) return 'maximum'
  return minMinutes === minutes ? 'exact' : 'range'
}

export function timeLabel(limits: TimeLimits) {
  const { minMinutes, minutes } = limits
  switch (timeMode(limits)) {
    case 'minimum':
      return 'от ' + minMinutes + ' мин'
    case 'maximum':
      return 'до ' + minutes + ' мин'
    case 'range':
      return minMinutes + '–' + minutes + ' мин'
    case 'exact':
      return minutes + ' мин'
    case 'none':
      return 'Без ограничения'
  }
}

export function timeProgress({ minMinutes, minutes }: TimeLimits, seconds: number) {
  const clock = (s: number) => Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0')
  if (minMinutes && minMinutes !== minutes && seconds < minMinutes * 60)
    return 'До минимума ' + clock(Math.ceil(minMinutes * 60 - seconds))
  if (minutes === null) return minMinutes ? 'Минимум достигнут' : ''
  const left = Math.ceil(minutes * 60 - seconds)
  if (left <= 0) return 'Время вышло · сверх плана ' + clock(-left)
  return (minMinutes === minutes ? 'До цели ' : 'До максимума ') + clock(left)
}
