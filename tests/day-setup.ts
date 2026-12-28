import { expect, test as base, type Page } from '@playwright/test'
export { expect, type Page, type Locator } from '@playwright/test'

// Explicitly complete the new welcome step in established diary scenarios.
const welcomeHandlers = new WeakSet<Page>()
export async function continueWelcome(page: Page) {
  if (welcomeHandlers.has(page)) return
  welcomeHandlers.add(page)
  await page.addLocatorHandler(
    page.getByRole('dialog', { name: 'Добро пожаловать в DayMetry' }),
    (welcome) => welcome.getByRole('button', { name: 'Продолжить', exact: true }).click(),
  )
}

export const onboardTest = base.extend({
  page: async ({ page }, use) => {
    await continueWelcome(page)
    await use(page)
  },
})

// Scenarios that browse the diary without starting a timer use the public skip action.
export async function skipDayPrompts(page: Page) {
  await continueWelcome(page)
  await page.addLocatorHandler(
    page.getByRole('dialog', { name: 'Начать день?', exact: true }),
    async (prompt) => {
      await prompt.getByRole('button', { name: 'Пропустить' }).click()
    },
  )
}

export const test = base.extend({
  page: async ({ page }, use) => {
    await skipDayPrompts(page)
    await use(page)
  },
})

export async function openDay(page: Page) {
  await page.goto('./')
  await page.getByRole('button', { name: 'Начать день', exact: true }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Сохранить' }).click()
  await expect(page.getByRole('button', { name: 'Завершить день' })).toBeVisible()
}
