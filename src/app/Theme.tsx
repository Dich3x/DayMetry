import { Monitor, Moon, Sun } from 'lucide-react'
import { useState } from 'react'

const themes = [
  ['light', 'Светлая', Sun],
  ['system', 'Системная', Monitor],
  ['dark', 'Тёмная', Moon],
] as const

export function Theme() {
  const [theme, setTheme] = useState(document.documentElement.dataset.theme)

  function select(key: (typeof themes)[number][0]) {
    localStorage.setItem('theme', key)
    document.documentElement.dataset.theme = key
    setTheme(key)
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
        </button>
      ))}
    </div>
  )
}
