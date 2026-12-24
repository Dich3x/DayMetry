import { test, expect } from '@playwright/test'
for (const width of [1440, 390]) {
  test('Экран ' + width, async ({ page }) => {
    await page.setViewportSize({ width, height: 960 })
    await page.goto('./')
    await expect(page.getByRole('heading', { name: 'Сегодня' })).toBeVisible()
    expect(await page.evaluate(() => document.body.scrollWidth)).toBe(width)
    await page.evaluate(() => document.fonts.ready)
    await page.screenshot({ path: 'test-results/' + width + '.png' })
    await page.getByLabel('Следующая рекомендация').click()
    await page.getByText('Начать', { exact: true }).click()
    await page.getByLabel('Пауза').click()
    await expect(page.getByLabel('Продолжить')).toBeVisible()
    await page.goto('./#/settings')
    await page.reload()
    await page.getByTitle('Тёмная').last().click()
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
  })
}
for (const width of [1440, 390]) {
  test('План и факт, аналитика ' + width, async ({ page }) => {
    await page.setViewportSize({ width, height: 960 })
    await page.goto('./#/calendar')
    await expect(page.getByRole('button', { name: 'Разработка интерфейса 10:25 – 11:55' })).toBeVisible()
    expect(await page.evaluate(() => document.body.scrollWidth)).toBe(width)
    await page.screenshot({ path: 'test-results/cal' + width + '.png' })
    await page.goto('./#/analytics')
    for (const period of ['День', 'Неделя', 'Месяц']) {
      await page.getByRole('button', { name: period, exact: true }).click()
      if (period === 'День')
        await expect(page.getByRole('heading', { name: '3 ч 45 мин' })).toBeVisible()
      if (period === 'Неделя') await expect(page.locator('.bars>div')).toHaveCount(7)
      if (period === 'Месяц') expect(await page.locator('.bars>div').count()).toBeGreaterThanOrEqual(28)
      expect(await page.evaluate(() => document.body.scrollWidth)).toBe(width)
      if (period === 'Неделя') await page.screenshot({ path: 'test-results/stats' + width + '.png' })
    }
    await page.getByRole('button', { name: 'Диапазон' }).click()
    const dates = page.locator('input[type=datetime-local]')
    const date = (await dates.first().inputValue()).slice(0, 10)
    await dates.first().fill(date + 'T09:30')
    await dates.last().fill(date + 'T10:15')
    await expect(page.getByRole('heading', { name: '35 мин' })).toBeVisible()
  })
}
