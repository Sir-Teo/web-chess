// The human model in the production build, in one browser: installed from a
// finished review, read there, and played against with the network off.
import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { preview } from 'vite'

const server = await preview({ preview: { host: '127.0.0.1', port: 4388, open: false } })
const url = server.resolvedUrls.local[0]
const settings = value => {
  if (!localStorage.getItem('webchess:analysis-settings:v1')) localStorage.setItem('webchess:analysis-settings:v1', JSON.stringify(value))
}
let browser
try {
  browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined })
  const context = await browser.newContext({ viewport: { width: 1360, height: 910 } })
  const errors = []
  const external = []
  context.on('page', page => page.on('pageerror', error => errors.push(error.message)))
  context.on('request', request => { if (/^https:/.test(request.url()) && /maia|human/.test(request.url())) external.push(request.url()) })

  const page = await context.newPage()
  await page.addInitScript(settings, {
    workspaceMode: 'analysis', analysisExperience: 'beginner', autoAnalyze: false, analyzeMode: 'review',
    searchDepth: 12, multiPv: 1, engineProfile: 'lite-single-local', analysisTab: 'review',
  })
  // The Elephant Trap: 5...exd5 seems to leave a pawn, and 6.Nxd5 loses a piece.
  await page.goto(url + '#game=' + Buffer.from(
    'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1|d2d4 d7d5 c2c4 e7e6 b1c3 g8f6 c1g5 b8d7 c4d5 e6d5 c3d5 f6d5 g5d8 f8b4',
  ).toString('base64url'))
  await page.waitForFunction(() => navigator.serviceWorker.controller)
  await page.getByRole('button', { name: /^Review (this )?game$/i }).first().click()
  await page.getByTestId('key-moments').waitFor({ timeout: 40000 })
  const insights = page.getByTestId('human-insights')
  await insights.getByText('How hard was it for players at your level?').click()
  await insights.getByRole('button', { name: 'Install human model' }).click()
  await insights.getByText('Verified and available offline.').waitFor({ timeout: 30000 })
  await insights.getByRole('combobox').selectOption('1100')
  await page.getByTestId('key-moments').getByRole('button', { name: /6\. Nxd5/ }).first().click()
  const sentence = insights.locator('p').filter({ hasText: /6\. Nxd5.*of players rated 1100 would play this/ })
  await sentence.waitFor()
  console.log('Review:', await sentence.innerText())
  const trick = insights.getByRole('group', { name: 'Tricky moves' }).getByRole('button', { name: /5\.\.\. exd5/ })
  console.log('Tricky:', (await trick.innerText()).replace(/\s+/g, ' '))
  if (process.env.SHOT) await page.getByTestId('key-moments').screenshot({ path: process.env.SHOT })

  const play = await context.newPage()
  await play.addInitScript(() => {
    localStorage.setItem('webchess:analysis-settings:v1', JSON.stringify({ workspaceMode: 'play', lastDifficulty: 1, lastSideChoice: 'black' }))
    localStorage.removeItem('webchess:auto-saved-game:v1')
    window.searches = []
    window.Worker = class extends Worker {
      postMessage(value, ...rest) {
        if (typeof value === 'string' && value.startsWith('go ')) window.searches.push(value)
        return super.postMessage(value, ...rest)
      }
    }
  })
  await play.goto(url)
  await play.waitForFunction(() => navigator.serviceWorker.controller)
  await context.setOffline(true)
  await play.getByRole('button', { name: 'Human vs AI' }).click()
  const choice = play.getByRole('checkbox', { name: 'Learner and Beginner play like people' })
  if (process.env.SHOT) await choice.waitFor({ timeout: 4000 }).then(() => play.screenshot({ path: process.env.SHOT.replace('.png', '-play.png'), animations: 'disabled' }))
  await choice.check({ timeout: 5000 })
  await play.getByRole('button', { name: 'Start Game' }).click()
  await play.waitForFunction(() => window.searches.length > 0, null, { timeout: 30000 })
  const [search] = await play.evaluate(() => window.searches)
  assert.match(search, /^go movetime \d+ searchmoves [a-h][1-8][a-h][1-8]$/)
  console.log('Beginner, offline:', search)
  assert.deepEqual(errors, [])
  assert.deepEqual(external, [])
} finally {
  await browser?.close()
  await server.close()
}
