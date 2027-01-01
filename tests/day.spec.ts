import { test, expect } from './day-setup'
import { createTimerTask, switchTask, createActivity, createMetricSet } from './sessions'
import { readFile } from 'node:fs/promises'

test('после обновления дневник пуст, а новые данные сохраняются при перезагрузке', async ({ page }) => {
  await page.route('**/previous.html', (route) =>
    route.fulfill({ contentType: 'text/html', body: '<html></html>' }),
  )
  await page.goto('./previous.html')
  await page.evaluate(async () => {
    localStorage.setItem('profile', 'personal')
    for (const name of ['daymetry-personal', 'daymetry-demo']) {
      await new Promise<void>((resolve, reject) => {
        const req = indexedDB.open(name, 10)
        req.onupgradeneeded = () => {
          const store = req.result.createObjectStore('journal', { keyPath: 'id' })
          store.add({
            id: 'current',
            data: { entries: [], values: [9, 8, 7, 6, 5], morning: '06:00' },
          })
        }
        req.onerror = () => reject(req.error)
        req.onsuccess = () => {
          req.result.close()
          resolve()
        }
      })
    }
  })
  await page.goto('./#/settings')
  const download = page.waitForEvent('download')
  await page.getByText('Скачать копию JSON').click()
  const { data, files } = JSON.parse(await readFile(await (await download).path(), 'utf8'))
  expect(data).toMatchObject({
    entries: [],
    plans: [],
    observations: [],
    days: [],
    goals: [],
    projects: [],
    projectPages: [],
    tasks: [],
    templates: [],
    catalog: [],
    customGroups: {},
    morning: '',
  })
  expect(files).toEqual([])
  await page.goto('./#/metrics')
  await expect(page.getByText('Пока нет метрик')).toBeVisible()
  await page.getByRole('link', { name: 'Настройка метрик' }).click()
  await expect(page.getByText('Пока нет наборов метрик')).toBeVisible()
  await createMetricSet(page)
  await page.goto('./')
  await page.locator('.metric').click()
  await page.getByRole('dialog').getByLabel('Бодрость', { exact: true }).fill('3')
  await page.getByRole('button', { name: 'Сохранить', exact: true }).click()
  const energy = page.locator('.metric b').first()
  await expect(energy).toHaveText('3')
  await page.evaluate(() => localStorage.setItem('profile', 'demo'))
  await page.reload()
  await expect(energy).toHaveText('3')
  await expect(page.locator('.sparkline')).toHaveCount(0)
  await page.goto('./#/analytics')
  await expect(page.getByText('Самооценка · Бодрость · из 10')).toBeVisible()
})

