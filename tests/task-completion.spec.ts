import { readFile } from 'node:fs/promises'
import { expect, test, type Page } from '@playwright/test'
import { openDay, skipDayPrompts } from './day-setup'
import { createActivity, createMetricSet } from './sessions'

const time = (minute: number) => new Date(2026, 6, 4, 10, minute)

async function addTask(page: Page, title: string, linked = false) {
  await page.getByText('+ Задача').click()
  await page.getByLabel('Название задачи').fill(title)
  await expect(page.locator('select[name=status] option[value="Готово"]')).toBeDisabled()
  if (linked) {
    await page.locator('select[name=activity]').selectOption({ label: 'Чтение книг' })
    await page.getByLabel('Режим времени').selectOption({ label: 'Минимальное' })
    await page.getByLabel('Минимум, мин').fill('15')
  }
  await page.getByRole('button', { name: 'Сохранить', exact: true }).click()
  await expect(page.getByText(title, { exact: true })).toBeVisible()
}

async function backup(page: Page) {
  await page.goto('./#/settings')
  const download = page.waitForEvent('download')
  await page.getByText('Скачать копию JSON').click()
  return JSON.parse(await readFile(await (await download).path(), 'utf8')).data
}

test('отмена сохраняет таймер, опрос завершает задачу без времени на заполнение и второго замера', async ({
  page,
}) => {
  await page.clock.setFixedTime(time(0))
  await openDay(page)
  await createMetricSet(page)
  await createActivity(page, 'Чтение книг', 'Самооценка')
  await page.goto('./#/tasks')
  await addTask(page, 'Прочитать главу', true)
  await page.getByLabel('Начать Прочитать главу').click()
  await expect(page.locator('.hero h2')).toHaveText('Прочитать главу')
  await page.clock.setFixedTime(time(3))
  await page.goto('./#/tasks')
  const finish = page.getByLabel('Завершить досрочно Прочитать главу')
  const dialog = page.getByRole('dialog')
  await finish.click()
  await expect(dialog).toHaveAccessibleName('Завершить досрочно?')
  await expect(dialog).toContainText('Минимум не достигнут')
  await expect(dialog).toContainText('15 мин')
  await page.screenshot({ path: 'test-results/task-warning.png' })
  await dialog.getByText('Отмена').click()
  await expect(page.getByText('Таймер идёт')).toBeVisible()
  await finish.click()
  await dialog.getByText('Завершить с метриками').click()
  await expect(dialog.getByLabel('Набор метрик').locator('option:checked')).toHaveText('Самооценка')
  await dialog.getByLabel('Бодрость').fill('6')
  await dialog.getByText('Отмена').click()
  await page.clock.setFixedTime(time(5))
  await expect(page.getByText('Всего 00:05:00')).toBeVisible()
  await finish.click()
  await dialog.getByText('Завершить с метриками').click()
  await dialog.getByText('Сохранить и завершить').click()
  await expect(dialog.getByRole('alert')).toContainText('Укажите хотя бы одну оценку')
  await dialog.getByLabel('Бодрость').fill('8')
  await page.clock.setFixedTime(time(9))
  await dialog.getByText('Сохранить и завершить').click()
  const done = page.getByRole('region', { name: 'Завершены' })
  await expect(done).toContainText('Всего 00:05:00')
  await page.reload()
  await expect(done).toContainText('Прочитать главу')
  await expect(dialog).toHaveCount(0)
  const data = await backup(page)
  expect(data.timer).toBeUndefined()
  expect(data.pending).toBeUndefined()
  expect(data.entries).toHaveLength(1)
  expect(data.entries[0].intervals).toEqual([[+time(0), +time(5)]])
  expect(data.observations).toHaveLength(1)
  expect(data.observations[0]).toMatchObject({
    taskId: data.tasks[0].id,
    session: data.entries[0].id,
    event: 'Прочитать главу',
    at: +time(5),
    results: { Бодрость: 8 },
  })
})

