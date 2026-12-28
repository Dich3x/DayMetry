import { openDay } from './day-setup'
import { expect, onboardTest as test, type Page } from './day-setup'
import { createTimerTask, switchTask } from './sessions'

async function at(page: Page, minutes: number) {
  await page.clock.setFixedTime(new Date(2026, 6, 4, 10, minutes))
}

function step(page: Page, number: number) {
  return page.getByRole('group', { name: 'Шаг ' + number, exact: true })
}

async function newTask(page: Page, title: string) {
  await page.goto('./#/tasks')
  await page.getByText('+ Задача').click()
  await page.getByLabel('Название задачи').fill(title)
}

async function save(page: Page) {
  await page.getByRole('button', { name: 'Сохранить', exact: true }).click()
  await expect(page.getByText('+ Задача')).toBeVisible()
}

test('рабочий блок, минимум, смена задачи и три круга с автоматическим окончанием', async ({ page }) => {
  await at(page, 0)
  await openDay(page)
  await createTimerTask(page, 'Книга')
  await newTask(page, 'Разработка')
  await page.getByLabel('Помодоро').check()
  await expect(step(page, 1).getByLabel('Минимум, мин')).toHaveValue('15')
  await expect(step(page, 1).getByLabel('Максимум, мин')).toHaveValue('45')
  await expect(page.getByLabel('Количество повторений')).toHaveValue('3')
  await page.getByLabel('Помодоро').scrollIntoViewIfNeeded()
  await page.screenshot({ path: 'test-results/pomodoro-editor.png' })
  await save(page)
  await expect(page.getByText(/Помодоро · 2 × 3/)).toBeVisible()
  await page.getByLabel('Начать Разработка').click()
  const hero = page.getByRole('region', { name: 'Помодоро' })
  await expect(hero).toContainText('Рабочий блок')
  await expect(hero).toContainText('Круг 1 из 3 · Шаг 1 из 2')
  await at(page, 10)
  await expect(page.getByText('До минимума 5:00')).toBeVisible()
  await hero.getByText('Далее').click()
  const dialog = page.getByRole('dialog')
  await expect(dialog).toContainText('минимум 15 мин')
  await dialog.getByText('Отмена').click()
  await expect(hero.locator('strong')).toHaveText('00:10:00')
  await hero.getByText('Далее').click()
  await dialog.getByText('Перейти дальше').click()
  await expect(hero.locator('h2')).toHaveText('Отдых')
  await at(page, 12)
  await switchTask(page, 'Книга')
  await expect(page.locator('.hero h2')).toHaveText('Книга')
  await at(page, 40)
  await page.reload()
  await page.getByLabel('Продолжить Разработка').click()
  await expect(hero.locator('strong')).toHaveText('00:02:00')
  await at(page, 43)
  await expect(hero).toContainText('Круг 2 из 3 · Шаг 1 из 2')
  await expect(hero.locator('strong')).toHaveText('00:00:00')
  await page.screenshot({ path: 'test-results/pomodoro-running.png' })
  await at(page, 93)
  await page.reload()
  await expect(hero).toContainText('Круг 3 из 3 · Шаг 1 из 2')
  await at(page, 145)
  await expect(page.getByText('Помодоро завершено · Разработка')).toBeVisible()
  await expect(page.locator('button.entry').filter({ hasText: 'Разработка' })).toContainText(
    '1 ч 55 мин',
  )
  await expect(page.getByLabel('Продолжить Книга')).toBeVisible()
  await page.reload()
  await expect(page.locator('button.entry').filter({ hasText: 'Разработка' })).toHaveCount(1)
})

