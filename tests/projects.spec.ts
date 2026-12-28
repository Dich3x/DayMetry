import { test, expect, type Page } from './day-setup'
import { readFile } from 'node:fs/promises'

const content = Buffer.from('Пример файла\n\x00')
async function newProject(page: Page) {
  await page.goto('./#/projects')
  await page.getByRole('button', { name: 'Проект', exact: true }).click()
  await page.getByLabel('Название проекта').fill('Личный сайт')
  await page.getByText('Сохранить проект').click()
}
async function addPage(page: Page, title: string) {
  await page.getByText('Новая страница').click()
  await page.getByLabel('Название страницы').fill(title)
  await page.getByText('Значок и цвет', { exact: true }).click()
  await page.getByTitle('Ракета', { exact: true }).click()
  await page.getByLabel('Свой цвет', { exact: true }).fill('#139b90')
  await page.getByText('Создать страницу').click()
  await expect(page.getByRole('heading', { name: title })).toBeVisible()
}
async function addFile(page: Page) {
  await page
    .getByLabel('Прикрепить файлы')
    .setInputFiles({ name: 'пример.txt', mimeType: 'text/plain', buffer: content })
  await expect(page.getByText('пример.txt')).toBeVisible()
}
async function checkFile(page: Page) {
  const result = page.waitForEvent('download')
  await page.getByText('пример.txt').click()
  const file = await result
  expect(file.suggestedFilename()).toBe('пример.txt')
  expect(await readFile(await file.path())).toEqual(content)
}

