import {test, expect} from '@playwright/test'
for(const width of [1440,390]) {
 test('Экран '+width,async({page})=>{
  await page.setViewportSize({width,height:960})
  await page.goto('./')
  await expect(page.getByRole('heading',{name:'Сегодня'})).toBeVisible()
  expect(await page.evaluate(()=>document.body.scrollWidth)).toBe(width)
  await page.evaluate(()=>document.fonts.ready)
  await page.screenshot({path:'test-results/'+width+'.png'})
  await page.getByLabel('Следующая рекомендация').click()
  await page.getByText('Начать',{exact:true}).click()
  await page.getByLabel('Пауза').click()
  await expect(page.getByLabel('Продолжить')).toBeVisible()
  await page.goto('./#/settings')
  await page.reload()
  await page.getByTitle('Тёмная').last().click()
  await expect(page.locator('html')).toHaveAttribute('data-theme','dark')
 })
}
