import { test, expect } from './day-setup'
import { createMetricSet } from './sessions'

test('последний замер отличается от отсутствия значения и сохраняет ноль', async ({ page }) => {
  await createMetricSet(page)
  await page.goto('./#/metrics')
  const value = page.locator('.metric-value-number')
  await expect(value).toHaveText('—')
  await expect(value).toHaveAttribute('data-empty', 'true')
  await page.getByText('Пройти опрос').click()
  await page.getByLabel('Бодрость', { exact: true }).fill('0')
  await page.getByRole('button', { name: 'Сохранить', exact: true }).click()
  await expect(value).toHaveText('0')
  await expect(value).not.toHaveAttribute('data-empty', 'true')
  await page.getByText('Пройти опрос').click()
  await page.getByLabel('Бодрость', { exact: true }).fill('7')
  await page.getByRole('button', { name: 'Сохранить', exact: true }).click()
  await expect(value).toHaveText('7')
  await page.reload()
  await expect(value).toHaveText('7')
})
