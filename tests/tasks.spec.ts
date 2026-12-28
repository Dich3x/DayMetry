import { openDay } from './day-setup'
import { test, expect } from '@playwright/test'

test.beforeEach(async ({ page }) => openDay(page))
test('независимые приоритеты, два режима и пауза при смене задачи', async ({ page }) => {
  page.on('dialog', (d) => d.accept())
  for (const [i, title] of ['Сделать макет', 'Подготовить текст'].entries()) {
    await page.goto('./#/projects')
    await page.getByRole('button', { name: 'Проект', exact: true }).click()
    await page.getByLabel('Название проекта').fill('Проект ' + i)
    await page.getByText('Сохранить проект').click()
    await page.getByText('+ Задача').click()
    await page.getByLabel('Название задачи').fill(title)
    await expect(page.getByLabel('Приоритет в проекте')).toHaveValue('1')
    await page.locator('select[name=mode]').selectOption(i ? 'AI' : 'S')
    await page.locator('select[name=importance]').selectOption(i ? 'P0' : 'P2')
    await page.getByRole('button', { name: 'Сохранить', exact: true }).click()
    await expect(page.getByText(title, { exact: true })).toBeVisible()
  }
  await page.goto('./#/tasks')
  await expect(page.locator('.entry b').first()).toHaveText('Подготовить текст')
  await page.getByLabel('Начать Сделать макет').click()
  await page.getByText('Сменить занятие').click()
  await page.getByRole('dialog').getByText('Подготовить текст').click()
  await expect(page.locator('.hero h2')).toHaveText('Подготовить текст')
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await page.reload()
  await expect(page.locator('.hero h2')).toHaveText('Подготовить текст')
  await page.goto('./#/tasks')
  await expect(page.getByLabel('Завершить досрочно Сделать макет')).toBeEnabled()
  await expect(page.getByLabel('Продолжить Сделать макет')).toBeVisible()
  await page.getByLabel('Остановить Подготовить текст').click()
  await expect(page.getByLabel('Начать Подготовить текст')).toBeVisible()
  await page.getByLabel('Продолжить Сделать макет').click()
  await expect(page.locator('.hero h2')).toHaveText('Сделать макет')
  await expect(page.getByRole('region', { name: 'Начатые сегодня' }).getByRole('listitem')).toHaveCount(
    1,
  )
})
