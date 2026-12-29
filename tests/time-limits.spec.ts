import { openDay } from './day-setup'
import { expect, onboardTest as test, type Page } from './day-setup'
import { createTimerTask, switchTask, createActivity, createMetricSet } from './sessions'

async function at(page: Page, minutes: number, seconds = 0) {
  await page.clock.setFixedTime(new Date(2026, 6, 4, 10, minutes, seconds))
}

async function editTime(page: Page, title: string, label: string) {
  await page.getByLabel('Изменить ' + title).click()
  await page.getByLabel('Ограничение времени').selectOption({ label })
}

test('минимум учитывает паузу, предупреждение можно отменить или подтвердить в ленте', async ({
  page,
}) => {
  await at(page, 0)
  await openDay(page)
  await createMetricSet(page)
  await createActivity(page, 'Разминка', 'Самооценка')
  await editTime(page, 'Разминка', 'Минимальное')
  await page.getByLabel('Минимум, мин').fill('5')
  await page.getByText('Сохранить занятие').click()
  await createTimerTask(page, 'Прогулка')
  await createTimerTask(page, 'Разминка', 'Разминка')
  await page.locator('.entry b').filter({ hasText: 'Разминка' }).click()
  await page.getByLabel('Ограничение времени').selectOption({ label: 'Минимальное' })
  await page.getByLabel('Минимум, мин').fill('5')
  await page.getByRole('button', { name: 'Сохранить', exact: true }).click()
  await page.getByLabel('Начать Разминка').click()
  await expect(page.locator('.hero')).toContainText('от 5 мин')
  await at(page, 2)
  await expect(page.getByText('До минимума 3:00')).toBeVisible()
  await page.getByLabel('Остановить', { exact: true }).click()
  const warning = page.getByRole('dialog', { name: 'Минимум не достигнут' })
  await expect(warning).toContainText('00:02:00')
  await warning.getByText('Отмена').click()
  await at(page, 3)
  await expect(page.locator('.hero strong')).toHaveText('00:03:00')
  await switchTask(page, 'Прогулка')
  await expect(page.locator('.hero h2')).toHaveText('Прогулка')
  await at(page, 12)
  await page.reload()
  await page.setViewportSize({ width: 375, height: 812 })
  await page.getByLabel('Остановить таймер Разминка').click()
  await expect(warning).toContainText('минимум 5 мин')
  await expect(warning).toContainText('00:03:00')
  await page.screenshot({ path: 'test-results/time-warning.png' })
  await warning.getByText('Всё равно завершить').click()
  await expect(page.getByRole('dialog')).toHaveAccessibleName('После занятия')
  await page.getByText('Пропустить опрос').click()
  await expect(page.locator('.hero strong')).toHaveText('00:09:00')
  await expect(page.locator('button.entry').filter({ hasText: 'Разминка' })).toContainText('3 мин')
})

test('точное время задачи и подтверждение из списка, затем та же задача без времени', async ({
  page,
}) => {
  await at(page, 0)
  await openDay(page)
  await createActivity(page, 'Спорт')
  await editTime(page, 'Спорт', 'Минимальное')
  await page.getByLabel('Минимум, мин').fill('20')
  await page.getByText('Сохранить занятие').click()
  await page.goto('./#/tasks')
  await page.getByText('+ Задача').click()
  await page.getByLabel('Название задачи').fill('Подтягивания')
  await page.locator('select[name=activity]').selectOption({ label: 'Спорт' })
  await page.getByLabel('Ограничение времени').selectOption({ label: 'Точное' })
  await page.getByLabel('Длительность, мин').fill('3')
  const save = page.getByRole('button', { name: 'Сохранить', exact: true })
  await save.click()
  await page.getByLabel('Начать Подтягивания').click()
  await expect(page.getByRole('region', { name: 'Таймер', exact: true }).locator('.meta')).toContainText(
    '3 мин',
  )
  await expect(
    page.getByRole('region', { name: 'Таймер', exact: true }).locator('.meta'),
  ).not.toContainText(/точн|от 3|до 3/i)
  await expect(page.getByText('До цели 3:00')).toBeVisible()
  await at(page, 2, 59)
  await page.goto('./#/tasks')
  await page.getByLabel('Остановить Подтягивания').click()
  await expect(page.getByRole('dialog')).toContainText('00:02:59')
  await page.getByText('Всё равно завершить').click()
  await expect(page.getByLabel('Начать Подтягивания')).toBeVisible()
  await expect(page.getByLabel('Завершить досрочно Подтягивания')).toBeEnabled()
  await page.getByText('Подтягивания', { exact: true }).click()
  await expect(page.getByLabel('Ограничение времени')).toHaveValue('exact')
  await page.getByLabel('Ограничение времени').selectOption({ label: 'Без ограничения' })
  await expect(page.locator('input[name=minutes]')).toHaveCount(0)
  await save.click()
  await page.getByLabel('Начать Подтягивания').click()
  await expect(page.getByRole('region', { name: 'Таймер', exact: true }).locator('.meta')).toContainText(
    'Без ограничения',
  )
  await at(page, 12, 59)
  await page.reload()
  await expect(page.locator('.hero strong')).toHaveText('00:10:00')
  await expect(page.getByText(/До (минимума|максимума|цели)|Время вышло/)).toHaveCount(0)
  await page.getByLabel('Остановить', { exact: true }).click()
  await expect(page.getByLabel('Остановить', { exact: true })).toHaveCount(0)
  await expect(page.getByRole('dialog')).toHaveCount(0)
})

