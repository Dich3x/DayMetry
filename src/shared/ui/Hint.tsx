import { useId } from 'react'
import { hintText, useHintLevel, type HintLevel } from '@/shared/lib/hints'
import './hints.css'

export { useHintLevel }
export type { HintLevel }

/** Optional instructional text only. Never wrap errors, required notices or safety messages. */
export function Hint({
  short,
  detailed,
  id,
}: {
  short: string
  detailed?: string
  id?: string
}) {
  const text = hintText(useHintLevel(), short, detailed)
  return text === undefined ? null : <small className="interface-hint" id={id}>{text}</small>
}

const choices: { value: HintLevel; label: string; description: string }[] = [
  { value: 'off', label: 'Без подсказок', description: 'Только названия полей и элементы управления.' },
  { value: 'brief', label: 'С подсказками', description: 'Короткие пояснения к элементам интерфейса.' },
  { value: 'detailed', label: 'С подробными подсказками', description: 'Подробные объяснения, примеры и особенности работы.' },
]

export function HintLevelControls({
  value, change, welcome = false,
}: {
  value: HintLevel
  change: (level: HintLevel) => void
  welcome?: boolean
}) {
  const name = useId()
  return (
    <fieldset className="hint-levels">
      <legend>{welcome ? 'Какой уровень подсказок вам подходит?' : 'Подсказки интерфейса'}</legend>
      {choices.map(({ value: level, label, description }) => (
        <label key={level} className="hint-level-option">
          <input type="radio" name={name} checked={value === level} onChange={() => change(level)} />
          <span>
            <b>{label}</b>
            {welcome && level === 'detailed' && <span className="hint-recommended">Рекомендуем</span>}
            <small>{description}</small>
          </span>
        </label>
      ))}
    </fieldset>
  )
}
