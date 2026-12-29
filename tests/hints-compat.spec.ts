import { expect, test } from '@playwright/test'

test('старый дневник IndexedDB без темы получает подробные подсказки, без приветствия', async ({
  page,
}) => {
  await page.route('**/before-update.html', (route) =>
    route.fulfill({
      contentType: 'text/html',
      body: '<html lang="ru"></html>',
    }),
  )
  await page.goto('./before-update.html')
  await page.evaluate(async () => {
    await new Promise<void>((resolve, reject) => {
      const req = indexedDB.open('daymetry-journal', 20)
      req.onupgradeneeded = () => {
        const db = req.result
        db.createObjectStore('sync', { keyPath: 'id' })
        const store = db.createObjectStore('journal', { keyPath: 'id' })
        store.add({ id: 'current', data: { entries: [] } })
      }
      req.onerror = () => reject(req.error)
      req.onsuccess = () => {
        req.result.close()
        resolve()
      }
    })
  })
  expect(await page.evaluate(() => localStorage.getItem('theme'))).toBeNull()
  await page.goto('./#/settings')
  const welcome = page.getByRole('dialog', {
    name: 'Добро пожаловать в DayMetry',
  })
  const day = page.getByRole('dialog', { name: 'Начать день?', exact: true })
  await expect(
    page.getByRole('heading', { name: 'Настройки', exact: true }),
  ).toBeVisible()
  await expect(welcome).toHaveCount(0)
  if (await day.isVisible())
    await day.getByRole('button', { name: 'Пропустить' }).click()
  await expect(
    page.getByRole('radio', { name: /С подробными подсказками/ }),
  ).toBeChecked()
  await expect
    .poll(() =>
      page.evaluate(() => localStorage.getItem('daymetry-hint-level')),
    )
    .toBe('detailed')
})

test('без подсказок остаются ошибки, причины блокировки, приватность и подтверждение удаления', async ({
  page,
}) => {
  await page.goto('./#/tasks')
  const welcome = page.getByRole('dialog', {
    name: 'Добро пожаловать в DayMetry',
  })
  await welcome.getByRole('radio', { name: /Без подсказок/ }).check()
  await welcome.getByRole('button', { name: 'Продолжить', exact: true }).click()
  await page
    .getByRole('dialog', { name: 'Начать день?', exact: true })
    .getByRole('button', { name: 'Пропустить' })
    .click()
  await expect(
    page.getByText('Таймер заблокирован до начала дня'),
  ).toBeVisible()
  await page.getByText('+ Задача').click()
  const editor = page.locator('form[data-editor]')
  await expect(editor.locator('.interface-hint')).toHaveCount(0)
  await expect(
    editor.getByText(
      'Приватность проекта или основной задачи действует на все подзадачи.',
    ),
  ).toBeVisible()
  await expect(
    editor.getByText(
      'Чтобы завершить основную задачу или проект, выполните все обязательные задачи внутри них.',
    ),
  ).toBeVisible()
  await editor.getByLabel('Название задачи').fill('Новая задача для проверки')
  await editor.getByLabel('Ограничение времени').selectOption('range')
  await editor.getByLabel('Минимум, мин').fill('30')
  await editor.getByLabel('Максимум, мин').fill('15')
  await expect(editor.getByRole('alert')).toHaveText(
    'Максимум не может быть меньше минимума.',
  )
  await editor.getByLabel('Максимум, мин').fill('45')
  await editor.getByRole('button', { name: 'Сохранить', exact: true }).click()
  await expect(
    page.getByLabel('Начать Новая задача для проверки'),
  ).toBeDisabled()
  await page.goto('./#/settings')
  await expect(page.getByText(/Автоматической публикации нет/)).toBeVisible()
  await page
    .getByRole('button', { name: 'Очистить журнал', exact: true })
    .click()
  const erase = page.getByRole('dialog', { name: 'Очистить журнал?' })
  await expect(
    erase.getByText(/Отменить удаление через журнал нельзя/),
  ).toBeVisible()
  await expect(
    erase.getByRole('button', { name: 'Удалить', exact: true }),
  ).toBeDisabled()
  await erase.getByRole('button', { name: 'Отмена' }).click()
  await expect(erase).toHaveCount(0)
})
