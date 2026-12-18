import { test, expect, type Page } from '@playwright/test'
import { pathToFileURL } from 'node:url'
import { randomUUID } from 'node:crypto'
import { resolve } from 'node:path'

async function signIn(page: Page) {
  await page.goto('/')
  await page.getByLabel('Email').fill('browser@example.test')
  await page.getByLabel('Password').fill(process.env.ENTITYHUB_BROWSER_PASSWORD!)
  await page.getByRole('button', { name: 'Sign in' }).click()
  await expect(page.getByRole('heading', { name: 'My account' })).toBeVisible()
}

test('Authentication, account access, navigation and footer', async ({ page, context }) => {
  test.setTimeout(80000)
  await context.route('https://fonts.googleapis.com/**', route => route.abort())
  const reference = await context.newPage()
  await reference.goto(pathToFileURL(resolve('../design/reference/01-Main.html')).href)
  await page.setViewportSize({ width: 1360, height: 900 })
  await page.goto('/')
  await expect(page.locator('.auth__card')).toHaveCSS('width','400px')
  await expect(page.locator('.side')).toHaveCount(0)
  await page.getByLabel('Email').fill(randomUUID() + '@example.test')
  await page.getByLabel('Password').fill('incorrect')
  await page.getByRole('button',{name:'Sign in'}).click()
  await expect(page.getByRole('alert')).toContainText('email or password')
  await page.screenshot({ path: 'test-results/sign-in.png', caret:'initial' })
  await signIn(page)
  await expect(page.locator('.side .nav:not(.collapse)')).toHaveCount(10)
  await expect(page.locator('.side .nav svg')).toHaveCount(11)
  await expect(page.locator('.side')).not.toContainText('My account')
  await expect(page.locator('.side')).not.toContainText('Admin')
  await expect(page.locator('tbody')).toContainText('All companies')
  await expect(page.locator('tbody')).toContainText('All categories')
  await expect(page.locator('.site-footer')).toContainText(String(new Date().getFullYear()))
  const styles = (el: Element) => {
    const s = getComputedStyle(el)
    return [s.backgroundColor, s.color, s.fontSize, s.fontFamily]
  }
  for (const width of [1360,1024,1440,768,390]) {
    await page.setViewportSize({ width, height: 900 })
    for (const selector of ['.side','.main','.card','h1']) {
      expect(await page.locator(selector).first().evaluate(styles)).toEqual(await reference.locator(selector).first().evaluate(styles))
    }
    if (width >= 768) await expect(page.locator('.side')).toHaveCSS('width',width < 1200 ? '76px':'232px')
    else {
      await expect(page.locator('.side')).toBeHidden()
      expect(await page.locator('.access-summary .tw').evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true)
      await page.getByLabel('Open navigation').click()
      await expect(page.locator('.side')).toBeVisible()
      await page.keyboard.press('Escape')
      await expect(page.locator('.side')).toBeHidden()
    }
    await expect(page.locator('[style]')).toHaveCount(0)
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width)
    await page.screenshot({path:'test-results/account-' + width + '.png',caret:'initial'})
  }
  await page.setViewportSize({ width: 1360, height: 900 })
  await page.getByLabel('Collapse sidebar').click()
  await page.reload()
  await expect(page.locator('.side')).toHaveCSS('width','76px')
  await page.getByLabel('Expand sidebar').click()
  await page.locator('.identity').click()
  await page.getByRole('link',{name:'Change password'}).click()
  await expect(page.getByLabel('Current password')).toBeVisible()
  await expect(page.getByText('At least 6 characters.')).toBeVisible()
  await page.screenshot({path:'test-results/password.png',caret:'initial'})
  await page.getByLabel('Current password').fill('draft')
  await page.getByRole('link',{name:'Cancel'}).click()
  await page.getByRole('button',{name:'Sign out'}).click()
  await expect(page.getByRole('heading',{name:'Sign in'})).toBeVisible()
})

