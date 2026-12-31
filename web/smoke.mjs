// Exercise the built app with the real server, browser, SQLite and Docker.
// A fresh browser session gets a new player. No response interception.
import { chromium } from 'playwright-core'
import { strict as assert } from 'node:assert'
import { readFile } from 'node:fs/promises'
const browser = await chromium.launch(
  process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: 'chrome' },
)
try {
  const page = await browser.newPage()
  const errors = []
  page.on('pageerror', (e) => errors.push(e))
  await page.goto('http://127.0.0.1:3000')
  const click = (name) => page.getByRole('button', { name, exact: true }).click()
  const wait = (text) => page.getByText(text).first().waitFor()
  await click('Start warm-up')
  await click('A GoGopher!')
  await wait('Try again')
  await click('B Go Gopher!')
  await wait('Correct!')
  await click('Start coding')
  await page.locator('.monaco-editor').waitFor()
  await click('Go to editor')
  await page.keyboard.press('ControlOrMeta+a')
  await page.keyboard.insertText(
    await readFile(new URL('../levels/01-greeting/solution.go.txt', import.meta.url), 'utf8'),
  )
  await wait('Saved')
  await page.reload()
  await page.locator('.monaco-editor').waitFor()
  await click('Run code')
  await page.locator('.console pre').filter({ hasText: 'Hello, Gopher!' }).waitFor()
  await click('Run tests')
  await wait('All tests passed! +50 XP')
  await click('Next level')
  await wait('Camp Supplies')
  await page.reload()
  await wait('Camp Supplies')
  await wait('50 / 200 XP')
  await click('Levels')
  assert.equal(
    await page.locator('.levelRow:disabled').count(),
    (await page.locator('.levelRow').count()) - 2,
  )
  assert.deepEqual(errors, [])
  console.log('Greeting, XP and next level verified after reload.')
} finally {
  await browser.close()
}
