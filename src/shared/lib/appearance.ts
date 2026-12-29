import { z } from 'zod'

export const iconGroups = [
  {
    name: 'Работа',
    icons: [
      ['Briefcase', 'Портфель'],
      ['Building2', 'Здание'],
      ['FileText', 'Документы'],
      ['Presentation', 'Презентация'],
      ['Calendar', 'Календарь'],
      ['Folder', 'Папка'],
      ['ClipboardList', 'Список дел'],
      ['Clock', 'Часы'],
    ],
  },
  {
    name: 'Программирование',
    icons: [
      ['CodeXml', 'Код'],
      ['Terminal', 'Терминал'],
      ['Database', 'База данных'],
      ['Server', 'Сервер'],
      ['GitBranch', 'Git'],
      ['Bug', 'Ошибка'],
      ['Laptop', 'Ноутбук'],
      ['Globe', 'Веб'],
    ],
  },
  {
    name: 'Искусственный интеллект',
    icons: [
      ['Brain', 'Мозг'],
      ['Network', 'Нейросеть'],
      ['Bot', 'Робот'],
      ['Cpu', 'Процессор'],
      ['CircuitBoard', 'Схема'],
      ['Sparkles', 'Искры'],
      ['Scan', 'Сканирование'],
      ['Binary', 'Двоичный код'],
    ],
  },
  {
    name: 'Учёба',
    icons: [
      ['BookOpen', 'Книга'],
      ['School', 'Школа'],
      ['GraduationCap', 'Диплом'],
      ['Pencil', 'Карандаш'],
      ['PenLine', 'Ручка'],
      ['Library', 'Библиотека'],
      ['Notebook', 'Блокнот'],
      ['Lightbulb', 'Идея'],
    ],
  },
  {
    name: 'Математика',
    icons: [
      ['Sigma', 'Математика'],
      ['Calculator', 'Калькулятор'],
      ['ChartLine', 'График'],
      ['Triangle', 'Геометрия'],
      ['Pi', 'Пи'],
      ['Percent', 'Процент'],
      ['Hash', 'Число'],
      ['FunctionSquare', 'Функция'],
    ],
  },
  {
    name: 'Здоровье',
    icons: [
      ['Heart', 'Сердце'],
      ['HeartPulse', 'Пульс'],
      ['Pill', 'Лекарства'],
      ['Moon', 'Сон'],
      ['Stethoscope', 'Врач'],
      ['Bandage', 'Перевязка'],
      ['Droplets', 'Вода'],
      ['Apple', 'Питание'],
    ],
  },
  {
    name: 'Спорт',
    icons: [
      ['Dumbbell', 'Гантель'],
      ['Bike', 'Велосипед'],
      ['Footprints', 'Шаги'],
      ['PersonStanding', 'Упражнения'],
      ['Waves', 'Плавание'],
      ['Timer', 'Секундомер'],
      ['Medal', 'Медаль'],
      ['Mountain', 'Горы'],
    ],
  },
  {
    name: 'Отдых',
    icons: [
      ['Coffee', 'Кофе'],
      ['Sofa', 'Диван'],
      ['Sun', 'Солнце'],
      ['Palmtree', 'Пальма'],
      ['Headphones', 'Наушники'],
      ['Gamepad2', 'Игры'],
      ['Film', 'Кино'],
      ['Umbrella', 'Зонт'],
    ],
  },
  {
    name: 'Быт',
    icons: [
      ['House', 'Дом'],
      ['BrushCleaning', 'Уборка'],
      ['Wrench', 'Инструменты'],
      ['ShoppingCart', 'Покупки'],
      ['CookingPot', 'Готовка'],
      ['Shirt', 'Одежда'],
      ['Car', 'Машина'],
      ['Sprout', 'Росток'],
    ],
  },
  {
    name: 'Творчество',
    icons: [
      ['Palette', 'Палитра'],
      ['Camera', 'Камера'],
      ['Music', 'Музыка'],
      ['Mic', 'Микрофон'],
      ['Paintbrush', 'Кисть'],
      ['Image', 'Изображение'],
      ['Clapperboard', 'Видео'],
      ['Guitar', 'Гитара'],
    ],
  },
  {
    name: 'Финансы',
    icons: [
      ['Wallet', 'Кошелёк'],
      ['CreditCard', 'Карта'],
      ['Coins', 'Монеты'],
      ['Banknote', 'Купюры'],
      ['PiggyBank', 'Копилка'],
      ['Receipt', 'Чек'],
      ['ChartColumn', 'Столбчатый график'],
    ],
  },
  {
    name: 'Общение',
    icons: [
      ['MessageCircle', 'Сообщения'],
      ['Phone', 'Телефон'],
      ['Users', 'Пользователи'],
      ['Mail', 'Почта'],
      ['Video', 'Звонок'],
      ['Hand', 'Приветствие'],
      ['Handshake', 'Сотрудничество'],
    ],
  },
  {
    name: 'Цели',
    icons: [
      ['Target', 'Цель'],
      ['Flag', 'Флаг'],
      ['Trophy', 'Кубок'],
      ['Rocket', 'Ракета'],
      ['Check', 'Галочка'],
      ['ListChecks', 'План'],
      ['Compass', 'Компас'],
    ],
  },
  {
    name: 'Разное',
    icons: [
      ['Star', 'Звезда'],
      ['Flame', 'Огонь'],
      ['Zap', 'Молния'],
      ['Bookmark', 'Закладка'],
      ['Bell', 'Колокол'],
      ['MapPin', 'Метка'],
      ['Puzzle', 'Пазл'],
    ],
  },
] as const

