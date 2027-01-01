import { readFile } from 'node:fs/promises'
import { expect, onboardTest as test, type Page } from './day-setup'
import { openDay } from './day-setup'
import { createActivity, createTimerTask } from './sessions'

const picker = (p: Page) => p.getByRole('region', { name: 'Выбор задачи' })
const button = (p: Page, name: string) => p.getByRole('button', { name, exact: true })

test.use({ hasTouch: true, viewport: { width: 375, height: 812 } })

test('свайпы по дереву, проект рядом с задачей и переопределение занятия у подзадачи', async ({
  page,
}) => {
  await openDay(page)
  await page.goto('./#/activities')
  for (const name of ['Работа', 'Дом']) {
    await page.getByText('+ Группа').click()
    await page.getByLabel('Название группы').fill(name)
    await button(page, 'Создать группу').click()
    await expect(button(page, name)).toBeVisible()
  }
  await createActivity(page, 'Разработка', undefined, 'Работа')
  await createActivity(page, 'Чтение', undefined, 'Дом')
  await page.goto('./#/projects')
  await button(page, 'Проект').click()
  await page.getByLabel('Название проекта').fill('Дневник')
  await page.locator('select[name=activity]').selectOption({ label: 'Разработка' })
  await button(page, 'Сохранить проект').click()
  await page.getByText('+ Задача').click()
  await page.getByLabel('Название задачи').fill('Релиз')
  await expect(page.locator('select[name=activity] option:checked')).toHaveText(
    'Из проекта · Разработка',
  )
  await expect(page.getByText('Группа · Работа', { exact: true })).toBeVisible()
  await button(page, 'Сохранить').click()
  await expect(page.getByLabel('Начать Релиз')).toBeVisible()
  await createTimerTask(page, 'Документация', undefined, 'Релиз')
  await createTimerTask(page, 'Проверить главу', 'Чтение', 'Документация')
  await createTimerTask(page, 'Собрать отчёт', 'Разработка')
  await expect(page.getByLabel('Начать Релиз')).toHaveCount(0)
  await expect(page.getByLabel('Начать Документация')).toHaveCount(0)
  await page.goto('./')
  await page.getByRole('button', { name: 'Начать задачу', exact: true }).click()
  const card = picker(page)
  const title = card.locator('h2')
  const input = await page.context().newCDPSession(page)
  async function swipe(dx: number, dy: number) {
    const box = (await card.boundingBox())!
    const x = box.x + box.width / 2
    const y = box.y + box.height / 2
    await input.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] })
    await input.send('Input.dispatchTouchEvent', {
      type: 'touchMove',
      touchPoints: [{ x: x + dx, y: y + dy }],
    })
    await input.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
  }
  await expect(title).toHaveText('Работа')
  await expect(page.getByText('Настроить рекомендации')).toHaveCount(0)
  await expect(button(page, 'Начать')).toHaveCount(0)
  await swipe(0, -75)
  await expect(title).toHaveText('Разработка')
  await swipe(0, -75)
  await expect(title).toHaveText('Дневник')
  await page.screenshot({ path: 'test-results/picker-project.png' })
  await swipe(-90, 0)
  await expect(title).toHaveText('Собрать отчёт')
  await expect(button(page, 'Начать')).toBeEnabled()
  await swipe(90, 0)
  await expect(title).toHaveText('Дневник')
  await swipe(0, -75)
  await expect(title).toHaveText('Релиз')
  await swipe(0, 75)
  await expect(title).toHaveText('Дневник')
  await button(page, 'Выбрать').click()
  await expect(title).toHaveText('Релиз')
  await button(page, 'Выбрать').click()
  await expect(title).toHaveText('Документация')
  await expect(button(page, 'Начать')).toHaveCount(0)
  await button(page, 'Выбрать').click()
  await expect(title).toHaveText('Проверить главу')
  await expect(card).toContainText('Учёт времени · Дом › Чтение')
  await swipe(0, -75)
  await expect(button(page, 'Начать')).toBeEnabled()
  await page.screenshot({ path: 'test-results/picker-leaf.png' })
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375)
  await button(page, 'Начать').click()
  await expect(page.getByRole('region', { name: 'Таймер', exact: true }).locator('.meta')).toContainText(
    'Дом',
  )
  await button(page, 'Сменить задачу').click()
  await expect(picker(page).locator('h2')).toHaveText('Работа')
  await button(page, 'Закрыть').click()
  await expect(button(page, 'Пауза')).toBeVisible()
  await button(page, 'Остановить').click()
  await expect(page.locator('button.entry')).toContainText('Проверить главу')
  await page.goto('./#/settings')
  await expect(page.getByText('Настроить рекомендации')).toHaveCount(0)
  const download = page.waitForEvent('download')
  await button(page, 'Скачать копию JSON').click()
  const { data } = JSON.parse(await readFile(await (await download).path(), 'utf8'))
  const task = data.tasks.find((t: { title: string }) => t.title === 'Проверить главу')
  expect(data.entries[0].activity).toMatchObject({
    taskId: task.id,
    groupName: 'Дом',
    subject: 'Чтение',
  })
  expect(data.entries[0].associations).toEqual([
    { id: task.id, title: task.title, project: '', projectName: '' },
  ])
  expect(data.entries[0].links).toEqual({ [task.id]: 'В работе' })
})

