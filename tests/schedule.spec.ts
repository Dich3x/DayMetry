import { expect, test, type Page } from '@playwright/test'
import { readFile } from 'node:fs/promises'
import { createActivity } from './sessions'

async function saveSchedule(page: Page) {
  await page.getByRole('button', { name: 'Сохранить расписание' }).click()
  await expect(page.getByText('Расписание сохранено')).toBeVisible()
}

async function startDay(page: Page) {
  await page.getByRole('button', { name: 'Начать день' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Сохранить' }).click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
}

test('расписание напоминает в любой вкладке и завершает день в режиме чтения', async ({
  page,
  context,
}) => {
  await context.grantPermissions(['notifications'])
  await page.addInitScript(() => {
    ServiceWorkerRegistration.prototype.showNotification = async (title) => {
      localStorage.setItem('test-notices', (localStorage.getItem('test-notices') || '') + title + '|')
    }
  })
  await page.clock.install({ time: new Date(2026, 4, 8, 7, 59, 30) })
  await page.goto('./#/settings')
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready
  })
  await page.getByLabel('Напомнить о начале дня', { exact: true }).fill('08:00')
  await page.getByLabel('Напомнить о конце дня', { exact: true }).fill('08:01')
  await page.getByLabel('Автоматическое завершение дня', { exact: true }).fill('08:02')
  await saveSchedule(page)
  await page.goto('./#/tasks')
  await page.getByRole('button', { name: 'Чтение', exact: true }).click()
  await expect(page.getByText(/Пора начать день/)).toHaveCount(0)
  await page.clock.fastForward(60000)
  await expect(page.getByText('Пора начать день · 08:00')).toBeVisible()
  const notices = () => page.evaluate(() => localStorage.getItem('test-notices'))
  await expect.poll(notices).toBe('Пора начать день|')
  await page.reload()
  await startDay(page)
  await expect(page.getByText(/Пора начать день/)).toHaveCount(0)
  await page.clock.fastForward(60000)
  await expect(page.getByText('Пора завершить день · 08:01')).toBeVisible()
  await expect.poll(notices).toBe('Пора начать день|Пора завершить день|')
  await page.getByLabel('Скрыть напоминание').click()
  await page.goto('./')
  await expect(page.getByText(/Пора завершить день/)).toHaveCount(0)
  await page.clock.fastForward(60000)
  await expect(page.getByText('День завершён автоматически · Отбой в 08:02')).toBeVisible()
  await page.reload()
  await expect(page.getByText('День завершён автоматически · Отбой в 08:02')).toBeVisible()
  expect(await notices()).toBe('Пора начать день|Пора завершить день|')
})

test('при открытии после отбоя таймер сохраняет только время до расписания', async ({ page }) => {
  await page.clock.setFixedTime(new Date(2026, 4, 8, 23, 55))
  await createActivity(page, 'Книга')
  await page.goto('./#/settings')
  await page.getByLabel('Автоматическое завершение дня', { exact: true }).fill('00:05')
  await saveSchedule(page)
  await page.goto('./')
  await startDay(page)
  await expect(page.getByRole('button', { name: 'Завершить день' })).toBeVisible()
  await page.getByRole('button', { name: 'Начать', exact: true }).click()
  await expect(page.getByLabel('Пауза')).toBeVisible()
  await page.goto('about:blank')
  await page.clock.setFixedTime(new Date(2026, 4, 9, 8, 0))
  await page.goto('./')
  await expect(page.getByRole('button', { name: 'Начать день' })).toBeVisible()
  await expect(page.getByLabel('Пауза')).toHaveCount(0)
  await page.goto('./#/settings')
  await page.reload()
  const download = page.waitForEvent('download')
  await page.getByText('Скачать копию JSON').click()
  const { data } = JSON.parse(await readFile(await (await download).path(), 'utf8'))
  expect(data.autoEnd).toBe('00:05')
  expect(data.days[0].end).toBe('2026-05-09T00:05')
  expect(data.entries).toHaveLength(1)
  expect(data.entries[0].duration).toBe(10)
  expect(data.timer).toBeUndefined()
})

test('действия на телефоне отключаются независимо без доступа к уведомлениям', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 })
  await page.addInitScript(() => {
    Object.defineProperty(Notification, 'permission', { value: 'denied' })
  })
  await page.clock.setFixedTime(new Date(2026, 4, 8, 8, 30))
  await page.goto('./#/settings')
  await expect(page.getByText(/Заблокированы в настройках браузера/)).toBeVisible()
  await page.getByLabel('Напомнить о начале дня', { exact: true }).fill('08:00')
  await page.getByLabel('Напомнить о конце дня', { exact: true }).fill('22:30')
  await page.getByLabel('Автоматическое завершение дня', { exact: true }).fill('23:00')
  await saveSchedule(page)
  await page.reload()
  await expect(page.getByText('Пора начать день · 08:00')).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375)
  await page
    .locator('form')
    .filter({ hasText: 'Расписание дня' })
    .screenshot({ path: 'test-results/day-schedule.png' })
  await page.getByRole('button', { name: 'Очистить поле «Напомнить о начале дня»' }).click()
  await page.getByRole('button', { name: 'Очистить поле «Автоматическое завершение дня»' }).click()
  await saveSchedule(page)
  await page.reload()
  await expect(page.getByLabel('Напомнить о начале дня', { exact: true })).toHaveValue('')
  await expect(page.getByLabel('Напомнить о конце дня', { exact: true })).toHaveValue('22:30')
  await expect(page.getByLabel('Автоматическое завершение дня', { exact: true })).toHaveValue('')
  await expect(page.getByText(/Пора начать день/)).toHaveCount(0)
})

test('если время прошло, включение автозавершения требует явного сохранения', async ({ page }) => {
  await page.clock.setFixedTime(new Date(2026, 4, 8, 8, 0))
  await page.goto('./')
  await startDay(page)
  await page.clock.setFixedTime(new Date(2026, 4, 8, 23, 45))
  await page.goto('./#/settings')
  await page.getByLabel('Автоматическое завершение дня', { exact: true }).fill('23:30')
  await expect(page.getByRole('alert')).toContainText('день завершится сейчас')
  await page.reload()
  await expect(page.getByLabel('Автоматическое завершение дня', { exact: true })).toHaveValue('')
  await page.getByLabel('Автоматическое завершение дня', { exact: true }).fill('23:30')
  await page.getByRole('button', { name: 'Сохранить и завершить день' }).click()
  await expect(page.getByText('Расписание сохранено')).toBeVisible()
  await page.goto('./')
  await expect(page.getByText('День завершён автоматически · Отбой в 23:45')).toBeVisible()
})

test('автоматический отбой не превращает открытое завершение в форму нового дня', async ({ page }) => {
  await page.clock.install({ time: new Date(2026, 4, 8, 22, 59, 30) })
  await page.goto('./#/settings')
  await page.getByLabel('Автоматическое завершение дня', { exact: true }).fill('23:00')
  await saveSchedule(page)
  await page.goto('./')
  await startDay(page)
  await page.getByRole('button', { name: 'Завершить день' }).click()
  await expect(page.getByLabel('Время отбоя')).toBeVisible()
  await page.clock.fastForward(60000)
  await expect(page.getByRole('dialog')).toContainText('День уже завершён · Отбой в 23:00')
  await expect(page.getByLabel('Подъём')).toHaveCount(0)
  await page.getByLabel('Закрыть').click()
  await expect(page.getByText('День завершён автоматически · Отбой в 23:00')).toBeVisible()
})
