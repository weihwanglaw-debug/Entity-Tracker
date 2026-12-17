import { test, expect, type Page } from '@playwright/test'
import { pathToFileURL } from 'node:url'
import { resolve } from 'node:path'

async function shell(page: Page) {
  return page.locator('.side,.logo,.nav,.main,.top,h1').evaluateAll(nodes => nodes.map(node => {
    const styles = getComputedStyle(node)
    const box = node.getBoundingClientRect()
    return [node.classList[0] || node.tagName, box.left, box.top, box.width, box.height,
      styles.padding, styles.backgroundColor, styles.color, styles.fontSize, styles.fontFamily]
  }))
}

test('Sign in, compare reference geometry, change password page and sign out', async ({ page, context }) => {
  const reference = await context.newPage()
  await context.route('https://fonts.googleapis.com/**', route => route.abort())
  await reference.goto(pathToFileURL(resolve('../design/reference/01-Main.html')).href)
  await page.setViewportSize({ width: 1360, height: 900 })
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'Sign in' })).toBeVisible()
  await page.screenshot({ path: 'test-results/sign-in.png' })
  await page.getByLabel('Email').fill('browser@example.test')
  await page.getByLabel('Password').fill(process.env.ENTITYHUB_BROWSER_PASSWORD!)
  await page.getByRole('button', { name: 'Sign in' }).click()
  await expect(page.getByRole('heading', { name: 'My account' })).toBeVisible()
  await expect(page.locator('.side .nav')).toHaveCount(9)
  await expect(page.locator('[style]')).toHaveCount(0)
  for (const width of [1360, 1024, 1440]) {
    await reference.setViewportSize({ width, height: 900 })
    await page.setViewportSize({ width, height: 900 })
    const actual = await shell(page)
    const expected = await shell(reference)
    // Dashboard is unavailable. Compare its geometry without the active colour.
    expect(actual[2].slice(0, 6)).toEqual(expected[2].slice(0, 6))
    // The reference dashboard is taller when its cards wrap. Both columns must fill the viewport.
    for (const index of [0, 11]) {
      expect(actual[index].slice(0, 4)).toEqual(expected[index].slice(0, 4))
      expect(actual[index][4]).toBeGreaterThanOrEqual(900)
      expect(actual[index].slice(5)).toEqual(expected[index].slice(5))
    }
    for (const index of [1, 3, 4, 5, 6, 7, 8, 9, 10, 12]) expect(actual[index]).toEqual(expected[index])
    expect(actual[13].slice(0,3)).toEqual(expected[13].slice(0,3))
    expect(actual[13].slice(5)).toEqual(expected[13].slice(5))
    // Pixel comparison of the shared sidebar below the unavailable Dashboard row.
    const clip = { x: 0, y: 116, width: 232, height: 400 }
    expect(await page.screenshot({ clip })).toEqual(await reference.screenshot({ clip }))
    await reference.screenshot({ path: 'test-results/ref-' + width + '.png' })
    await page.screenshot({ path: 'test-results/account-' + width + '.png' })
  }
  await page.getByRole('link', { name: 'Change password' }).click()
  await expect(page.getByLabel('Current password')).toBeVisible()
  await page.getByRole('link', { name: 'Cancel' }).click()
  await page.getByRole('button', { name: 'Sign out' }).click()
  await expect(page.getByRole('heading', { name: 'Sign in' })).toBeVisible()
})