test('Branding, unsaved changes, conflicts and session expiry', async ({ page }) => {
  test.setTimeout(80000)
  await signIn(page)
  await page.getByRole('link',{ name:'Master setup' }).click()
  const edit = (label: string) => page.getByRole('button',{name:'Edit ' + label, exact:true}).click()
  const save = async () => {
    await page.getByRole('button',{name:'Save',exact:true}).click()
    await expect(page.getByRole('alertdialog')).toContainText('System settings saved')
    await page.keyboard.press('Escape')
  }
  await expect(page.getByRole('heading',{name:'Email configuration'})).toBeVisible()
  await expect(page.locator('.settings-grid')).toHaveCount(3)
  await expect(page.locator('.main')).not.toContainText('SMTP')
  await expect(page.locator('.main')).not.toContainText('Change password after reset')
  await edit('System name')
  const field=page.getByLabel('System name',{exact:true})
  const name=await field.inputValue()
  const company=(await (await page.request.get('/api/v1/system-settings')).json()).companyName
  await field.fill('Draft')
  await page.getByRole('link',{name:'Users and roles'}).click()
  await expect(page.getByRole('button',{name:'Keep editing'})).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(field).toHaveValue('Draft')
  await field.fill(name)
  await page.getByRole('link',{name:'Users and roles'}).click()
  await expect(page.getByRole('heading',{name:'Users'})).toBeVisible()
  await page.getByRole('link',{name:'Master setup'}).click()
  const original=await (await page.request.get('/api/v1/system-settings')).json()
  const image=original.hasLogo ? (await (await page.request.get('/api/v1/branding/logo')).body()).toString('base64') : null
  try {
    await edit('Default password')
    await expect(page.getByLabel('Default password',{exact:true})).toHaveValue('')
    await expect(page.getByLabel('Default password',{exact:true})).toHaveAttribute('type','password')
    await page.getByRole('button',{name:'Cancel',exact:true}).click()
    await edit('System name')
    await field.fill('Test workspace')
    await save()
    await edit('Company name')
    await page.getByLabel('Company name',{exact:true}).fill('Example Firm')
    await save()
    await edit('Company logo')
    const png=await page.locator('.brand-logo').first().screenshot()
    await page.locator('input[type=file]').setInputFiles({ name:'logo.png', mimeType:'image/png',buffer:png })
    await expect(page.getByAltText('New company logo')).toBeVisible()
    await page.getByRole('button',{name:'Save',exact:true}).click()
    await expect(page.getByRole('alertdialog')).toContainText('System settings saved')
    await page.keyboard.press('Escape')
    await page.reload()
    await expect(page).toHaveTitle('Test workspace')
    await expect(page.locator('.site-footer')).toContainText('Example Firm')
    await expect(page.locator('.side img')).toBeVisible()
    await page.screenshot({path:'test-results/settings.png',caret:'initial'})
    await page.route('**/api/v1/system-settings', route => route.fulfill({status:412,json:{status:412}}))
    for (const width of [1360, 390]) {
      await page.setViewportSize({width,height:900})
      if (width === 390) await expect(page.locator('.side')).toBeHidden()
      else await expect(page.locator('.side')).toHaveCSS('width','232px')
      await page.screenshot({path:'test-results/settings-' + width + '.png',fullPage:true,animations:'disabled'})
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width)
    }
    await page.setViewportSize({width:1360,height:900})
    await edit('System name')
    await field.fill('Stale')
    await page.getByRole('button',{name:'Save',exact:true}).click()
    await expect(page.getByRole('alertdialog')).toContainText('This record was changed')
    await page.getByRole('alertdialog').getByRole('button',{name:'Cancel'}).click()
    await expect(field).toHaveValue('Stale')
    await page.getByRole('button',{name:'Cancel'}).click()
  } finally {
    const csrf = await (await page.request.get('/api/v1/auth/csrf')).json()
    const current = await (await page.request.get('/api/v1/system-settings')).json()
    const restored = await page.request.put('/api/v1/system-settings', {
      headers: { 'X-CSRF': csrf.token, 'If-Match': String(current.version) },
      data: { productName:name, companyName:company, logo:image, removeLogo:!image },
    })
    expect(restored.ok()).toBeTruthy()
  }
  await page.route('**/api/v1/auth/me/access',route => route.fulfill({ status:401,json:{status:401} }))
  await page.locator('.identity').click()
  await expect(page.getByRole('alertdialog')).toContainText('Your session has ended')
})


test('No role, server errors and keyboard decisions', async ({ page }) => {
  test.setTimeout(60000)
  await signIn(page)
  const csrf = await (await page.request.get('/api/v1/auth/csrf')).json()
  const password = randomUUID()
  const email = randomUUID() + '@example.test'
  const made = await page.request.post('/api/v1/users', {
    headers: { 'X-CSRF': csrf.token }, data: { name:'Unassigned', email, enabled:true, roles:[], password },
  })
  expect(made.ok()).toBeTruthy()
  await page.route('**/api/v1/system-settings', async route => {
    if (route.request().method() === 'GET') return route.continue()
    await route.fulfill({ status:409, json:{ status:409,title:'This setting is in use.' } })
  })
  await page.getByRole('link',{name:'Master setup'}).click()
  await page.getByRole('button',{name:'Edit Company name'}).click()
  await page.getByLabel('Company name',{exact:true}).fill('Unsaved name')
  await page.getByRole('button',{name:'Save',exact:true}).click()
  await expect(page.getByRole('alertdialog')).toContainText('This setting is in use.')
  await page.keyboard.press('Escape')
  await page.getByRole('button',{ name:'Cancel' }).click()
  await page.unroute('**/api/v1/system-settings')
  await page.route('**/api/v1/auth/me/access', route => route.fulfill({status:503,json:{status:503}}), {times:1})
  await page.locator('.identity').click()
  await expect(page.getByRole('alertdialog')).toContainText('Unable to complete')
  await page.getByRole('button',{name:'Retry'}).click()
  await expect(page.locator('tbody')).toContainText('All companies')
  await page.route('**/api/v1/system-settings', route => route.fulfill({status:403,json:{status:403}}), {times:1})
  await page.getByRole('link',{name:'Master setup'}).click()
  await expect(page.getByRole('alertdialog')).toContainText('permission')
  await page.getByRole('button',{name:'OK'}).click()
  await expect(page.getByRole('heading',{name:'My account'})).toBeVisible()
  await page.getByRole('button',{name:'Sign out'}).click()
  await page.getByLabel('Email').fill(email)
  await page.getByLabel('Password').fill(password)
  await page.getByRole('button',{name:'Sign in'}).click()
  await expect(page.getByRole('heading',{name:'No access yet'})).toBeVisible()
  await expect(page.locator('.side,.site-header')).toHaveCount(0)
  await page.screenshot({path:'test-results/no-access.png',caret:'initial'})
  await page.getByRole('button',{name:'Sign out'}).click()
  await expect(page.getByRole('heading',{name:'Sign in'})).toBeVisible()
})
