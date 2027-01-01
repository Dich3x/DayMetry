import { expect, test, openDay, type Page } from './day-setup'
import { createActivity, createTimerTask } from './sessions'

test.use({ timezoneId: 'UTC', viewport: { width: 375, height: 812 } })
const button = (p: Page, name: string) => p.getByRole('button', { name, exact: true })
const list = (p: Page, name: string) => p.getByRole('region', { name, exact: true })
const time = (p: Page, t: string) => p.clock.setFixedTime(new Date('2026-06-02T' + t + ':00Z'))

async function newTask(page: Page, name: string) {
  await page.goto('./#/tasks')
  await button(page, '+ Задача').click()
  await page.getByLabel('Название задачи').fill(name)
}

async function done(page: Page, name: string) {
  await button(page, 'Выполнить ' + name).click()
  await button(page, 'Завершить').click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
}

test('привычка с двумя стартами и лимитом, без дублей после перезапуска', async ({ page }) => {
  await time(page, '08:59')
  await openDay(page)
  await newTask(page, 'Разминка')
  await page.getByLabel('Привычка', { exact: true }).check()
  await expect(page.getByLabel('Без ограничений', { exact: true })).toBeChecked()
  await page.getByLabel('Частота создания').selectOption({ label: 'Несколько раз в день' })
  await page.getByLabel('Время старта 1').fill('09:00')
  await page.getByLabel('Время старта 2').fill('09:00')
  await button(page, 'Сохранить').click()
  await expect(page.getByRole('alert')).toContainText('по возрастанию')
  await page.getByLabel('Время старта 2').fill('18:00')
  await page.getByLabel('Без ограничений', { exact: true }).uncheck()
  await page.getByLabel('Количество повторов', { exact: true }).fill('1')
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375)
  await page
    .getByRole('group', { name: 'Повторение', exact: true })
    .screenshot({ path: 'test-results/habit-editor.png' })
  await button(page, 'Сохранить').click()
  const planned = list(page, 'Не начаты')
  await expect(planned).toContainText('Привычка · 02.06.2026 · 09:00')
  await expect(button(page, 'Выполнить Разминка')).toBeDisabled()
  await expect(button(page, 'Начать Разминка')).toHaveCount(0)
  await time(page, '09:00')
  await page.reload()
  await expect(button(page, 'Начать Разминка')).toBeEnabled()
  await done(page, 'Разминка')
  await expect(list(page, 'Завершены')).toContainText('Повторы 1 из 1')
  await expect(planned.locator('.entry')).toHaveCount(1)
  await expect(planned).toContainText('18:00')
  await page.reload()
  const title = 'Разминка · 02.06.2026 в 18:00'
  await expect(button(page, 'Выполнить ' + title)).toBeDisabled()
  await time(page, '18:00')
  await page.reload()
  await done(page, title)
  await expect(planned.locator('.entry')).toHaveCount(0)
  await expect(list(page, 'Завершены').locator('.entry')).toHaveCount(2)
  await page.goto('./#/calendar')
  await button(page, 'Добавить в план').click()
  await expect(page.getByLabel('Привычка', { exact: true })).toHaveCount(0)
})

