import { test, expect, type Page } from '@playwright/test'
test('два устройства, разрыв связи, повтор запроса, конфликт и выбор версии', async ({
  browser,
  baseURL,
}) => {
  const contexts = await Promise.all([browser.newContext({ baseURL }), browser.newContext({ baseURL })])
  let latest: unknown = null
  let revision = 0
  let fail = true
  const seen = new Set<string>()
  async function connect(page: Page) {
    page.on('dialog', (d) => d.accept())
    await page.route('https://daymetry.test/**', async (route) => {
      const request = route.request()
      if (request.method() === 'PUT') {
        const { operationId, baseRevision, data } = request.postDataJSON()
        if (!seen.has(operationId)) {
          if ((revision ? String(revision) : null) !== baseRevision) {
            await route.fulfill({ status: 409, json: { revision: String(revision), data: latest } })
            return
          }
          seen.add(operationId)
          revision++
          latest = data
        }
        if (fail) {
          fail = false
          await route.abort()
          return
        }
      }
      await route.fulfill({ json: { revision: String(revision), data: latest } })
    })
    await page.goto('./#/settings')
    await page.getByText('Открыть личный дневник').click()
    await expect(page.getByText('Начать день', { exact: true })).toBeVisible()
    await page.goto('./#/settings')
    await page.getByLabel('Адрес API').fill('https://daymetry.test')
    await page.getByText('Подключить сервер').click()
  }
  const a = await contexts[0].newPage()
  await connect(a)
  await expect(a.getByRole('alert')).toBeVisible()
  await a.getByText('Обновить сейчас').click()
  await expect(a.getByText(/Обмен ·/)).toBeVisible()
  expect(revision).toBe(1)
  const b = await contexts[1].newPage()
  await connect(b)
  await b.getByText(/Сервер ·/).click()
  await expect(b.getByText('Обновить сейчас')).toBeVisible()
  await contexts[1].setOffline(true)
  await b.locator('input[type=time]').first().fill('07:40')
  await a.locator('input[type=time]').first().fill('07:30')
  await expect.poll(() => revision).toBe(2)
  await contexts[1].setOffline(false)
  await expect(b.getByText(/изменён на двух/)).toBeVisible()
  await b.getByText(/Это устройство ·/).click()
  await expect.poll(() => revision).toBe(3)
  await Promise.all(contexts.map((c) => c.close()))
})
test('отдельный обмен с Notion через тестовый сервер', async ({ page }) => {
  page.on('dialog', (d) => d.accept())
  const project = {
    id: 'one',
    name: 'Тестовый проект',
    state: 'Активен',
    activity: '',
    goal: '',
    from: '',
    until: '',
  }
  await page.route('https://daymetry.test/**', async (route) => {
    const request = route.request()
    if (request.url().endsWith('preview')) {
      expect(Object.keys(request.postDataJSON()).sort()).toEqual(['projects', 'tasks'])
      return route.fulfill({
        json: {
          token: 'one',
          changes: [{ id: 'one', action: 'conflict', local: 'Версия 1', remote: project.name }],
        },
      })
    }
    if (request.url().endsWith('apply')) {
      expect(request.postDataJSON().decisions).toEqual({ one: 'remote' })
      return route.fulfill({ json: { projects: [project], tasks: [] } })
    }
    return route.fulfill({ json: { revision: 'r1', data: request.postDataJSON().data } })
  })
  await page.goto('./#/settings')
  await page.getByText('Открыть личный дневник').click()
  await expect(page.getByText('Начать день', { exact: true })).toBeVisible()
  await page.goto('./#/settings')
  await page.getByLabel('Адрес API').fill('https://daymetry.test')
  await page.getByText('Подключить сервер').click()
  await page.getByText('Сравнить с Notion').click()
  await page.getByLabel('Решение конфликта').selectOption('remote')
  await page.getByText('Применить изменения').click()
  await expect(page.getByText('Обмен завершён.')).toBeVisible()
  await page.goto('./#/projects')
  await expect(page.getByText('Тестовый проект')).toBeVisible()
})