test('блоки, вложение и перенос страниц через резервную копию на телефоне', async ({ page }) => {
  page.on('dialog', (d) => d.accept())
  await page.setViewportSize({ width: 390, height: 900 })
  await newProject(page)
  await addPage(page, 'Дизайн')
  const url = page.url()
  await page.getByPlaceholder('Текст', { exact: true }).fill('Собрать материалы для главной страницы')
  await page.getByRole('button', { name: 'Заголовок', exact: true }).click()
  await page.getByPlaceholder('Заголовок').fill('Подготовка')
  await page.getByLabel('Действия блока 2').click()
  await page.getByLabel('Переместить вверх').click()
  await page.getByLabel('Действия блока 1').click()
  await page.getByRole('button', { name: 'Чекбокс' }).click()
  await page.getByPlaceholder('Чекбокс').fill('Выбрать шрифт')
  await page.getByLabel('Выполнено', { exact: true }).check()
  await addFile(page)
  await addPage(page, 'Встречи')
  await expect(page.getByText('пример.txt')).toHaveCount(0)
  await page.getByRole('button', { name: 'Дизайн' }).click()
  await page.reload()
  await expect(page.locator('.page-blocks textarea').first()).toHaveValue('Подготовка')
  await expect(page.getByLabel('Выполнено', { exact: true })).toBeChecked()
  await checkFile(page)
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390)
  await page.locator('.project-pages').screenshot({ path: 'test-results/project390.png' })
  await page.goto('./#/settings')
  const backup = page.waitForEvent('download')
  await page.getByText('Скачать копию JSON').click()
  const path = await (await backup).path()
  const copy = JSON.parse(await readFile(path, 'utf8'))
  expect(copy.files[0].content).toEqual(content.toString('base64'))
  await page.goto(url)
  await page.getByLabel('Изменить страницу').click()
  await page.getByRole('button', { name: 'Удалить страницу' }).click()
  await expect(page.getByText('Дизайн', { exact: true })).toHaveCount(0)
  await expect(page.getByRole('heading', { name: 'Встречи' })).toBeVisible()
  await page.goto('./#/settings')
  const saved = page.waitForEvent('download')
  await page.locator('input[type=file]').setInputFiles({
    name: 'copy.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(copy)),
  })
  await saved
  await page.goto(url)
  await checkFile(page)
})
test('при конфликте другая копия содержит местные файлы, API получает только описание вложения', async ({
  page,
}) => {
  page.on('dialog', (d) => d.accept())
  await page.route('https://daymetry.test/**', async (route) => {
    const { data } = route.request().postDataJSON()
    expect(data.projectPages[0].blocks[1].name).toBe('пример.txt')
    expect(route.request().postData()).not.toContain(content.toString('base64'))
    await route.fulfill({ status: 409, json: { revision: 'r1', data: { ...data, projectPages: [] } } })
  })
  await newProject(page)
  await addPage(page, 'Черновик')
  await addFile(page)
  await page.goto('./#/settings')
  await page.getByLabel('Адрес API').fill('https://daymetry.test')
  await page.getByText('Подключить сервер').click()
  const backup = page.waitForEvent('download')
  await page.getByText(/Сервер ·/).click()
  const copy = JSON.parse(await readFile(await (await backup).path(), 'utf8'))
  expect(copy.files[0].content).toBe(content.toString('base64'))
})
test('обновление личной базы с версии 2 сохраняет старую задачу и добавляет хранилище файлов', async ({
  page,
}) => {
  await page.route('**/before-update.html', (r) =>
    r.fulfill({ contentType: 'text/html', body: '<html lang="ru"></html>' }),
  )
  await page.goto('./before-update.html')
  await page.evaluate(async () => {
    // Dexie multiplies schema versions by ten for the native IndexedDB version.
    await new Promise<void>((resolve, reject) => {
      const req = indexedDB.open('daymetry-journal', 20)
      req.onupgradeneeded = () => {
        const db = req.result
        db.createObjectStore('sync', { keyPath: 'id' })
        const store = db.createObjectStore('journal', { keyPath: 'id' })
        const task = {
          id: 'old',
          title: 'Прежняя задача',
          project: '',
          parent: '',
          code: '',
          activity: '',
          status: 'В планах',
          importance: 'P1',
          rank: 1,
          due: '',
          horizon: 'День',
          mode: 'Совместно',
          area: '',
          kind: '',
          assignee: '',
          minutes: 30,
          energy: 5,
          focus: 5,
          dependencies: [],
        }
        store.add({
          id: 'current',
          data: { entries: [], values: [0, 5, null, null, null], tasks: [task] },
        })
      }
      req.onerror = () => reject(req.error)
      req.onsuccess = () => {
        req.result.close()
        resolve()
      }
    })
  })
  await page.goto('./#/tasks')
  await expect(page.getByRole('button', { name: /^Прежняя задача/ })).toContainText('Самостоятельно')
  await expect(page.getByRole('button', { name: /^Прежняя задача/ })).toContainText('P1 — Средняя')
  await expect(page.getByRole('button', { name: /^Прежняя задача/ })).toContainText('Обязательная')
  await newProject(page)
  await addPage(page, 'После обновления')
  await addFile(page)
  await page.reload()
  await checkFile(page)
  await page.goto('./#/tasks')
  await expect(page.getByText('Прежняя задача')).toBeVisible()
})
test('вложенные страницы, навигация, перенос и удаление родителя без потери вложения', async ({
  page,
}) => {
  page.on('dialog', (d) => d.accept())
  await newProject(page)
  await addPage(page, 'Главная')
  const root = page.url()
  for (const name of ['Раздел', 'Заметки']) {
    await page.getByRole('button', { name: 'Вложенная страница' }).click()
    await page.getByLabel('Название страницы').fill(name)
    await page.getByText('Создать страницу').click()
    await expect(page.getByRole('heading', { name })).toBeVisible()
  }
  await addFile(page)
  const leaf = page.url()
  await page.reload()
  await expect(page.getByLabel('Путь к странице').locator('button')).toHaveText(['Главная', 'Раздел'])
  await page.getByLabel('Путь к странице').getByText('Главная').click()
  await page.getByLabel('Изменить страницу').click()
  await expect(page.getByLabel('Родительская страница').locator('option')).toHaveCount(1)
  await page.getByText('Отмена', { exact: true }).click()
  await page.getByRole('button', { name: 'Открыть страницу Раздел' }).click()
  await page.getByLabel('Изменить страницу').click()
  await page.getByRole('button', { name: 'Удалить страницу' }).click()
  await expect(page).toHaveURL(root)
  await page.getByRole('button', { name: 'Открыть страницу Заметки' }).click()
  await expect(page).toHaveURL(leaf)
  await checkFile(page)
  await page.getByLabel('Изменить страницу').click()
  await page.getByLabel('Родительская страница').selectOption({ label: 'Верхний уровень проекта' })
  await page.getByText('Сохранить страницу').click()
  await expect(page.getByRole('heading', { name: 'Заметки' })).toBeVisible()
  await expect(page.getByLabel('Путь к странице')).toHaveCount(0)
  await page.goto(root)
  await expect(page.getByRole('button', { name: 'Открыть страницу Заметки' })).toHaveCount(0)
})
test('команды через косую черту с клавиатуры и касанием не портят текст и ссылки', async ({ page }) => {
  await newProject(page)
  await addPage(page, 'Рабочие заметки')
  const text = page.getByPlaceholder('Текст', { exact: true })
  await text.fill('https://example.com/a/b')
  await expect(page.getByRole('listbox')).toHaveCount(0)
  await text.fill('/')
  await expect(page.getByRole('option')).toHaveCount(9)
  await text.press('Escape')
  await expect(page.getByRole('listbox')).toHaveCount(0)
  await expect(text).toHaveValue('/')
  await text.fill('')
  await text.pressSequentially('/')
  await text.press('ArrowDown')
  await text.press('Enter')
  const heading = page.getByPlaceholder('Заголовок')
  await expect(heading).toBeFocused()
  await heading.fill('Купить /todo')
  await heading.press('Enter')
  const todo = page.getByPlaceholder('Чекбокс')
  await expect(todo).toBeFocused()
  await expect(heading).toHaveValue('Купить')
  await todo.fill('Хлеб')
  await todo.press('Enter')
  const second = page.getByPlaceholder('Чекбокс').nth(1)
  await second.fill('/цит')
  await page.getByRole('option', { name: 'Цитата' }).click()
  await page.getByPlaceholder('Цитата').fill('Отдельная мысль')
  await heading.fill('Купить /файл')
  const file = page.waitForEvent('filechooser')
  await page.getByRole('option', { name: 'Файл' }).click()
  await (await file).setFiles({ name: 'пример.txt', mimeType: 'text/plain', buffer: content })
  await expect(page.locator('.page-block').nth(1)).toHaveAttribute('data-kind', 'file')
  await todo.fill('Хлеб /страница')
  await page.getByRole('option', { name: 'Вложенная страница' }).click()
  await page.getByLabel('Название страницы').fill('Магазины')
  await page.getByText('Создать страницу').click()
  await page.getByLabel('Путь к странице').getByText('Рабочие заметки').click()
  await page.reload()
  await expect(page.locator('.page-block').nth(3)).toHaveAttribute('data-kind', 'page')
  await expect(todo).toHaveValue('Хлеб')
  await expect(page.getByPlaceholder('Цитата')).toHaveValue('Отдельная мысль')
  await checkFile(page)
})
test.describe('сенсорный редактор', () => {
  test.use({ hasTouch: true, viewport: { width: 390, height: 844 }, isMobile: true })
  test('поиск и выбор блока на телефоне', async ({ page }) => {
    await newProject(page)
    await addPage(page, 'Встреча')
    const field = page.getByPlaceholder('Текст', { exact: true })
    await field.tap()
    await field.fill('/')
    await expect(page.getByRole('listbox')).toBeVisible()
    await page.screenshot({ path: 'test-results/slash390.png' })
    await page.getByRole('option', { name: 'Код' }).tap()
    await page.getByPlaceholder('Код').fill('/path')
    await expect(page.getByRole('listbox')).toHaveCount(0)
  })
})