test('окно старта меняется без перезагрузки, сортирует задачи и ограничивает календарь', async ({
  page,
}) => {
  await page.clock.install({ time: new Date('2026-06-02T15:59:00Z') })
  await openDay(page)
  await createTimerTask(page, 'Свободно')
  for (const [title, start] of [
    ['Вечер', '17:00'],
    ['Бег', '16:00'],
  ]) {
    await newTask(page, title)
    await page.getByLabel('Начать не раньше').fill(start)
    await page.getByLabel('Начать не позже').fill('18:00')
    await button(page, 'Сохранить').click()
    await expect(button(page, '+ Задача')).toBeVisible()
  }
  await expect(list(page, 'Не начаты').locator('.entry b')).toHaveText(['Бег', 'Вечер', 'Свободно'])
  await expect(button(page, 'Начать Бег')).toHaveCount(0)
  await page.goto('./#/calendar')
  await button(page, 'Добавить в план').click()
  await page.getByLabel('Занятие или задача').selectOption({ label: 'Бег' })
  await button(page, 'Сохранить').click()
  await expect(page.getByText('План · 30 мин')).toBeVisible()
  await expect(button(page, 'Начать')).toHaveCount(0)
  await page.clock.fastForward(61000)
  await expect(button(page, 'Начать')).toBeEnabled()
  await page.goto('./')
  await expect(list(page, 'Выбор задачи')).toContainText('1 из 2')
  await page.clock.fastForward(121 * 60000)
  await expect(list(page, 'Выбор задачи').locator('h2')).toHaveText('Свободно')
  await expect(button(page, 'Следующий вариант')).toHaveCount(0)
})

test('параллельные таймеры с паузой в каждом, календарь и аналитика считают объединение', async ({
  page,
}) => {
  await time(page, '10:00')
  await openDay(page)
  await createActivity(page, 'Программирование')
  await createTimerTask(page, 'Парсер', 'Программирование')
  await page.goto('./')
  await button(page, 'Начать занятие').click()
  await expect(list(page, 'Выбор занятия')).toContainText('Программирование')
  await button(page, 'Начать').click()
  await expect(button(page, 'Приостановить Программирование')).toBeVisible()
  await time(page, '10:10')
  await button(page, 'Начать задачу').click()
  await button(page, 'Выбрать').click()
  await button(page, 'Начать').click()
  const sessions = list(page, 'Начатые сегодня')
  await expect(sessions.getByText('Идёт', { exact: true })).toHaveCount(2)
  await time(page, '10:20')
  await button(page, 'Приостановить Программирование').click()
  await expect(button(page, 'Продолжить Программирование')).toBeVisible()
  await expect(button(page, 'Приостановить Парсер')).toBeVisible()
  await time(page, '10:30')
  await button(page, 'Пауза').click()
  await expect(page.locator('button.entry')).toHaveCount(2)
  await page.reload()
  await expect(page.locator('.donut b')).toHaveText('30 мин')
  await page.goto('./#/calendar')
  await expect(page.locator('.calendar-fact-total')).toContainText('30 мин')
  await page.locator('button.entry').filter({ hasText: 'Парсер' }).click()
  await expect(page.getByRole('dialog')).toContainText('Сессия ещё открыта')
  await button(page, 'Закрыть').click()
  await expect(page.locator('button.entry').filter({ hasText: 'Парсер' })).toContainText('20 мин')
  await page.goto('./')
  await time(page, '10:40')
  await button(page, 'Продолжить Программирование').click()
  await expect(button(page, 'Приостановить Программирование')).toBeVisible()
  await time(page, '10:50')
  await button(page, 'Продолжить Парсер').click()
  await expect(sessions.getByText('Идёт', { exact: true })).toHaveCount(2)
  await page.screenshot({ path: 'test-results/parallel-mobile.png', fullPage: true })
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375)
  await time(page, '11:00')
  await button(page, 'Завершить Программирование').click()
  await expect(button(page, 'Завершить Программирование')).toHaveCount(0)
  await time(page, '11:15')
  await button(page, 'Остановить').click()
  await expect(sessions).toHaveCount(0)
  await expect(page.locator('button.entry')).toHaveCount(2)
  await expect(page.locator('.donut b')).toHaveText('1 ч 5 мин')
  await page.goto('./#/tasks')
  await expect(list(page, 'В работе')).toContainText('Всего 00:45:00')
  await page.goto('./#/calendar')
  await expect(page.locator('.calendar-fact-total')).toContainText('1 ч 5 мин')
  await page.goto('./#/analytics')
  await expect(page.locator('.analytics-summary h2').first()).toHaveText('1 ч 5 мин')
  await page.getByText('Фильтры и сравнение').click()
  await page.locator('main').getByText('Занятия · Все', { exact: true }).click()
  await page.locator('main').getByText('Программирование', { exact: true }).first().click()
  await expect(page.locator('.analytics-summary h2').first()).toHaveText('1 ч 5 мин')
})

