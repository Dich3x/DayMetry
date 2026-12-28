import { createContext, useContext } from 'react'

export const hintPreferenceKey = 'daymetry-hint-level'
export const hintLevels = ['off', 'brief', 'detailed'] as const
export type HintLevel = (typeof hintLevels)[number]

export function parseHintLevel(value: string | null): HintLevel | undefined {
  return hintLevels.find((level) => level === value)
}

/** A missing preference on an existing installation must not trigger the welcome dialog. */
export function initialHintLevel(value: string | null, existing: boolean): HintLevel | undefined {
  return parseHintLevel(value) ?? (existing ? 'detailed' : undefined)
}

export function hintText(level: HintLevel, short: string, detailed = short): string | undefined {
  return level === 'off' ? undefined : level === 'brief' ? short : detailed
}

export const HintContext = createContext<HintLevel>('detailed')
export function useHintLevel() {
  return useContext(HintContext)
}