test('в редакторе можно вернуть наследование и сменить родителя без изменения истории', async ({
  page,
}) => {
  await openDay(page)
  await createActivity(page, 'Чтение')
  await createActivity(page, 'Практика')
  await createTimerTask(page, 'Книга', 'Чтение')
  await createTimerTask(page, 'Курс', 'Практика')
  await createTimerTask(page, 'Урок', undefined, 'Книга')
  const lesson = page.getByText('Урок', { exact: true })
  const activity = page.locator('select[name=activity]')
  const selected = activity.locator('option:checked')
  await lesson.click()
  await expect(selected).toHaveText('Из основной задачи · Чтение')
  await activity.selectOption({ label: 'Практика' })
  await button(page, 'Сохранить').click()
  await page.getByLabel('Начать Урок').click()
  await button(page, 'Остановить').click()
  await expect(page.locator('button.entry')).toContainText('Урок')
  await page.goto('./#/tasks')
  await lesson.click()
  await expect(activity).toHaveValue('Практика')
  await activity.selectOption('')
  await expect(selected).toHaveText('Из основной задачи · Чтение')
  await page.getByLabel('Основная задача').selectOption({ label: 'Курс' })
  await expect(selected).toHaveText('Из основной задачи · Практика')
  await page.getByLabel('Основная задача').selectOption({ label: 'Книга' })
  await button(page, 'Сохранить').click()
  await page.getByLabel('Начать Урок').click()
  await expect(page.getByRole('region', { name: 'Таймер', exact: true }).locator('.meta')).toContainText(
    'Чтение',
  )
  await page.goto('./#/settings')
  const download = page.waitForEvent('download')
  await button(page, 'Скачать копию JSON').click()
  const { data } = JSON.parse(await readFile(await (await download).path(), 'utf8'))
  expect(data.entries[0].activity.subject).toBe('Практика')
  expect(data.timer.activity.subject).toBe('Чтение')
  const task = data.tasks.find((t: { title: string }) => t.title === 'Урок')
  expect(task.activity).toBe('')
  expect(task.activityId).toBeUndefined()
})

test('уже запущенная задача недоступна как родитель даже на паузе и при сохранении старой формы', async ({
  page,
  context,
}) => {
  await openDay(page)
  await createTimerTask(page, 'Проработка')
  await page.getByText('+ Задача').click()
  await page.getByLabel('Название задачи').fill('Пункт')
  await page.getByLabel('Основная задача').selectOption({ label: 'Проработка' })
  const other = await context.newPage()
  await other.goto('./#/tasks')
  await other.getByLabel('Начать Проработка').click()
  const parent = page.locator('select[name=parent] option').filter({ hasText: 'Проработка' })
  await expect(parent).toBeDisabled()
  await expect(parent).toContainText('уже запущена')
  await button(other, 'Пауза').click()
  await expect(button(other, 'Продолжить')).toBeVisible()
  await expect(parent).toBeDisabled()
  await button(page, 'Сохранить').click()
  await expect(page.getByRole('alert')).toContainText('уже запущена')
  await button(other, 'Остановить').click()
  await expect(parent).toBeEnabled()
  await button(page, 'Сохранить').click()
  await expect(page.getByLabel('Начать Пункт')).toBeEnabled()
  await expect(page.getByLabel('Начать Проработка')).toHaveCount(0)
})

test('таймер старого занятия можно только сохранить, продолжить его нельзя', async ({ page }) => {
  await openDay(page)
  await page.goto('./#/settings')
  page.on('dialog', (dialog) => dialog.accept())
  const end = Date.now()
  const activity = { title: 'Архив', subject: '', group: '', minutes: null, icon: 'Sun' }
  const data = {
    entries: [],
    days: [{ date: '2026-04-04', woke: '2026-04-04T08:00', zone: 'UTC', bed: '', asleep: '', end: '' }],
    catalog: [activity],
    timer: { activity, intervals: [[end - 120000, end]], notified: false },
  }
  await page.getByLabel('Восстановить из копии').setInputFiles({
    name: 'old.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify({ version: 2, data })),
  })
  await expect(page.getByText(/Импорт завершён/)).toBeVisible()
  await page.goto('./')
  await expect(page.getByText(/Запуск недоступен/)).toBeVisible()
  await expect(page.getByLabel('Продолжить Архив')).toHaveCount(0)
  await page.reload()
  await button(page, 'Завершить Архив').click()
  await expect(page.locator('button.entry')).toContainText('2 мин')
  await expect(page.getByLabel('Завершить Архив')).toHaveCount(0)
})
