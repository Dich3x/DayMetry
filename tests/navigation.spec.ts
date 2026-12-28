import { expect, test } from './day-setup'

test('боковое меню группирует разделы, сохраняя все маршруты', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 })
  await page.goto('./#/tasks')
  const groups = page.getByRole('navigation', { name: 'Разделы приложения' })
  await expect(groups.locator('.nav-group-label')).toHaveText([
    'Ежедневная работа',
    'Дневник',
    'Отчёты',
  ])
  await expect(groups.getByRole('link')).toHaveText([
    'Сегодня', 'Задачи', 'Проекты', 'Календарь', 'Занятия', 'Метрики', 'Шаблоны', 'Аналитика',
  ])
  await groups.getByRole('link', { name: 'Занятия' }).click()
  await expect(page).toHaveURL(/#\/activities$/)
})

test('на 320 px нижнее меню и остальные разделы доступны без горизонтального прокручивания', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 800 })
  await page.goto('./#/tasks')
  await expect(page.locator('.mobile').getByRole('link')).toHaveText(['Сегодня', 'Задачи', 'Календарь'])
  await page.getByRole('button', { name: 'Ещё' }).click()
  const more = page.getByRole('navigation', { name: 'Другие разделы' })
  await expect(more.getByRole('link')).toHaveText([
    'Проекты', 'Занятия', 'Метрики', 'Шаблоны', 'Аналитика', 'Настройки',
  ])
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320)
  await more.getByRole('link', { name: 'Проекты' }).click()
  await expect(page).toHaveURL(/#\/projects$/)
})
