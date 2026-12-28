import { describe, expect, it } from 'vitest'
import { color, colorGroups, contrastInk, iconGroups, iconName, readAppearance } from './appearance'

describe('appearance options', () => {
  it('extends the accepted schema without invalidating any stored icon keys', () => {
    const legacy = [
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
    ]
    const keys = iconGroups.flatMap((group) => group.icons.map(([key]) => key))
    expect(keys.length).toBeGreaterThanOrEqual(100)
    expect(keys.length).toBeLessThanOrEqual(120)
    expect(new Set(keys).size).toBe(keys.length)
    expect(iconName.options).toEqual(keys)
    for (const key of legacy) expect(iconName.parse(key)).toBe(key)
    expect(iconName.safeParse('not-an-icon').success).toBe(false)
  })

  it('offers 12 groups of three unique shades while accepting legacy/custom colors', () => {
    const swatches = colorGroups.flatMap((group) => [...group.colors])
    expect(colorGroups).toHaveLength(12)
    expect(colorGroups.every((group) => group.colors.length === 3)).toBe(true)
    expect(new Set(swatches).size).toBe(36)
    expect(swatches.every((hex) => color.safeParse(hex).success)).toBe(true)
    expect(color.parse('#139b90')).toBe('#139b90')
    expect(color.parse('#444ABC')).toBe('#444ABC')
    expect(color.safeParse('red').success).toBe(false)
  })

  it('uses a theme-independent neutral with at least 4.5:1 contrast for previews and checkmarks', () => {
    function luminance(hex: string) {
      return [0.2126, 0.7152, 0.0722].reduce((sum, weight, i) => {
        const value = Number.parseInt(hex.slice(1 + i * 2, 3 + i * 2), 16) / 255
        return sum + weight * (value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4)
      }, 0)
    }
    for (const hex of [
      ...colorGroups.flatMap((group) => [...group.colors]),
      '#139b90',
      '#000000',
      '#ffffff',
    ]) {
      const pair = [luminance(hex), luminance(contrastInk(hex))].sort((a, b) => b - a)
      expect((pair[0] + 0.05) / (pair[1] + 0.05)).toBeGreaterThanOrEqual(4.5)
    }
  })

  it('keeps form serialization compatible for old and expanded appearance values', () => {
    const data = new FormData()
    data.set('field0icon', 'Rocket')
    data.set('field0color', '#139b90')
    expect(readAppearance(data, 'field0')).toEqual({
      icon: 'Rocket',
      color: '#139b90',
    })
    data.set('icon', 'Terminal')
    data.set('color', '#fca5a5')
    expect(readAppearance(data)).toEqual({
      icon: 'Terminal',
      color: '#fca5a5',
    })
  })
})
