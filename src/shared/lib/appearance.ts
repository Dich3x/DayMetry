import { z } from 'zod'
export const iconName = z.enum([
  'BookOpen',
  'CodeXml',
  'Coffee',
  'Footprints',
  'Dumbbell',
  'Headphones',
  'Sigma',
  'Sun',
  'Folder',
  'Star',
  'Heart',
  'Flame',
  'Rocket',
  'Check',
  'PenLine',
  'Target',
  'Calendar',
  'ChartLine',
  'Music',
  'Brain',
  'Sprout',
  'Zap',
  'Briefcase',
  'Bike',
])
export const color = z.string().regex(/^#[0-9a-f]{6}$/i)
export const appearance = { icon: iconName.optional(), color: color.optional() }
export type Appearance = { icon?: z.infer<typeof iconName>; color?: string }
export function readAppearance(data: FormData, prefix = ''): Appearance {
  const value = data.get(prefix + 'icon')
  if (!value) return {}
  return { icon: iconName.parse(value), color: color.parse(data.get(prefix + 'color')) }
}
