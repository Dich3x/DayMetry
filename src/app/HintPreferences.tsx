import { useEffect, useState, type ReactNode } from 'react'
import { HintContext, hintPreferenceKey, initialHintLevel, parseHintLevel, type HintLevel } from '@/shared/lib/hints'
import { HintLevelControls } from '@/shared/ui/Hint'
import { Modal } from '@/shared/ui/Modal'

export function HintPreferences({
  existing,
  children,
}: {
  existing: boolean
  children: (level: HintLevel, change: (level: HintLevel) => void) => ReactNode
}) {
  const [level, setLevel] = useState(() => initialHintLevel(localStorage.getItem(hintPreferenceKey), existing))
  const [draft, setDraft] = useState<HintLevel>('detailed')
  useEffect(() => {
    const onStorage = (event: StorageEvent) => {
      if (event.key === hintPreferenceKey) setLevel(parseHintLevel(event.newValue) ?? 'detailed')
    }
    window.addEventListener('storage', onStorage)
    return () => window.removeEventListener('storage', onStorage)
  }, [])
  const choose = (next: HintLevel) => {
    localStorage.setItem(hintPreferenceKey, next)
    setLevel(next)
  }
  useEffect(() => {
    // Record the default for an existing installation, without displaying first-run onboarding.
    if (level && !parseHintLevel(localStorage.getItem(hintPreferenceKey))) {
      localStorage.setItem(hintPreferenceKey, level)
    }
  }, [level])
  if (!level) {
    return (
      <Modal title="Добро пожаловать в DayMetry" required close={() => {}}>
        <div className="stack">
          <p>Планируйте задачи, отслеживайте время и наблюдайте за своим состоянием.</p>
          <HintLevelControls value={draft} change={setDraft} welcome />
          <button type="button" className="primary" onClick={() => choose(draft)}>Продолжить</button>
          <small>Вы сможете изменить выбор в настройках.</small>
        </div>
      </Modal>
    )
  }
  return <HintContext.Provider value={level}>{children(level, choose)}</HintContext.Provider>
}