test('в проекте завершение на паузе без метрик сохраняет время и оставляет другой таймер запущенным', async ({
  page,
}) => {
  await page.clock.setFixedTime(time(0))
  await openDay(page)
  await createMetricSet(page)
  await createActivity(page, 'Чтение книг', 'Самооценка')
  await page.goto('./#/projects')
  await page.getByRole('button', { name: 'Проект', exact: true }).click()
  await page.getByLabel('Название проекта').fill('Курсовая')
  await page.getByText('Сохранить проект').click()
  await addTask(page, 'Выбрать источники', true)
  await addTask(page, 'Составить план')
  const project = page.url()
  await page.getByLabel('Начать Выбрать источники').click()
  await expect(page.locator('.hero h2')).toHaveText('Выбрать источники')
  await page.clock.setFixedTime(time(4))
  await page.goto(project)
  await page.getByLabel('Переключиться на Составить план').click()
  await expect(page.locator('.hero h2')).toHaveText('Составить план')
  await page.clock.setFixedTime(time(12))
  await page.goto(project)
  await page.getByLabel('Завершить досрочно Выбрать источники').click()
  await page.getByText('Завершить без метрик').click()
  await expect(page.getByRole('region', { name: 'Завершены' })).toContainText('Всего 00:04:00')
  await expect(page.getByRole('region', { name: 'В работе' })).toContainText('Всего 00:08:00')
  await expect(page.getByRole('dialog')).toHaveCount(0)
  const data = await backup(page)
  expect(data.entries).toHaveLength(1)
  expect(data.entries[0].duration).toBe(4)
  expect(data.timer.activity.title).toBe('Составить план')
  expect(data.pausedTimers).toEqual([])
  expect(data.pending).toBeUndefined()
  expect(data.observations).toEqual([])
})

test('без назначенного опроса доступны только завершение и отмена, даже если есть другие наборы', async ({
  page,
}) => {
  await page.clock.setFixedTime(time(0))
  await openDay(page)
  await createMetricSet(page)
  await page.goto('./#/tasks')
  await addTask(page, 'Сдать работу')
  await page.getByLabel('Начать Сдать работу').click()
  await expect(page.locator('.hero h2')).toHaveText('Сдать работу')
  await page.clock.setFixedTime(time(3))
  await page.goto('./#/tasks')
  const finish = page.getByLabel('Завершить досрочно Сдать работу')
  const dialog = page.getByRole('dialog')
  await finish.click()
  await expect(dialog).not.toContainText('метрик')
  await dialog.getByRole('button', { name: 'Отмена' }).click()
  await expect(page.getByText('Таймер идёт')).toBeVisible()
  await page.clock.setFixedTime(time(5))
  await finish.click()
  await page.screenshot({ path: 'test-results/task-simple.png' })
  await dialog.getByRole('button', { name: 'Завершить', exact: true }).click()
  await expect(page.getByRole('region', { name: 'Завершены' })).toContainText('Всего 00:05:00')
  await expect(dialog).toHaveCount(0)
  const data = await backup(page)
  expect(data.entries).toHaveLength(1)
  expect(data.templates).toHaveLength(1)
  expect(data.observations).toEqual([])
  expect(data.pending).toBeUndefined()
  expect(data.timer).toBeUndefined()
})

test('без запуска таймера опрос проекта сохраняет замер после подтверждения', async ({ page }) => {
  await skipDayPrompts(page)
  await page.setViewportSize({ width: 375, height: 812 })
  await createMetricSet(page)
  await createActivity(page, 'Чтение книг', 'Самооценка')
  await page.goto('./#/projects')
  await page.getByRole('button', { name: 'Проект', exact: true }).click()
  await page.getByLabel('Название проекта').fill('Литература')
  await page.locator('select[name=activity]').selectOption({ label: 'Чтение книг' })
  await page.getByText('Сохранить проект').click()
  await addTask(page, 'Сдать работу')
  const finish = page.getByLabel('Завершить досрочно Сдать работу')
  await finish.click()
  await page.getByText('Завершить с метриками').click()
  const dialog = page.getByRole('dialog')
  await expect(dialog.getByLabel('Бодрость')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('region', { name: 'Не начаты' })).toContainText('Сдать работу')
  expect((await backup(page)).observations).toEqual([])
  await page.goto('./#/tasks')
  await finish.click()
  await page.getByText('Завершить с метриками').click()
  await dialog.getByLabel('Бодрость').fill('7')
  await page.screenshot({ path: 'test-results/task-survey-mobile.png' })
  expect(await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true)
  await dialog.getByText('Сохранить и завершить').click()
  await expect(page.getByRole('region', { name: 'Завершены' })).toContainText('Сдать работу')
  const data = await backup(page)
  expect(data.templates).toHaveLength(1)
  expect(data.observations).toHaveLength(1)
  expect(data.observations[0]).toMatchObject({
    version: data.templates[0].version,
    taskId: data.tasks[0].id,
    results: { Бодрость: 7 },
  })
  expect(data.observations[0].session).toBeUndefined()
  expect(data.entries).toEqual([])
  expect(data.days).toEqual([])
})
