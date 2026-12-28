import { expect, type Page } from '@playwright/test'

export async function createMetricSet(page: Page) {
  await page.goto('./#/metrics?view=manage')
  await page.getByRole('button', { name: 'Создать набор' }).click()
  await page.getByLabel('Название набора', { exact: true }).fill('Самооценка')
  await page.getByText('+ Добавить метрику').click()
  await page.getByPlaceholder('Название метрики').fill('Бодрость')
  await page.getByText('Опубликовать версию').click()
  await expect(page.getByText('Пройти опрос')).toBeVisible()
}

export async function createActivity(page: Page, name: string, template?: string, group?: string) {
  await page.goto('./#/activities')
  await page.getByText('+ Занятие').click()
  await page.getByLabel('Название', { exact: true }).fill(name)
  if (group) await page.getByLabel('Основная группа').selectOption({ label: group })
  if (template) await page.getByLabel('Опрос после занятия').selectOption({ label: template })
  await page.getByText('Сохранить занятие').click()
  await expect(page.getByLabel('Изменить ' + name)).toBeVisible()
}

export async function recordSession(page: Page, activity: string, time: string, minutes: number) {
  await page.getByRole('button', { name: 'Добавить запись', exact: true }).click()
  const form = page.getByRole('dialog')
  await form.locator('select[name=activity]').selectOption({ label: activity })
  await form.locator('input[name=time]').fill(time)
  await form.locator('input[name=duration]').fill(String(minutes))
  await form.getByText('Сохранить', { exact: true }).click()
  await expect(form).toHaveCount(0)
}

export async function createTimerTask(page: Page, name: string, activity?: string, parent?: string) {
  await page.goto('./#/tasks')
  await page.getByText('+ Задача').click()
  await page.getByLabel('Название задачи').fill(name)
  if (activity) await page.locator('select[name=activity]').selectOption({ label: activity })
  if (parent) await page.locator('select[name=parent]').selectOption({ label: parent })
  await page.getByRole('button', { name: 'Сохранить', exact: true }).click()
  await expect(page.getByText('+ Задача')).toBeVisible()
}

export async function switchTask(page: Page, title: string, via?: string) {
  await page.getByRole('button', { name: 'Сменить задачу' }).click()
  const picker = page.getByRole('dialog').getByRole('region', { name: 'Выбор задачи' })
  if (via) {
    await expect(picker.locator('h2')).toHaveText(via)
    await picker.getByText('Выбрать').click()
  }
  await expect(picker.locator('h2')).toHaveText(title)
  await picker.getByRole('button', { name: /^(Начать|Продолжить)$/ }).click()
}
