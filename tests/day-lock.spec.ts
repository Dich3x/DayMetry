import { expect, onboardTest as test, type Page } from './day-setup'
import { createTimerTask, createActivity } from './sessions'

test('при возвращении на следующий день приглашение появляется снова по времени расписания', async ({
  page,
}) => {
  await page.clock.setFixedTime(new Date('2026-07-04T20:55Z'))
  await page.goto('./#/settings')
  await skip(page)
  await page.getByLabel('Часовой пояс', { exact: true }).selectOption('Europe/Moscow')
  await page.getByRole('button', { name: 'Сохранить расписание' }).click()
  await expect(page.getByText('Расписание сохранено')).toBeVisible()
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')))
  await expect(prompt(page)).toHaveCount(0)
  await page.clock.setFixedTime(new Date('2026-07-04T21:05Z'))
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')))
  await expect(prompt(page)).toBeVisible()
  await page.keyboard.press('Escape')
  await page.goto('./#/tasks')
  await expect(page.getByText('Таймер заблокирован до начала дня')).toBeVisible()
})

function prompt(page: Page) {
  return page.getByRole('dialog', { name: 'Начать день?', exact: true })
}

async function skip(page: Page) {
  await prompt(page).getByRole('button', { name: 'Пропустить' }).click()
  await expect(prompt(page)).toHaveCount(0)
}

async function start(page: Page) {
  await page.getByRole('button', { name: 'Начать день', exact: true }).click()
  const form = page.getByRole('dialog', { name: 'Начать день', exact: true })
  await form.getByRole('button', { name: 'Сохранить' }).click()
  await expect(form).toHaveCount(0)
}

test('после пропуска можно планировать, кнопки таймеров заблокированы до сохранения дня', async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 812 })
  await page.goto('./#/tasks')
  await expect(prompt(page)).toBeVisible()
  await page.screenshot({ path: 'test-results/day-prompt.png' })
  await skip(page)
  await expect(page.getByText('Таймер заблокирован до начала дня')).toBeVisible()
  await page.getByText('+ Задача').click()
  await page.getByLabel('Название задачи').fill('Доклад')
  await page.getByRole('button', { name: 'Сохранить', exact: true }).click()
  await expect(page.getByLabel('Начать Доклад')).toBeDisabled()
  await page.screenshot({ path: 'test-results/day-locked.png' })
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375)
  await createActivity(page, 'Книга')
  await expect(page.getByLabel('Начать Книга')).toHaveCount(0)
  await page.goto('./#/calendar')
  await page.getByRole('button', { name: 'Добавить в план' }).click()
  await page.getByLabel('Занятие или задача').selectOption({ label: 'Книга' })
  await page.getByRole('button', { name: 'Сохранить', exact: true }).click()
  const play = page.getByRole('button', { name: 'Начать', exact: true })
  await expect(play).toHaveCount(0)
  await page.getByRole('button', { name: 'Добавить в план' }).click()
  await page.getByLabel('Занятие или задача').selectOption({ label: 'Доклад' })
  await page.getByRole('button', { name: 'Сохранить', exact: true }).click()
  await expect(play).toBeDisabled()
  await page.goto('./#/')
  await page.getByRole('button', { name: 'Начать задачу', exact: true }).click()
  await expect(play).toBeDisabled()
  await page.getByRole('button', { name: 'Начать день', exact: true }).click()
  await page.getByRole('dialog').getByLabel('Закрыть').click()
  await expect(play).toBeDisabled()
  await page.goto('./#/tasks')
  await expect(prompt(page)).toHaveCount(0)
  await start(page)
  await expect(page.getByLabel('Начать Доклад')).toBeEnabled()
  await page.reload()
  await expect(page.getByLabel('Начать Доклад')).toBeEnabled()
  await expect(prompt(page)).toHaveCount(0)
  await page.goto('./#/activities')
  await expect(page.getByLabel('Начать Книга')).toHaveCount(0)
  await page.goto('./#/calendar')
  await expect(play).toBeEnabled()
})

test('после отбоя возобновление заблокировано, в чтении можно начать следующий день из приглашения', async ({
  page,
}) => {
  const at = (day: number, hour: number, minute: number) =>
    page.clock.setFixedTime(new Date(2026, 6, day, hour, minute))
  await at(4, 21, 0)
  await page.goto('./#/tasks')
  await expect(prompt(page)).toBeVisible()
  await start(page)
  await page.getByText('+ Задача').click()
  await page.getByLabel('Название задачи').fill('Реферат')
  await page.getByRole('button', { name: 'Сохранить', exact: true }).click()
  await page.getByRole('button', { name: 'Чтение', exact: true }).click()
  await page.getByLabel('Начать Реферат').click()
  await expect(page.locator('.hero h2')).toHaveText('Реферат')
  await at(4, 21, 12)
  await page.getByRole('button', { name: 'Завершить день' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Сохранить' }).click()
  const resume = page.getByLabel('Продолжить Реферат')
  await expect(resume).toBeDisabled()
  await page.reload()
  await expect(page.getByText(/День завершён · Отбой в/)).toBeVisible()
  await expect(prompt(page)).toHaveCount(0)
  await at(5, 8, 0)
  await page.reload()
  await skip(page)
  await expect(resume).toBeDisabled()
  await expect(page.getByRole('region', { name: 'Начатые ранее' })).toContainText('00:12:00')
  await page.goto('./#/tasks')
  await expect(resume).toBeDisabled()
  await expect(page.getByLabel('Завершить досрочно Реферат')).toBeDisabled()
  await page.reload()
  await expect(prompt(page)).toBeVisible()
  await start(page)
  await expect(resume).toBeEnabled()
  await at(5, 8, 30)
  await resume.click()
  await expect(page.locator('.hero strong')).toHaveText('00:12:00')
})

test('удаление открытого дня ставит таймер на паузу и блокирует его в другой вкладке', async ({
  page,
}) => {
  await page.goto('./')
  await start(page)
  await createTimerTask(page, 'Чтение книги')
  await page.getByLabel('Начать Чтение книги').click()
  await expect(page.getByLabel('Пауза', { exact: true })).toBeVisible()
  const other = await page.context().newPage()
  other.on('dialog', (dialog) => dialog.accept())
  await other.goto('./#/calendar')
  await other.getByText('Изменить запись дня').click()
  await other.getByText('Удалить запись дня').click()
  await expect(page.getByLabel('Продолжить', { exact: true })).toBeDisabled()
  await expect(page.getByLabel('Продолжить Чтение книги')).toBeDisabled()
  await expect(page.getByLabel('Остановить', { exact: true })).toBeEnabled()
  await start(page)
  await expect(page.getByLabel('Продолжить', { exact: true })).toBeEnabled()
  await expect(other.getByText('Изменить запись дня')).toBeVisible()
})
