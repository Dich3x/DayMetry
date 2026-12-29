import { expect, onboardTest as test, openDay, type Page } from './day-setup'
import { createActivity, createMetricSet } from './sessions'

const widths = [320, 360, 390, 1280]
const routes = [
  ['', 'Сегодня'], ['tasks', 'Задачи'], ['projects', 'Проекты'],
  ['calendar', 'Календарь'], ['activities', 'Занятия'], ['metrics', 'Метрики'],
  ['templates', 'Шаблоны'], ['analytics', 'Аналитика'], ['settings', 'Настройки'],
  ['settings/history', 'История изменений'], ['settings/hidden', 'Скрытые данные'],
]
const longTask = 'ПодготовитьТестовыеДанныеДляСравненияМоделейИПредставитьКоманде'
const longProject = 'ИсследованиеАлгоритмовИРазработкаСобственныхМоделей'

async function assertWidth(page: Page, width: number) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width)
}
async function capture(page: Page, state: string, route: string, width: number, theme: string) {
  if (!process.env.DAYMETRY_SCREENSHOTS) return
  await page.screenshot({
    path: process.env.DAYMETRY_SCREENSHOTS + '/' + [state, route.replaceAll('/', '-') || 'today', width, theme].join('-') + '.png',
    fullPage: true,
  })
}

test('адаптивные пустые разделы и заполненная задача во всех контрольных размерах и темах', async ({ page }) => {
  test.setTimeout(180_000)
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  await page.goto('./#/settings')
  await expect(page.getByRole('heading', { name: 'Настройки', exact: true })).toBeVisible()

  for (const state of ['empty', 'filled']) {
    if (state === 'filled') {
      await page.setViewportSize({ width: 1280, height: 844 })
      await openDay(page)
      await createMetricSet(page)
      await createActivity(page, 'Синтетическое занятие', 'Самооценка')
      await page.goto('./#/projects')
      await page.getByRole('button', { name: 'Проект', exact: true }).click()
      await page.getByLabel('Название проекта').fill(longProject)
      await page.getByText('Сохранить проект').click()
      await page.getByText('+ Задача').click()
      await page.getByLabel('Название задачи').fill(longTask)
      await page.locator('select[name=activity]').selectOption({ label: 'Синтетическое занятие' })
      await page.getByRole('button', { name: 'Сохранить', exact: true }).click()
      await expect(page.locator('.task-row')).toContainText(longTask)
    }
    for (const theme of ['light', 'dark'] as const) {
      await page.emulateMedia({ colorScheme: theme })
      for (const width of widths) {
        await page.setViewportSize({ width, height: 844 })
        for (const [route, heading] of routes) {
          await page.goto('./#/' + route)
          if (state === 'empty') {
            const start = page.getByRole('dialog', { name: 'Начать день?', exact: true })
            if (await start.count()) await start.getByRole('button', { name: 'Пропустить' }).click()
          }
          await expect(page.locator('header h1')).toHaveText(heading)
          await assertWidth(page, width)
          if (width <= 390 && state === 'filled' && route === 'tasks') {
            const row = page.locator('.task-row').filter({ hasText: longTask })
            await expect(row).toBeVisible()
            expect((await row.locator('.task-row-icon svg').boundingBox())?.width).toBeGreaterThanOrEqual(19)
            await expect(page.locator('.progress-count').first()).toHaveCSS('font-size', '13px')
          }
          if (width <= 390 && route === 'settings') {
            for (const control of await page.locator('.themes button').all()) {
              expect((await control.boundingBox())?.height).toBeGreaterThanOrEqual(44)
            }
          }
          await capture(page, state, route, width, theme)
        }
      }
    }
  }
  expect(errors).toEqual([])
})

test('на узком экране форма, меню и модальное окно сохраняют доступ к управлению', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 720 })
  await openDay(page)
  await page.goto('./#/tasks')
  await page.getByText('+ Задача').click()
  const form = page.locator('[data-editor]')
  await form.getByLabel('Название задачи').fill(longTask)
  await assertWidth(page, 320)
  const save = form.getByRole('button', { name: 'Сохранить', exact: true })
  await save.scrollIntoViewIfNeeded()
  const footer = await page.locator('.mobile').boundingBox()
  const saveBox = await save.boundingBox()
  expect(saveBox!.y + saveBox!.height).toBeLessThanOrEqual(footer!.y)
  await save.click()
  await page.getByRole('button', { name: 'Ещё' }).click()
  const modal = page.getByRole('dialog', { name: 'Ещё' })
  const close = modal.getByRole('button', { name: 'Закрыть' })
  expect((await close.boundingBox())?.width).toBeGreaterThanOrEqual(44)
  expect((await close.boundingBox())?.height).toBeGreaterThanOrEqual(44)
  await modal.getByRole('link', { name: 'Настройки' }).click()
  await expect(page.getByRole('heading', { name: 'Настройки', exact: true })).toBeVisible()
  await assertWidth(page, 320)
})