test('из старого дневника сохраняются все повторы и прежняя привычка в плане', async ({ page }) => {
  await time(page, '10:00')
  await page.goto('./#/settings')
  page.on('dialog', (dialog) => dialog.accept())
  const common = {
    title: 'Отчёт',
    project: '',
    parent: '',
    activity: '',
    status: 'В планах',
    minutes: 15,
    code: '',
    importance: 'P1',
    rank: 1,
    due: '',
    horizon: '',
    mode: 'S',
    area: '',
    kind: '',
    assignee: '',
    energy: 5,
    focus: 5,
    dependencies: [],
  }
  const data = {
    entries: [],
    tasks: [
      {
        ...common,
        id: 'original',
        repeat: {
          mode: 'auto',
          frequency: { kind: 'daily' },
          start: '2026-05-01',
          from: '2026-05-03',
          created: 2,
          limit: 10,
        },
      },
      { ...common, id: 'one', title: 'Отчёт · 01.05.2026' },
      { ...common, id: 'two', title: 'Отчёт · 02.05.2026' },
    ],
    plans: [
      {
        id: 'legacy',
        date: '2026-05-01',
        start: 600,
        minutes: 20,
        task: '',
        name: 'Проверить почту',
        habit: true,
        repeat: 'Ежедневно',
        done: [],
        skip: [],
      },
    ],
  }
  await page.getByLabel('Восстановить из копии').setInputFiles({
    name: 'old.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify({ version: 2, data })),
  })
  await expect(page.getByText(/Импорт завершён/)).toBeVisible()
  await page.goto('./#/tasks')
  const planned = list(page, 'Не начаты')
  await expect(planned.locator('.entry:visible')).toHaveCount(1)
  await planned.getByText('Другие открытые повторы · 2').click()
  await expect(planned.locator('.entry:visible')).toHaveCount(3)
  await expect(planned).toContainText('Повторы 2 из 10')
  await page.goto('./#/calendar')
  const habit = page.getByRole('checkbox', { name: 'Проверить почту' })
  await expect(habit).not.toBeChecked()
  await habit.click()
  await expect(habit).toBeChecked()
  await page.reload()
  await expect(habit).toBeChecked()
})

test('ежедневная привычка без лимита ждёт выполнения, даже если прошло несколько дней', async ({
  page,
}) => {
  await time(page, '11:00')
  await newTask(page, 'Вода')
  await page.getByLabel('Привычка', { exact: true }).check()
  await page.getByLabel('Начало привычки').fill('2026-06-03')
  await page.getByLabel('Начать не раньше').fill('08:00')
  await button(page, 'Сохранить').click()
  await expect(button(page, 'Выполнить Вода')).toBeDisabled()
  await page.clock.setFixedTime(new Date('2026-06-04T10:00Z'))
  await page.reload()
  const planned = list(page, 'Не начаты')
  await expect(planned.locator('.entry')).toHaveCount(1)
  await done(page, 'Вода')
  await expect(planned).toContainText('05.06.2026')
  await expect(planned).toContainText('с 08:00')
  await expect(button(page, 'Выполнить Вода · 05.06.2026')).toBeDisabled()
  await page.clock.setFixedTime(new Date('2026-06-09T10:00Z'))
  await page.reload()
  await expect(planned.locator('.entry')).toHaveCount(1)
  await done(page, 'Вода · 05.06.2026')
  await expect(planned).toContainText('10.06.2026')
  await expect(list(page, 'Завершены')).toContainText('Повторы 2 · без ограничений')
})
