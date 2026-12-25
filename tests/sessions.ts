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
  await page.getByRole('button', { name: /Записать/ }).click()
  const form = page.getByRole('dialog')
  await form.locator('select[name=activity]').selectOption({ label: activity })
  await form.locator('input[name=time]').fill(time)
  await form.locator('input[name=duration]').fill(String(minutes))
  await form.getByText('Сохранить', { exact: true }).click()
  await expect(form).toHaveCount(0)
}
