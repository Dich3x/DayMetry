import { expect, test } from 'vitest'
import { hintText, initialHintLevel, parseHintLevel } from './hints'

test('fresh install requires choice; existing install defaults to detailed', () => {
  expect(initialHintLevel(null, false)).toBeUndefined()
  expect(initialHintLevel(null, true)).toBe('detailed')
  expect(initialHintLevel('off', true)).toBe('off')
  expect(initialHintLevel('brief', false)).toBe('brief')
  expect(parseHintLevel('unknown')).toBeUndefined()
})

test('hint levels only control optional instructional text', () => {
  expect(hintText('off', 'short', 'long')).toBeUndefined()
  expect(hintText('brief', 'short', 'long')).toBe('short')
  expect(hintText('detailed', 'short', 'long')).toBe('long')
  expect(hintText('detailed', 'short')).toBe('short')
})
