import { test, expect, type Page } from './day-setup'
import { createTimerTask } from './sessions'
import { readFile } from 'node:fs/promises'

async function add(page: Page, name: string) {
  await page.goto('./#/templates')
  const article = page.getByRole('article', { name, exact: true })
  await article.getByText('Добавить в метрики').click()
  await expect(article.getByRole('status')).toHaveText('В метриках')
}
async function configure(page: Page) {
  await add(page, 'Моё состояние')
  await add(page, 'Работа и учёба')
  await page.goto('./#/activities?new=1')
  await page.getByLabel('Название', { exact: true }).fill('Алгебра')
  for (const name of ['Работа и учёба', 'Моё состояние'])
    await page.getByRole('checkbox', { name, exact: true }).check()
  await page.getByText('Сохранить занятие').click()
  await expect(page.locator('.catalog-entry')).toContainText('Работа и учёба · Моё состояние')
}
async function backup(page: Page) {
  await page.goto('./#/settings')
  const download = page.waitForEvent('download')
  await page.getByText('Скачать копию JSON').click()
  return JSON.parse(await readFile(await (await download).path(), 'utf8')).data
}
const save = (page: Page) => page.getByRole('button', { name: 'Сохранить', exact: true }).click()
const finish = (page: Page) => page.getByRole('button', { name: 'Завершить с пропусками' }).click()

test('два опроса одной записи, переход к пропуску, ноль и частичная оценка на телефоне', async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 812 })
  await configure(page)
  await page.getByRole('button', { name: 'Добавить запись', exact: true }).click()
  const form = page.getByRole('dialog')
  await form.locator('select[name=activity]').selectOption({ label: 'Алгебра' })
  await form.locator('input[name=time]').fill('10:00')
  await form.locator('input[name=duration]').fill('60')
  await save(page)
  await expect(form.getByRole('heading', { name: 'Работа и учёба' })).toBeVisible()
  await expect(form.getByLabel('Длительность занятия, мин')).toHaveValue('60')
  await form.getByText('Короткий', { exact: true }).click()
  await expect(form.getByRole('radio')).toHaveCount(27)
  await page.screenshot({ path: 'test-results/short-mobile.png' })
  await page.locator('[name="0-0"][value="2"]').check()
  await page.locator('[name="0-2"][value="1"]').check()
  await page.locator('[name="1-0"][value="1"]').check()
  await form.getByLabel('Количество отвлечений').fill('4')
  await save(page)
  const warning = page.getByRole('dialog', { name: 'Не все поля заполнены' })
  await expect(warning).toContainText('Качество работы · Как проверил работу?')
  await warning.getByRole('button', { name: /Потерянное время/ }).click()
  await expect(form.getByLabel('Потерянное время')).toBeFocused()
  await form.getByLabel('Потерянное время').fill('9')
  await expect(form.getByText('Результат · 5 из 10')).toBeVisible()
  await save(page)
  await finish(page)
  await expect(form.getByRole('heading', { name: 'Моё состояние' })).toBeVisible()
  await page.reload()
  await form.getByText('Быстро', { exact: true }).click()
  await form.getByLabel('Энергия', { exact: true }).fill('0')
  await save(page)
  await expect(warning).not.toContainText('Энергия')
  await expect(warning).toContainText('Мотивация')
  await page.screenshot({ path: 'test-results/missing-mobile.png' })
  await warning.getByText('Заполнить пропуски').click()
  await expect(form.getByLabel('Мотивация', { exact: true })).toBeFocused()
  await form.getByLabel('Мотивация', { exact: true }).fill('7')
  await save(page)
  await finish(page)
  await expect(form).toHaveCount(0)
  const data = await backup(page)
  expect(data.entries).toHaveLength(1)
  expect(data.observations).toHaveLength(2)
  expect(data.observations[0].method).toBe('Короткий')
  expect(data.observations[0].results).toEqual({ 'Качество работы': 7.5, Отвлечённость: 5 })
  expect(data.observations[1].results).toEqual({ Энергия: 0, Мотивация: 7 })
  for (const o of data.observations) expect(o.session).toBe(data.entries[0].id)
})