test('разминка, упражнения без времени и два отдыха разной длины на телефоне', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 })
  await at(page, 0)
  await openDay(page)
  await newTask(page, 'Тренировка')
  await page.getByLabel('Помодоро').check()
  await page.getByLabel('Количество повторений').fill('2')
  await page.getByLabel('Удалить шаг 2').click()
  const steps = ['Разминка', 'Подтягивания', 'Отдых', 'Отжимания', 'Отдых']
  for (const [i, title] of steps.entries()) {
    if (i) await page.getByText('Добавить шаг').click()
    const row = step(page, i + 1)
    await row.getByLabel('Название шага').fill(title)
    if (i === 0) {
      await row.getByLabel('Ограничение времени').selectOption({ label: 'Минимальное' })
      await row.getByLabel('Минимум, мин').fill('5')
    } else if (i === 2 || i === 4) {
      await row.getByLabel('Ограничение времени').selectOption({ label: 'Точное' })
      await row.getByLabel('Длительность, мин').fill(i === 2 ? '3' : '5')
    }
  }
  await page.getByLabel('Шаг 4 выше').click()
  await expect(step(page, 3).getByLabel('Название шага')).toHaveValue('Отжимания')
  await page.getByLabel('Шаг 3 ниже').click()
  await expect(step(page, 3).getByLabel('Длительность, мин')).toHaveValue('3')
  await step(page, 4).scrollIntoViewIfNeeded()
  await page.screenshot({ path: 'test-results/pomodoro-editor-mobile.png' })
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375)
  await save(page)
  await page.getByLabel('Начать Тренировка').click()
  await expect(page.getByText('До минимума 5:00')).toBeVisible()
  await at(page, 5)
  await expect(page.getByText('Минимум достигнут')).toBeVisible()
  const hero = page.locator('.hero')
  await hero.getByText('Далее').click()
  await expect(hero.locator('h2')).toHaveText('Подтягивания')
  await expect(hero).toContainText('Без ограничения')
  await at(page, 20)
  await page.reload()
  await expect(hero.locator('strong')).toHaveText('00:15:00')
  await page.screenshot({ path: 'test-results/pomodoro-mobile.png' })
  await hero.getByText('Далее').click()
  await expect(page.getByText('До цели 3:00')).toBeVisible()
  await at(page, 21)
  await hero.getByLabel('Пауза').click()
  await expect(hero.getByLabel('Продолжить')).toBeVisible()
  await at(page, 31)
  await page.reload()
  await expect(page.getByText('До цели 2:00')).toBeVisible()
  await hero.getByLabel('Продолжить').click()
  await expect(hero.getByLabel('Пауза')).toBeVisible()
  await at(page, 33)
  await expect(hero.locator('h2')).toHaveText('Отжимания')
  await hero.getByText('Далее').click()
  await expect(page.getByText('До цели 5:00')).toBeVisible()
  await at(page, 38)
  await expect(hero).toContainText('Круг 2 из 2 · Шаг 1 из 5')
  await hero.getByLabel('Остановить').click()
  await expect(page.getByRole('dialog')).toContainText('Оставшиеся шаги будут пропущены')
  await page.getByText('Всё равно завершить').click()
  await expect(page.locator('button.entry').filter({ hasText: 'Тренировка' })).toContainText('28 мин')
})

test('помодоро и подзадачи исключают друг друга, обычные шаги остаются доступны', async ({ page }) => {
  await openDay(page)
  await newTask(page, 'Учёба')
  await save(page)
  await newTask(page, 'Математика')
  await page.getByLabel('Основная задача').selectOption({ label: 'Учёба' })
  await page.getByLabel('Помодоро').check()
  await expect(page.getByLabel('Добавить подзадачу')).toHaveCount(0)
  await save(page)
  await expect(page.getByLabel('Начать Учёба')).toHaveCount(0)
  await page.locator('.entry b').filter({ hasText: 'Учёба' }).click()
  await expect(page.getByRole('checkbox', { name: 'Помодоро' })).toBeDisabled()
  await page.getByText('Отмена', { exact: true }).click()
  await newTask(page, 'Пример')
  await expect(
    page.locator('select[name=parent] option').filter({ hasText: 'Математика — включено помодоро' }),
  ).toBeDisabled()
  await page.getByText('Отмена', { exact: true }).click()
  await page.getByLabel('Начать Математика').click()
  await expect(page.getByRole('region', { name: 'Помодоро' })).toContainText('Рабочий блок')
})

test('смена шага закрывает старое предупреждение, две вкладки сохраняют один результат', async ({
  page,
}) => {
  await at(page, 0)
  await openDay(page)
  await newTask(page, 'Ритм')
  await page.getByLabel('Помодоро').check()
  await page.getByLabel('Количество повторений').fill('1')
  for (const n of [1, 2]) {
    await step(page, n).getByLabel('Ограничение времени').selectOption({ label: 'Точное' })
    await step(page, n).getByLabel('Длительность, мин').fill('1')
  }
  await save(page)
  await page.getByLabel('Начать Ритм').click()
  await page.locator('.hero').getByText('Далее').click()
  await expect(page.getByRole('dialog')).toContainText('Минимум не достигнут')
  const second = await page.context().newPage()
  await second.goto('./')
  await expect(second.locator('.hero h2')).toHaveText('Рабочий блок')
  await at(page, 1)
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(second.locator('.hero h2')).toHaveText('Отдых')
  await at(page, 5)
  for (const tab of [page, second]) {
    await expect(tab.locator('button.entry').filter({ hasText: 'Ритм' })).toHaveCount(1)
    await expect(tab.locator('button.entry').filter({ hasText: 'Ритм' })).toContainText('2 мин')
  }
})