test('диапазон проверяет границы и отсчитывает время до минимума, затем до максимума', async ({
  page,
}) => {
  await at(page, 0)
  await openDay(page)
  await createActivity(page, 'Рабочий блок')
  await editTime(page, 'Рабочий блок', 'Диапазон')
  await page.getByLabel('Минимум, мин').fill('15')
  await page.getByLabel('Максимум, мин').fill('10')
  await page.getByText('Сохранить занятие').click()
  await expect(page.getByRole('alert')).toContainText('меньше минимума')
  await page.getByLabel('Максимум, мин').fill('45')
  await page.screenshot({ path: 'test-results/time-range.png' })
  await page.getByText('Сохранить занятие').click()
  await expect(page.getByLabel('Начать Рабочий блок')).toHaveCount(0)
  await createTimerTask(page, 'Рабочий блок')
  await page.locator('.entry b').filter({ hasText: 'Рабочий блок' }).click()
  await page.getByLabel('Ограничение времени').selectOption({ label: 'Диапазон' })
  await page.getByLabel('Минимум, мин').fill('15')
  await page.getByLabel('Максимум, мин').fill('45')
  await page.getByRole('button', { name: 'Сохранить', exact: true }).click()
  await expect(page.getByLabel('Начать Рабочий блок')).toBeVisible()
  await page.goto('./#/calendar')
  await page.getByRole('button', { name: 'Добавить в план' }).click()
  await page.getByLabel('Занятие или задача').selectOption({ index: 1 })
  await page.getByRole('button', { name: 'Сохранить', exact: true }).click()
  await expect(page.getByText('План · 30 мин')).toBeVisible()
  await page.getByRole('button', { name: 'Начать', exact: true }).click()
  await expect(page.getByRole('region', { name: 'Таймер', exact: true }).locator('.meta')).toContainText(
    '15–45 мин',
  )
  await expect(page.getByText('До минимума 15:00')).toBeVisible()
  await at(page, 15)
  await expect(page.getByText('До максимума 30:00')).toBeVisible()
  await page.getByLabel('Остановить', { exact: true }).click()
  await expect(page.locator('button.entry').filter({ hasText: 'Рабочий блок' })).toContainText('15 мин')
  await page.goto('./#/activities')
  await editTime(page, 'Рабочий блок', 'Максимальное')
  await expect(page.getByLabel('Максимум, мин')).toHaveValue('45')
  await page.getByText('Сохранить занятие').click()
  await page.goto('./#/tasks')
  await page.locator('.entry b').filter({ hasText: 'Рабочий блок' }).click()
  await page.getByLabel('Ограничение времени').selectOption({ label: 'Максимальное' })
  await expect(page.getByLabel('Максимум, мин')).toHaveValue('45')
  await page.getByRole('button', { name: 'Сохранить', exact: true }).click()
  await page.getByLabel('Начать Рабочий блок').click()
  await expect(page.getByRole('region', { name: 'Таймер', exact: true }).locator('.meta')).toContainText(
    'до 45 мин',
  )
  await at(page, 61)
  await expect(page.getByText('Время вышло · сверх плана 1:00')).toBeVisible()
  await expect(page.locator('.hero strong')).toHaveText('00:46:00')
})
