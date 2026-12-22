// Opt-in network test. Run after a production build. One isolated browser
// context, one real Full download, no credentials or user game data.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { chromium } from 'playwright'
import { preview } from 'vite'
import manifest from '../src/engine/localStockfishBuild.json' with { type: 'json' }

const server = await preview({ preview: { host: '127.0.0.1', port: 4387, open: false } })
let browser
try {
  browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined })
  const context = await browser.newContext({ viewport: { width: 1360, height: 910 } })
  const page = await context.newPage()
  const errors = []
  const external = []
  context.on('request', request => {
    if (request.url().startsWith('https://')) external.push(request.url())
  })
  page.on('pageerror', error => errors.push(error.message))
  const click = name => page.getByRole('button', { name, exact: true }).click()
  const text = label => page.getByText(label, { exact: true })
  await page.addInitScript(() => {
    const key = 'webchess:analysis-settings:v1'
    if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify({
      workspaceMode: 'analysis', analysisExperience: 'pro', autoAnalyze: false, analyzeMode: 'deep',
      searchDepth: 12, multiPv: 1, engineProfile: 'lite-single-local',
    }))
    // Keep the initial online setup independent of optional cloud services.
    const request = window.fetch.bind(window)
    window.fetch = (input, init) => {
      const url = new URL(input instanceof Request ? input.url : String(input), location.href)
      if (url.hostname.endsWith('lichess.org') && !localStorage.getItem('webchess:engine-preferences:v1')) {
        return Promise.resolve(new Response('{}', { status: 404 }))
      }
      return request(input, init)
    }
  })
  await page.goto(server.resolvedUrls.local[0])
  await page.waitForFunction(() => navigator.serviceWorker.controller && crossOriginIsolated)
  await click('Engine Lab')
  await text('Offline engines and tables').click()
  await page.getByRole('button', { name: /Install Full Single/ }).click()
  await text('Verified and available offline.').waitFor({ timeout: 150000 })
  console.log('Verified and installed Full Single.')
  // The two share one network, so the second is a small download.
  await text('Under 1 MB more').waitFor()
  await page.getByRole('button', { name: /Install Full Multi/ }).click()
  await text('Verified and available offline.').nth(1).waitFor({ timeout: 150000 })
  console.log('Verified and installed Full Multi.')
  await page.getByRole('button', { name: 'Install endgame tables' }).click()
  await text('Verified and available offline.').nth(2).waitFor({ timeout: 60000 })
  console.log('Verified and installed the endgame tables.')
  await page.evaluate(() => {
    localStorage.setItem('webchess:engine-preferences:v1', 'private')
    const key = 'webchess:analysis-settings:v1'
    localStorage.setItem(key, JSON.stringify({ ...JSON.parse(localStorage.getItem(key)), analysisTab: 'analyze', engineProfile: 'full-single-cdn' }))
  })
  external.length = 0
  await context.setOffline(true)
  await page.reload()
  await click('Analyze position')
  await page.getByTestId('position-engine-source').filter({ hasText: 'Full Single' }).waitFor({ timeout: 45000 })
  console.log('Offline reload and Full Single analysis passed.')
  await page.evaluate(() => {
    const key = 'webchess:analysis-settings:v1'
    localStorage.setItem(key, JSON.stringify({ ...JSON.parse(localStorage.getItem(key)), engineProfile: 'full-multi-cdn' }))
  })
  await page.reload()
  await click('Analyze position')
  await page.getByTestId('position-engine-source').filter({ hasText: 'Full Multi' }).waitFor({ timeout: 60000 })
  console.log('Offline Full Multi analysis passed.')
  await click('Engine Lab')
  await text('Chess960 board').click()
  const box = page.getByLabel('Chess960 FEN or PGN')
  const move = page.getByLabel('Chess960 move', { exact: true })
  await move.fill('e4')
  await click('Play move')
  await click('Hint')
  await page.getByText(/Stockfish suggests/).first().waitFor()
  await click('Stockfish move')
  await page.locator('.variant-board').getByText(/White to move/).waitFor()
  await box.fill('4k3/8/8/8/8/8/8/6KR w H - 0 1')
  await click('Load FEN or PGN')
  await move.fill('O-O')
  await click('Play move')
  await click('Export PGN')
  assert.match(await box.inputValue(), /1\. O-O/)
  await click('Start position')
  await click('Load FEN or PGN')
  await click('Export FEN')
  assert.match(await box.inputValue(), /5RK1 b/)
  console.log('Offline Chess960 hint, engine move, castling and PGN round trip passed.')
  await text('Device benchmark').click()
  await click('Run device benchmark')
  const result = page.getByText(/logical cores · startup/).first()
  await result.waitFor({ timeout: 60000 })
  console.log(await result.innerText())
  // Switch back to Lite for a short game containing a missed mate threat.
  await page.evaluate(() => {
    const key = 'webchess:analysis-settings:v1'
    localStorage.setItem(key, JSON.stringify({ ...JSON.parse(localStorage.getItem(key)), analysisTab: 'analyze', engineProfile: 'lite-single-local' }))
  })
  await page.reload()
  for (const square of ['f2','f3','e7','e5','g2','g4']) await page.locator('#chessboard-square-' + square).click()
  await click('Review')
  await click('Review Game')
  await page.getByTestId('review-run-summary').filter({ hasText: /Completed review/ }).waitFor()
  await text('Verify grades and inspect searches').click()
  const download = page.waitForEvent('download')
  await click('Download search data')
  const data = JSON.parse(readFileSync(await (await download).path(), 'utf8'))
  assert.equal(data.readings.length, 4)
  assert(data.readings.every(reading => reading.network === manifest.liteNet))
  await page.getByRole('button', { name: /Check \d+ with Full/ }).click()
  const verified = page.getByText(/Original grades and deck unchanged/).first()
  await verified.waitFor({ timeout: 60000 })
  const status = await verified.innerText()
  assert.match(status, /([1-9]\d*)\/\1 accepted/)
  console.log(status)
  await click('Engine Lab')
  await text('Offline engines and tables').click()
  const endgame = await context.newPage()
  await endgame.goto(server.resolvedUrls.local[0] + '#fen=' + encodeURIComponent('8/8/8/8/8/2k5/2p5/K6R w - - 0 1'))
  await endgame.getByText('4 pieces · Win · DTZ 7').waitFor({ timeout: 30000 })
  await endgame.close()
  console.log('Offline endgame tables answered.')
  const play = await context.newPage()
  await play.addInitScript(() => {
    localStorage.setItem('webchess:analysis-settings:v1', JSON.stringify({
      workspaceMode: 'play', lastDifficulty: 8, lastSideChoice: 'black', timeControlId: '3+2',
    }))
    localStorage.setItem('webchess:engine-preferences:v1', 'private,full,clock')
    // The page before this one left a game, which would be offered back here.
    localStorage.removeItem('webchess:auto-saved-game:v1')
    window.commands = []
    window.Worker = class extends Worker {
      constructor(...args) {
        super(...args)
        this.addEventListener('message', event => {
          if (typeof event.data === 'string' && /^(option name EvalFile|bestmove )/.test(event.data)) window.commands.push(event.data)
        })
      }
      postMessage(value, ...args) {
        if (typeof value === 'string') window.commands.push(value)
        return super.postMessage(value, ...args)
      }
    }
  })
  await play.goto(server.resolvedUrls.local[0])
  await play.locator('.app-shell').waitFor()
  await play.getByTestId('quick-start').click()
  await play.waitForFunction(() => window.commands.some(text => text.startsWith('bestmove ')), null, { timeout: 60000 })
  const commands = await play.evaluate(() => window.commands)
  assert(commands.some(command => command.includes(manifest.fullNet)), JSON.stringify(commands))
  assert(commands.some(command => /^go wtime \d+ btime \d+ winc 2000 binc 2000/.test(command)), JSON.stringify(commands))
  console.log('Maximum used the installed Full engine with real 3+2 clocks.')
  await play.close()
  await click('Remove Full Single')
  await text('Removed.').waitFor()
  await click('Remove Full Multi')
  await text('Removed.').nth(1).waitFor()
  assert.deepEqual(errors, [])
  assert.deepEqual(external, [])
  console.log('Both engines removed. No external requests in local-only mode.')
} finally {
  await browser?.close()
  await server.close()
}
