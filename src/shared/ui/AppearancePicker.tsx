import { useState } from 'react'
import {
  Briefcase,
  Building2,
  FileText,
  Presentation,
  Calendar,
  Folder,
  ClipboardList,
  Clock,
  CodeXml,
  Terminal,
  Database,
  Server,
  GitBranch,
  Bug,
  Laptop,
  Globe,
  Brain,
  Network,
  Bot,
  Cpu,
  CircuitBoard,
  Sparkles,
  Scan,
  Binary,
  BookOpen,
  School,
  GraduationCap,
  Pencil,
  PenLine,
  Library,
  Notebook,
  Lightbulb,
  Sigma,
  Calculator,
  ChartLine,
  Triangle,
  Pi,
  Percent,
  Hash,
  FunctionSquare,
  Heart,
  HeartPulse,
  Pill,
  Moon,
  Stethoscope,
  Bandage,
  Droplets,
  Apple,
  Dumbbell,
  Bike,
  Footprints,
  PersonStanding,
  Waves,
  Timer,
  Medal,
  Mountain,
  Coffee,
  Sofa,
  Sun,
  Palmtree,
  Headphones,
  Gamepad2,
  Film,
  Umbrella,
  House,
  BrushCleaning,
  Wrench,
  ShoppingCart,
  CookingPot,
  Shirt,
  Car,
  Sprout,
  Palette,
  Camera,
  Music,
  Mic,
  Paintbrush,
  Image,
  Clapperboard,
  Guitar,
  Wallet,
  CreditCard,
  Coins,
  Banknote,
  PiggyBank,
  Receipt,
  ChartColumn,
  MessageCircle,
  Phone,
  Users,
  Mail,
  Video,
  Hand,
  Handshake,
  Target,
  Flag,
  Trophy,
  Rocket,
  Check,
  ListChecks,
  Compass,
  Star,
  Flame,
  Zap,
  Bookmark,
  Bell,
  MapPin,
  Puzzle,
} from 'lucide-react'
import { colorGroups, contrastInk, iconGroups, type Appearance } from '../lib/appearance'
import './pickers.css'
const icons = {
  Briefcase,
  Building2,
  FileText,
  Presentation,
  Calendar,
  Folder,
  ClipboardList,
  Clock,
  CodeXml,
  Terminal,
  Database,
  Server,
  GitBranch,
  Bug,
  Laptop,
  Globe,
  Brain,
  Network,
  Bot,
  Cpu,
  CircuitBoard,
  Sparkles,
  Scan,
  Binary,
  BookOpen,
  School,
  GraduationCap,
  Pencil,
  PenLine,
  Library,
  Notebook,
  Lightbulb,
  Sigma,
  Calculator,
  ChartLine,
  Triangle,
  Pi,
  Percent,
  Hash,
  FunctionSquare,
  Heart,
  HeartPulse,
  Pill,
  Moon,
  Stethoscope,
  Bandage,
  Droplets,
  Apple,
  Dumbbell,
  Bike,
  Footprints,
  PersonStanding,
  Waves,
  Timer,
  Medal,
  Mountain,
  Coffee,
  Sofa,
  Sun,
  Palmtree,
  Headphones,
  Gamepad2,
  Film,
  Umbrella,
  House,
  BrushCleaning,
  Wrench,
  ShoppingCart,
  CookingPot,
  Shirt,
  Car,
  Sprout,
  Palette,
  Camera,
  Music,
  Mic,
  Paintbrush,
  Image,
  Clapperboard,
  Guitar,
  Wallet,
  CreditCard,
  Coins,
  Banknote,
  PiggyBank,
  Receipt,
  ChartColumn,
  MessageCircle,
  Phone,
  Users,
  Mail,
  Video,
  Hand,
  Handshake,
  Target,
  Flag,
  Trophy,
  Rocket,
  Check,
  ListChecks,
  Compass,
  Star,
  Flame,
  Zap,
  Bookmark,
  Bell,
  MapPin,
  Puzzle,
} satisfies Record<NonNullable<Appearance['icon']>, typeof Star>

const defaultColor = '#695aea'

export function Mark({ item, size = 19 }: { item: Appearance; size?: number }) {
  if (!item.icon) return null
  const Icon = icons[item.icon]
  return <Icon size={size} style={{ color: item.color, flexShrink: 0 }} aria-hidden="true" />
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
  const [color, setColor] = useState(value?.color?.toLowerCase() ?? defaultColor)
  const selected = iconGroups
    .flatMap((group) => group.icons.map(([key, name]) => ({ key, name })))
    .find((entry) => entry.key === icon)
  const contrast = contrastInk(color)
  const tones = ['Светлый', 'Основной', 'Насыщенный']
  return (
    <details className="appearance">
      <summary>
        <span className="appearance-preview" style={{ background: contrast }}>
          <Mark item={{ icon, color }} />
        </span>{' '}
        Значок и цвет
      </summary>
      <input type="hidden" name={prefix + 'icon'} value={icon} />
      <div className="appearance-details">
        <p className="appearance-selected" role="status">
          Выбрано: {selected?.name} · {color.toUpperCase()}
        </p>
        <div className="appearance-icon-groups" role="group" aria-label="Значки по категориям">
          {iconGroups.map((group) => (
            <div
              className="appearance-category"
              key={group.name}
              role="group"
              aria-label={group.name}
            >
              <p>{group.name}</p>
              <div className="icon-choices">
                {group.icons.map(([key, name]) => (
                  <button
                    type="button"
                    title={name}
                    aria-label={name}
                    key={key}
                    aria-pressed={key === icon}
                    onClick={() => setIcon(key)}
                  >
                    <span className="appearance-icon-tile" style={{ background: contrast }}>
                      <Mark item={{ icon: key, color }} />
                    </span>
                    {key === icon && (
                      <Check size={12} className="appearance-icon-check" aria-hidden="true" />
                    )}
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>
        <div className="appearance-color-groups" role="group" aria-label="Готовые цвета">
          {colorGroups.map((group) => (
            <div
              className="appearance-category"
              key={group.name}
              role="group"
              aria-label={group.name}
            >
              <p>{group.name}</p>
              <div className="color-choices">
                {group.colors.map((c, i) => (
                  <button
                    type="button"
                    key={c}
                    title={tones[i] + ' · ' + group.name + ' · ' + c.toUpperCase()}
                    aria-label={group.name + ' — ' + tones[i].toLowerCase()}
                    aria-pressed={color === c}
                    style={{ background: c, color: contrastInk(c) }}
                    onClick={() => setColor(c)}
                  >
                    {color === c && <Check size={18} aria-hidden="true" />}
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>
        <label className="appearance-custom">
          Свой цвет
          <input
            type="color"
            aria-label="Свой цвет"
            name={prefix + 'color'}
            value={color}
            onChange={(e) => setColor(e.target.value)}
          />
        </label>
      </div>
    </details>
  )
}