test('несколько опросов досрочного завершения отменяются и сохраняются вместе', async ({
  page,
}) => {
  await configure(page)
  await createTimerTask(page, 'Решить пример', 'Алгебра')
  const start = async () => {
    await page.getByLabel('Завершить досрочно Решить пример').click()
    await page.getByText('Завершить с метриками').click()
    await page.getByText('Быстро', { exact: true }).click()
    await page.getByLabel('Качество работы', { exact: true }).fill('9')
    await page.getByText('Следующий набор').click()
    await finish(page)
    await expect(page.getByText('2 из 2 · Моё состояние')).toBeVisible()
  }
  await start()
  await page.getByRole('button', { name: 'Отмена', exact: true }).click()
  expect((await backup(page)).observations).toHaveLength(0)
  await page.goto('./#/tasks')
  await start()
  await page.getByText('Быстро', { exact: true }).click()
  await page.getByText('Сохранить и завершить').click()
  await finish(page)
  await expect(page.getByRole('dialog')).toHaveCount(0)
  const data = await backup(page)
  expect(data.tasks[0].status).toBe('Готово')
  expect(data.observations).toHaveLength(2)
  expect(data.observations[0].results).toEqual({ 'Качество работы': 9 })
  expect(data.observations[1].method).toBe('Пропуск')
  expect(data.entries).toHaveLength(0)
})

test('готовность проверяет реальные ответы, скрывает цифры и сохраняет десять заданий', async ({
  page,
}) => {
  await add(page, 'Когнитивная готовность')
  await page.goto('./#/metrics')
  await page.getByText('Пройти опрос').click()
  const dialog = page.getByRole('dialog')
  for (let i = 0; i < 4; i++) {
    const digits = await dialog.locator('strong').innerText()
    await dialog.getByText('Скрыть цифры').click()
    await expect(dialog.locator('strong')).toHaveCount(0)
    await dialog.getByRole('textbox').fill([...digits].reverse().join(''))
    await dialog.getByText('Дальше').click()
  }
  await dialog.getByText('Начать · 30 с').click()
  for (const label of await dialog.locator('label:visible').all()) {
    const [a, op, b] = (await label.innerText()).split(' ')
    await label
      .getByRole('textbox')
      .fill(
        String(
          op === '+'
            ? Number(a) + Number(b)
            : op === '−'
              ? Number(a) - Number(b)
              : Number(a) * Number(b),
        ),
      )
  }
  await dialog.getByText('Дальше').click()
  const target = (await dialog.innerText()).match(/цифра (\d)/)![1]
  await dialog.getByText('Начать · 20 с').click()
  for (const label of await dialog.locator('label:visible').all()) {
    await label
      .getByRole('textbox')
      .fill(String((await label.innerText()).split(target).length - 1))
  }
  await dialog.getByText('Проверить ответы').click()
  await expect(dialog.getByText('Результат · 10 из 10')).toBeVisible()
  await save(page)
  await expect(page.locator('.metric-value-number')).toHaveText('10')
})

test('тренировка и взвешенный план рассчитываются по исходным числам, их можно изменить', async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 800 })
  await add(page, 'Тренировка')
  await add(page, 'Итоги дня')
  await page.goto('./#/metrics')
  const dialog = page.getByRole('dialog')
  await page.locator('.metric-set-entry').filter({ hasText: 'Тренировка' }).click()
  await page.getByLabel('Запланированный объём').fill('30')
  await page.getByLabel('Выполненный объём').fill('24')
  await page.getByLabel('Плановый темп').fill('100')
  await page.getByLabel('Фактический темп').fill('100')
  await expect(dialog.getByText('Результат · 8 из 10')).toBeVisible()
  await expect(dialog.getByText('Результат · 10 из 10')).toBeVisible()
  await save(page)
  await finish(page)
  await page.locator('main summary').first().click()
  await page.getByText('Изменить замер').click()
  await expect(page.getByLabel('Выполненный объём')).toHaveValue('24')
  await page.getByLabel('Выполненный объём').fill('0')
  await page.getByText('Сохранить изменения').click()
  await finish(page)
  await expect(page.getByText('Выполнение тренировки — 0')).toBeVisible()
  await page.locator('.metric-set-entry').filter({ hasText: 'Итоги дня' }).click()
  await page.getByText('+ Задача плана').click()
  await dialog.getByLabel('Приоритет').first().selectOption('3')
  await dialog.getByLabel('Приоритет').last().selectOption('1')
  await dialog.getByLabel('Готово, %').first().fill('100')
  await dialog.getByLabel('Готово, %').last().fill('0')
  await expect(dialog.getByText('Результат · 7.5 из 10')).toBeVisible()
  expect(await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true)
  await save(page)
  await finish(page)
  await expect(
    page.locator('.metric-set-entry').last().locator('.metric-value-number').first(),
  ).toHaveText('7.5')
})
