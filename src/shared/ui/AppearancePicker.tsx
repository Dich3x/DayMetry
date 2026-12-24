import { useState } from 'react'
import {
  BookOpen,
  CodeXml,
  Coffee,
  Footprints,
  Dumbbell,
  Headphones,
  Sigma,
  Sun,
  Folder,
  Star,
  Heart,
  Flame,
  Rocket,
  Check,
  PenLine,
  Target,
  Calendar,
  ChartLine,
  Music,
  Brain,
  Sprout,
  Zap,
  Briefcase,
  Bike,
} from 'lucide-react'
import { iconName, type Appearance } from '../lib/appearance'
import './pickers.css'
const icons = {
  BookOpen,
  CodeXml,
  Coffee,
  Footprints,
  Dumbbell,
  Headphones,
  Sigma,
  Sun,
  Folder,
  Star,
  Heart,
  Flame,
  Rocket,
  Check,
  PenLine,
  Target,
  Calendar,
  ChartLine,
  Music,
  Brain,
  Sprout,
  Zap,
  Briefcase,
  Bike,
}
const names = [
  'Книга',
  'Код',
  'Кофе',
  'Шаги',
  'Гантель',
  'Наушники',
  'Математика',
  'Солнце',
  'Папка',
  'Звезда',
  'Сердце',
  'Огонь',
  'Ракета',
  'Галочка',
  'Ручка',
  'Цель',
  'Календарь',
  'График',
  'Музыка',
  'Мозг',
  'Росток',
  'Молния',
  'Портфель',
  'Велосипед',
]
const colors = [
  '#695aea',
  '#4588ec',
  '#139b90',
  '#699c31',
  '#da9040',
  '#e35f3a',
  '#d95184',
  '#9758d7',
  '#748398',
]
export function Mark({ item, size = 19 }: { item: Appearance; size?: number }) {
  if (!item.icon) return null
  const Icon = icons[item.icon]
  return <Icon size={size} style={{ color: item.color }} aria-hidden="true" />
}
export function AppearancePicker({
  value,
  prefix = '',
  fallback = 'Star',
}: {
  value?: Appearance
  prefix?: string
  fallback?: Appearance['icon']
}) {
  const [icon, setIcon] = useState(value?.icon ?? fallback)
  const [color, setColor] = useState(value?.color ?? colors[0])
  return (
    <details className="appearance">
      <summary>
        <Mark item={{ icon, color }} /> Значок и цвет
      </summary>
      <input type="hidden" name={prefix + 'icon'} value={icon} />
      <div className="icon-choices">
        {iconName.options.map((key, i) => (
          <button
            type="button"
            title={names[i]}
            key={key}
            aria-pressed={key === icon}
            onClick={() => setIcon(key)}
          >
            <Mark item={{ icon: key, color }} />
          </button>
        ))}
      </div>
      <div className="color-choices">
        {colors.map((c) => (
          <button
            type="button"
            key={c}
            title={c}
            aria-pressed={color === c}
            style={{ background: c }}
            onClick={() => setColor(c)}
          >
            {color === c && <Check size={15} />}
          </button>
        ))}
        <input
          type="color"
          aria-label="Свой цвет"
          name={prefix + 'color'}
          value={color}
          onChange={(e) => setColor(e.target.value)}
        />
      </div>
    </details>
  )
}
