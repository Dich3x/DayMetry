import { Monitor, Moon, Sun } from 'lucide-react'
import { update, type Journal } from '@/entities/journal'

const themes = [
  ['light', 'Светлая', Sun],
  ['system', 'Системная', Monitor],
  ['dark', 'Тёмная', Moon],
] as const

export function Theme({ theme }: { theme: Journal['theme'] }) {
  function select(key: (typeof themes)[number][0]) {
    void update((d) => {
      d.theme = key
    })
  }

  return (
    <div className="themes">
      {themes.map(([key, name, Icon]) => (
        <button
          key={key}
          title={name}
          aria-label={name}
          aria-pressed={key === theme}
          onClick={() => select(key)}
        >
          <Icon size={17} />
          <span>{name}</span>
        </button>
      ))}
    </div>
  )
}
