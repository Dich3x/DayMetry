import { test, expect, type Page, type Locator } from '@playwright/test'

async function openNotes(page: Page) {
  await page.goto('./#/projects')
  await page.getByRole('button', { name: 'Проект', exact: true }).click()
  await page.getByLabel('Название проекта').fill('Отпуск')
  await page.getByText('Сохранить проект').click()
  await page.getByText('Новая страница').click()
  await page.getByLabel('Название страницы').fill('Маршрут')
  await page.getByText('Создать страницу').click()
  await page.getByPlaceholder('Текст', { exact: true }).fill('Собрать чемодан')
  await page.getByRole('button', { name: 'Заголовок', exact: true }).click()
  await page.getByPlaceholder('Заголовок').fill('Подготовка')
  await page.getByRole('button', { name: 'Чекбокс', exact: true }).click()
  await page.getByPlaceholder('Чекбокс').fill('Билеты')
  await page.getByLabel('Выполнено', { exact: true }).click()
  await expect(page.getByLabel('Выполнено', { exact: true })).toBeChecked()
  await page.locator('.page-blocks').evaluate((element) => element.scrollIntoView({ block: 'center' }))
}
async function point(handle: Locator, end: 'top' | 'bottom' | 'center' = 'center') {
  const box = await handle.boundingBox()
  if (!box) throw Error('Блок не виден')
  return {
    x: Math.round(box.x + box.width / 2),
    y: Math.round(box.y + (end === 'top' ? 3 : end === 'bottom' ? box.height - 3 : box.height / 2)),
  }
}
async function order(page: Page, kinds: string[]) {
  await expect
    .poll(() =>
      page
        .locator('.page-block')
        .evaluateAll((rows) => rows.map((row) => row.getAttribute('data-kind'))),
    )
    .toEqual(kinds)
}
test('мышь, отмена, клавиатура и сохранение порядка блоков после перезагрузки', async ({ page }) => {
  await openNotes(page)
  const handles = page.getByRole('button', { name: /Перетащить блок/ })
  const start = await point(handles.first())
  const end = await point(handles.last(), 'bottom')
  await page.mouse.move(start.x, start.y)
  await page.mouse.down()
  await page.mouse.move(end.x, end.y, { steps: 10 })
  await expect(page.locator('[data-drop=after]')).toHaveCount(1)
  await page.keyboard.press('Escape')
  await page.mouse.up()
  await order(page, ['paragraph', 'heading', 'todo'])
  await page.mouse.move(start.x, start.y)
  await page.mouse.down()
  await page.mouse.move(end.x, end.y, { steps: 8 })
  await page.mouse.up()
  await order(page, ['heading', 'todo', 'paragraph'])
  await expect(page.locator('.block-settings')).toHaveCount(0)
  await page.reload()
  await order(page, ['heading', 'todo', 'paragraph'])
  await expect(page.getByPlaceholder('Текст', { exact: true })).toHaveValue('Собрать чемодан')
  await expect(page.getByLabel('Выполнено', { exact: true })).toBeChecked()
  await handles.last().press('ArrowUp')
  await order(page, ['heading', 'paragraph', 'todo'])
})
test.describe('на телефоне', () => {
  test.use({ hasTouch: true, viewport: { width: 390, height: 844 }, isMobile: true })
  test('перенос пальцем за ручку и обычная прокрутка вне ручки', async ({ page }) => {
    await openNotes(page)
    const cdp = await page.context().newCDPSession(page)
    const swipe = async (from: { x: number; y: number }, to: { x: number; y: number }) => {
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [from] })
      for (let i = 1; i <= 8; i++) {
        await cdp.send('Input.dispatchTouchEvent', {
          type: 'touchMove',
          touchPoints: [
            { x: from.x + ((to.x - from.x) * i) / 8, y: from.y + ((to.y - from.y) * i) / 8 },
          ],
        })
      }
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
    }
    const handles = page.getByRole('button', { name: /Перетащить блок/ })
    await swipe(await point(handles.last()), await point(handles.first(), 'top'))
    await order(page, ['todo', 'paragraph', 'heading'])
    await expect(page.getByLabel('Выполнено', { exact: true })).toBeChecked()
    await expect(page.locator('.block-settings')).toHaveCount(0)
    await page.screenshot({ path: 'test-results/drag390.png' })
    const before = await page.evaluate(() => window.scrollY)
    const field = await point(page.getByPlaceholder('Текст', { exact: true }))
    await swipe(field, { x: field.x, y: field.y - 125 })
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(before)
    await page.reload()
    await order(page, ['todo', 'paragraph', 'heading'])
  })
})
test('длинная страница прокручивается при переносе вложенной страницы к нижнему краю', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1150, height: 620 })
  await openNotes(page)
  const text = page.getByPlaceholder('Текст', { exact: true })
  await text.fill('/page')
  await text.press('Enter')
  await page.getByLabel('Название страницы').fill('Отели')
  await page.getByText('Создать страницу').click()
  const up = page.getByLabel('Путь к странице').getByText('Маршрут')
  await expect(up).toBeVisible()
  const childUrl = page.url()
  await up.click()
  const quote = page.getByRole('button', { name: 'Цитата', exact: true })
  await quote.click()
  await page.getByPlaceholder('Цитата').fill('Длинный список\n'.repeat(28))
  const link = page.getByLabel('Открыть страницу Отели')
  await link.evaluate((e) => e.scrollIntoView({ block: 'center' }))
  const first = await point(page.locator('.drag-handle').first())
  const start = await page.evaluate(() => window.scrollY)
  await page.mouse.move(first.x, first.y)
  await page.mouse.down()
  await page.mouse.move(first.x, 605, { steps: 10 })
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(start + 130)
  await expect(page.locator('[data-drop=after]')).toHaveCount(1)
  await page.mouse.up()
  await order(page, ['heading', 'todo', 'quote', 'page'])
  await link.click()
  await expect(page).toHaveURL(childUrl)
})