test('личный дневник, офлайн-перезапуск, смена задачи и резервная копия', async ({ page, context }) => {
  page.on('dialog', (d) => d.accept())
  await createMetricSet(page)
  await createActivity(page, 'Работа', 'Самооценка')
  await createActivity(page, 'Прогулка', 'Самооценка')
  await createTimerTask(page, 'Работа', 'Работа')
  await createTimerTask(page, 'Прогулка', 'Прогулка')
  await page.goto('./')
  await page.getByText('Начать день', { exact: true }).click()
  await page.getByRole('dialog').getByRole('combobox').selectOption({ label: 'Самооценка' })
  await page.getByText('К опросу').click()
  await page.getByText('Быстро', { exact: true }).click()
  await page.getByRole('dialog').getByLabel('Бодрость', { exact: true }).fill('0')
  await page.getByRole('button', { name: 'Сохранить', exact: true }).click()
  await expect(page.getByText('Завершить день', { exact: true })).toBeVisible()
  await expect(page.locator('.metric b').first()).toHaveText('0')
  await page.getByRole('button', { name: 'Начать задачу', exact: true }).click()
  await page.getByText('Выбрать', { exact: true }).click()
  await page.getByText('Начать', { exact: true }).click()
  await page.getByLabel('Пауза').click()
  await expect(page.getByLabel('Продолжить', { exact: true })).toBeVisible()
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready
  })
  await context.setOffline(true)
  await page.reload()
  await expect(page.getByLabel('Продолжить', { exact: true })).toBeVisible()
  await page.getByLabel('Продолжить', { exact: true }).click()
  await switchTask(page, 'Прогулка', 'Прогулка')
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(page.locator('.hero h2')).toHaveText('Прогулка')
  const started = page.getByRole('region', { name: 'Начатые сегодня' })
  await expect(started.getByRole('listitem')).toHaveCount(2)
  await expect(page.locator('button.entry')).toContainText('Работа')
  await page.reload()
  await started.getByRole('button', { name: 'Остановить таймер Работа' }).click()
  await expect(page.getByRole('dialog')).toContainText('Работа · Время сохранено')
  await page.reload()
  await page.getByText('Пропустить опрос').click()
  await expect(page.locator('.hero h2')).toHaveText('Прогулка')
  await page.getByLabel('Остановить', { exact: true }).click()
  await page.getByText('Пропустить опрос').click()
  await expect(page.getByText('Завершить день', { exact: true })).toBeVisible()
  await page.goto('./#/settings')
  const download = page.waitForEvent('download')
  await page.getByText('Скачать копию JSON').click()
  const f = await download
  await page.locator('input[type=file]').setInputFiles({
    name: 'invalid.json',
    mimeType: 'application/json',
    buffer: Buffer.from('{}'),
  })
  await expect(page.getByRole('alert')).toBeVisible()
  await page.locator('input[type=file]').setInputFiles(await f.path())
  await expect(page.getByRole('alert')).toHaveCount(0)
  await page.goto('./')
  await expect(page.locator('.entry')).toHaveCount(2)
  await page.getByText('Завершить день', { exact: true }).click()
  await page.getByRole('dialog').getByRole('combobox').selectOption({ label: 'Самооценка' })
  await page.getByText('К опросу').click()
  await page.getByText('Пропустить опрос').click()
  await expect(page.getByText(/День завершён/)).toBeVisible()
})
test('запись с паузой на шкале времени и добавление задачи', async ({ page }) => {
  page.on('dialog', (d) => d.accept())
  await page.goto('./#/tasks')
  await page.getByText('+ Задача').click()
  await page.getByLabel('Название задачи').fill('Проверить графики')
  await page.getByText('Сохранить', { exact: true }).click()
  await expect(page.getByText('Проверить графики', { exact: true })).toBeVisible()
  await page.goto('./#/calendar')
  await page.getByRole('button', { name: 'Добавить запись', exact: true }).click()
  await page.locator('input[name=time]').fill('14:00')
  await page.locator('input[name=duration]').fill('60')
  await page.locator('input[name=pause]').fill('10')
  await page.locator('input[name=pauseAt]').fill('14:20')
  await page.getByText(/Связанные задачи/).click()
  await page
    .locator('details')
    .filter({ hasText: 'Связанные задачи' })
    .getByLabel('Проверить графики')
    .selectOption({ label: 'Готово' })
  await page.getByText('Сохранить', { exact: true }).click()
  await expect(page.getByLabel('Проверить графики 14:00 – 14:20')).toHaveCount(1)
  await expect(page.getByLabel('Проверить графики 14:30 – 15:00')).toHaveCount(1)
  await page.goto('./#/tasks')
  await expect(page.getByRole('region', { name: 'Завершены' })).toContainText('Проверить графики')
})
test('собственный тест с отрицательным ответом, оценка и восстановление версии', async ({ page }) => {
  await page.goto('./#/metrics?view=manage')
  await page.getByRole('button', { name: 'Создать набор' }).click()
  await page.getByLabel('Название набора', { exact: true }).fill('Фокус')
  await page.getByText('+ Добавить метрику').click()
  await page.getByPlaceholder('Название метрики').fill('Нагрузка')
  await page.locator('form select').selectOption({ label: 'Тест' })
  await page.getByPlaceholder('Текст вопроса').fill('Сложно?')
  await page.getByPlaceholder('Вариант', { exact: true }).nth(0).fill('Трудно')
  await page.getByPlaceholder('Вариант', { exact: true }).nth(1).fill('Легко')
  await page.getByText('+ Вариант ответа').click()
  await page.getByPlaceholder('Вариант').last().fill('Отчасти')
  await page.getByLabel('Баллы').nth(0).fill('3')
  await page.getByLabel('Баллы').nth(1).fill('-1')
  await page.getByLabel('Баллы').nth(2).fill('1')
  await page.getByText('+ Добавить метрику').click()
  await page.getByPlaceholder('Название метрики').last().fill('Усталость')
  await page.getByPlaceholder('Комментарий к версии').fill('Первая версия')
  await page.getByText('Опубликовать версию').click()
  await expect(page.getByText('Пройти опрос')).toBeVisible()
  await page.getByText('Пройти опрос').click()
  await page.getByText('Отчасти (+1)').click()
  await page.getByText('Сохранить', { exact: true }).click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await page.goto('./#/metrics')
  await page.locator('summary').filter({ hasText: 'Фокус' }).click()
  await expect(page.getByText('Нагрузка — 5')).toBeVisible()
  await page.goto('./#/metrics?view=manage')
  await page.getByText('Изменить', { exact: true }).click()
  await page.getByLabel('Баллы').first().fill('10')
  await page.getByText('Опубликовать версию').click()
  await expect(page.locator('summary').first()).toContainText('Изменение набора')
  await page.locator('summary').filter({ hasText: 'Первая версия' }).click()
  await page.getByText('Восстановить новой версией').click()
  await expect(page.locator('summary').first()).toContainText('Восстановлено')
})
test('иконка и цвет остаются у выбранной метрики после добавления и удаления соседних полей', async ({
  page,
}) => {
  await page.goto('./#/metrics?view=manage')
  await page.getByRole('button', { name: 'Создать набор' }).click()
  await page.getByLabel('Название набора', { exact: true }).fill('Утренняя прогулка')
  const add = page.getByText('+ Добавить метрику')
  await add.click()
  await page.getByPlaceholder('Название метрики').fill('Ненужное поле')
  await add.click()
  await page.getByPlaceholder('Название метрики').last().fill('Бодрость')
  const appearance = page.locator('form .appearance').last()
  await appearance.locator('summary').click()
  await appearance.getByTitle('Ракета', { exact: true }).click()
  await appearance.getByLabel('Свой цвет', { exact: true }).fill('#139b90')
  await add.click()
  await page.getByPlaceholder('Название метрики').last().fill('Погода')
  await page.getByText('Убрать поле').first().click()
  await page.getByText('Опубликовать версию').click()
  await page.getByText('Изменить', { exact: true }).click()
  await expect(page.getByPlaceholder('Название метрики').first()).toHaveValue('Бодрость')
  await expect(page.locator('[name=field0icon]')).toHaveValue('Rocket')
  await expect(page.locator('[name=field0color]')).toHaveValue('#139b90')
  await expect(page.locator('[name=field1icon]')).toHaveValue('Target')
})
