import { expect, test } from 'vitest'
import { readFileSync, readdirSync } from 'node:fs'
import { posix } from 'node:path'

const layers = ['shared', 'entities', 'features', 'widgets', 'pages', 'app']
test('модули импортируют нижние слои через публичные точки входа', () => {
  const violations: string[] = []
  for (const file of readdirSync('src', { recursive: true, encoding: 'utf8' })) {
    if (!/\.tsx?$/.test(file)) continue
    const code = readFileSync('src/' + file, 'utf8')
    const [origin, slice] = file.split('/')
    for (const [, specifier] of code.matchAll(/(?:from\s+|import\s*\(\s*)['"]([@.][^'"]+)['"]/g)) {
      if (specifier.startsWith('@') && !specifier.startsWith('@/')) continue
      const dest = specifier.startsWith('@/')
        ? specifier.slice(2)
        : posix.join(posix.dirname(file), specifier)
      const [target, module, ...deep] = dest.split('/')
      if (origin === target && (origin === 'app' || origin === 'shared' || slice === module)) continue
      if (
        !layers.includes(target) ||
        layers.indexOf(target) >= layers.indexOf(origin) ||
        (target !== 'shared' && deep.length)
      )
        violations.push(file + ' → ' + dest)
    }
  }
  expect(violations).toEqual([])
})
