import { field, latest, template, type Field, type Template } from './survey'
import type { Journal } from './schema'

type Preset = Pick<Template, 'name' | 'icon' | 'color' | 'fields'> & {
  id: string
  description: string
}

function metric(name: string, icon: Field['icon'], kind: Field['kind'] = 'Шкала', unit = '') {
  return field.parse({ name, icon, kind, unit })
}

export const presets: Preset[] = [
  {
    id: 'state',
    name: 'Моё состояние',
    description: 'Для коротких замеров в течение дня.',
    icon: 'Heart',
    color: '#d95184',
    fields: [
      metric('Энергия', 'Zap'),
      metric('Мотивация', 'Flame'),
      metric('Концентрация', 'Target'),
      metric('Настроение', 'Sun'),
      metric('Самочувствие', 'Heart'),
    ],
  },
  {
    id: 'morning',
    name: 'Начало дня',
    description: 'Как вы спали и что хотите сделать сегодня.',
    icon: 'Sun',
    color: '#da9040',
    fields: [
      metric('Качество сна', 'Star'),
      metric('Бодрость', 'Zap'),
      metric('Вес', 'ChartLine', 'Число', 'кг'),
      metric('Главная задача дня', 'Target', 'Текст'),
    ],
  },
  {
    id: 'focus',
    name: 'Работа и учёба',
    description: 'Для разбора рабочего или учебного занятия.',
    icon: 'BookOpen',
    color: '#695aea',
    fields: [
      metric('Концентрация', 'Brain'),
      metric('Сложность', 'ChartLine'),
      metric('Отвлечения', 'Target', 'Число', 'раз'),
      metric('Задача выполнена', 'Check', 'Да / нет'),
    ],
  },
  {
    id: 'training',
    name: 'Тренировка',
    description: 'Для оценки нагрузки после тренировки.',
    icon: 'Dumbbell',
    color: '#e35f3a',
    fields: [
      metric('Нагрузка', 'Flame'),
      metric('Средний пульс', 'Heart', 'Число', 'уд/мин'),
      metric('Самочувствие', 'Zap'),
      metric('Заметка о тренировке', 'PenLine', 'Текст'),
    ],
  },
  {
    id: 'rest',
    name: 'Отдых',
    description: 'Помог ли перерыв восстановить силы.',
    icon: 'Sprout',
    color: '#139b90',
    fields: [
      metric('Напряжение до отдыха', 'ChartLine'),
      metric('Напряжение после отдыха', 'Sprout'),
      metric('Энергия после отдыха', 'Zap'),
      metric('Что помогло отдохнуть', 'PenLine', 'Текст'),
    ],
  },
  {
    id: 'evening',
    name: 'Итоги дня',
    description: 'Для вечерней записи перед сном.',
    icon: 'Star',
    color: '#4588ec',
    fields: [
      metric('Настроение', 'Sun'),
      metric('Усталость', 'Zap'),
      metric('Удовлетворённость днём', 'Star'),
      metric('Что запомнилось', 'PenLine', 'Текст'),
    ],
  },
]

// Check the latest saved data inside the journal transaction, including additions from other tabs.
export function addPreset(data: Journal, preset: Preset) {
  const sets = latest(data.templates)
  if (sets.some((t) => t.presetId === preset.id)) return
  const names = new Set(sets.map((t) => t.name.trim().toLowerCase()))
  let name = preset.name
  for (let n = 2; names.has(name.toLowerCase()); n++) name = preset.name + ' (' + n + ')'
  data.templates.push(presetTemplate(preset, name))
}

export function presetTemplate(preset: Preset, name = preset.name) {
  const { id, color, icon, fields } = preset
  return template.parse({
    id: crypto.randomUUID(),
    version: crypto.randomUUID(),
    presetId: id,
    name,
    icon,
    color,
    fields: fields.map((f) => ({ ...f, color })),
    date: Date.now(),
    comment: 'Из шаблона «' + preset.name + '»',
  })
}