export const iconName = z.enum(iconGroups.flatMap((group) => group.icons.map(([key]) => key)))
export const colorGroups = [
  { name: 'Красный', colors: ['#fca5a5', '#ef4444', '#b91c1c'] },
  { name: 'Оранжевый', colors: ['#fdba74', '#f97316', '#c2410c'] },
  { name: 'Янтарный', colors: ['#fcd34d', '#f59e0b', '#b45309'] },
  { name: 'Лаймовый', colors: ['#bef264', '#84cc16', '#4d7c0f'] },
  { name: 'Зелёный', colors: ['#86efac', '#22c55e', '#15803d'] },
  { name: 'Бирюзовый', colors: ['#5eead4', '#14b8a6', '#0f766e'] },
  { name: 'Голубой', colors: ['#7dd3fc', '#0ea5e9', '#0369a1'] },
  { name: 'Синий', colors: ['#93c5fd', '#3b82f6', '#1d4ed8'] },
  { name: 'Индиго', colors: ['#a5b4fc', '#6366f1', '#4338ca'] },
  { name: 'Фиолетовый', colors: ['#c4b5fd', '#8b5cf6', '#6d28d9'] },
  { name: 'Розовый', colors: ['#f9a8d4', '#ec4899', '#be185d'] },
  { name: 'Серый', colors: ['#cbd5e1', '#64748b', '#334155'] },
] as const

export const color = z.string().regex(/^#[0-9a-f]{6}$/i)
export const appearance = {
  icon: iconName.optional(),
  color: color.optional(),
}
export type Appearance = { icon?: z.infer<typeof iconName>; color?: string }
export function readAppearance(data: FormData, prefix = ''): Appearance {
  const value = data.get(prefix + 'icon')
  if (!value) return {}
  return {
    icon: iconName.parse(value),
    color: color.parse(data.get(prefix + 'color')),
  }
}

// Pick whichever contrasting neutral yields a higher WCAG contrast ratio.
export function contrastInk(hex: string) {
  const values = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
  const linear = values.map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
  const luminance = linear[0] * 0.2126 + linear[1] * 0.7152 + linear[2] * 0.0722
  return luminance > Math.sqrt(0.0525) - 0.05 ? '#000000' : '#ffffff'
}
