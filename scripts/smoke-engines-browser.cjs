/** Real Stockfish + board/modal smoke tests. Start Vite first; no UCI fixtures. */
const { chromium, firefox, webkit } = require('playwright')
const fs = require('node:fs')
const path = require('node:path')
const assert = require('node:assert/strict')
const STOCKFISH_VERSION = require('../src/engine/localStockfishBuild.json').version

const base = process.env.SMOKE_URL || 'http://127.0.0.1:4324/web-chess/'
const output = process.env.SMOKE_OUTPUT || '/tmp/web-chess-engine-smoke'
const browsers = { chromium, firefox, webkit }
// "Review Game" until the game's review is complete, then "Re-run review".
const REVIEW_GAME = /^(Review Game|Re-run review)$/
const widths = (process.env.SMOKE_WIDTHS || '1280,375').split(',').map(Number)

/**
 * Waits until the board has stopped resizing after a text-size change.
 *
 * The app re-reads the text size from a ResizeObserver, re-renders on the
 * next frame, and the board then measures its new space: several frames, each
 * as slow as the machine. A fixed 400ms was enough here and not on CI's
 * WebKit, whose screenshot still showed the 1x layout under 2x text. Waits at
 * least that long, then until three readings 100ms apart agree.
 */
async function waitForBoardToSettle(page, { minMs = 400, timeoutMs = 10000 } = {}) {
  const read = () => page.evaluate(() => {
    const board = document.querySelector('.board-surface')?.getBoundingClientRect()
    const main = document.querySelector('.main-container')?.getBoundingClientRect()
    return board && main ? [board.width, board.height, board.bottom - main.bottom].map(Math.round).join(',') : 'missing'
  })
  const started = Date.now()
  let previous = await read(), stable = 0
  while (Date.now() - started < timeoutMs) {
    await page.waitForTimeout(100)
    const now = await read()
    stable = now === previous ? stable + 1 : 0
    previous = now
    if (stable >= 2 && Date.now() - started >= minMs) return
  }
}

/**
 * Where the board sits after a text-size change, and whether it fits: inside
 * its stage sideways, and either above the scroller's bottom or in a stage
 * that scrolls. Self-contained, so it can be sent to the page as source.
 */
function measureBoardFit() {
  const board = document.querySelector('.board-surface').getBoundingClientRect()
  const main = document.querySelector('.main-container').getBoundingClientRect()
  const stage = document.querySelector('.board-stage')
  const stageRect = stage.getBoundingClientRect()
  const stageScrolls = getComputedStyle(stage).overflowY === 'auto' && stage.scrollHeight > stage.clientHeight
  const fits = (board.bottom <= main.bottom + 1 || stageScrolls)
    && board.left >= stageRect.left && board.right <= stageRect.right + 1
    && document.documentElement.scrollWidth <= innerWidth
  const round = rect => [rect.left, rect.top, rect.right, rect.bottom].map(Math.round)
  return { fits, board: round(board), main: round(main), stage: round(stageRect), stageScrolls,
    pageWidth: document.documentElement.scrollWidth, compactChrome: document.querySelector('.app-shell')?.dataset.compactChrome ?? null }
}

/**
 * Whether this page still runs its rendering callbacks: how long an animation
 * frame and a new ResizeObserver's first report take, or null after 1.5s.
 * The app learns of a text-size change through both.
 */
function renderingCallbacks(page) {
  return page.evaluate(() => {
    const timed = start => new Promise(resolve => {
      const begun = performance.now()
      const timer = setTimeout(() => resolve(null), 1500)
      start(() => { clearTimeout(timer); resolve(Math.round(performance.now() - begun)) })
    })
    const probe = document.createElement('span')
    Object.assign(probe.style, { position: 'absolute', width: '1rem', height: '1rem', visibility: 'hidden' })
    document.body.append(probe)
    return Promise.all([
      timed(done => requestAnimationFrame(done)),
      timed(done => new ResizeObserver((_, observer) => { observer.disconnect(); done() }).observe(probe)),
    ]).then(([frame, resize]) => {
      probe.remove()
      return { frame, resize, visibility: document.visibilityState, focused: document.hasFocus() }
    })
  })
}

async function checkNativeConsoleLimits(page) {
  const command = page.getByRole('textbox', { name: 'UCI command', exact: true })
  const submit = async text => { await command.fill(text); await command.press('Enter') }
  const ready = () => page.waitForFunction(() => document.querySelector('.bottom .status')?.textContent === 'ready')
  for (const [text, reason] of [
    ['go btime 100', 'both'],
    ['position startpos moves e2e4 e7e6 e4e6', 'Illegal move'],
    ['position fen 4k3/8/8/8/8/P7/PPPPPPPP/4K3 w - - 0 1', 'eight pawns'],
    ['setoption name EvalFile value alternate.nnue', 'EvalFile is embedded'],
    ['go DEPTH 1', 'lowercase UCI keywords'], ['go depth 0x10', 'whole decimal integer'],
    ['go nodes 0b10', 'whole decimal integer'], ['go depth nope movetime 20', 'whole decimal integer'],
    ['go depth 1 depth 0', 'Enable expert mode'],
    ['go mate 1', 'Enable expert mode for a mate-only search'],
    ['go ponder depth 1', 'Ponder searches are not supported'], ['ponderhit', 'Ponder searches are not supported'],
  ]) {
    await submit(text)
    await page.locator('.error-copy').filter({ hasText: reason }).waitFor()
    assert.equal(await page.evaluate(text => window.__smokeCommands.includes(text), text), false, `${text} reached real Stockfish`)
  }
  const nullCommand = 'go\u0000 depth 1'
  await command.fill(nullCommand)
  const enteredNull = await command.inputValue()
  await command.press('Enter')
  if (enteredNull.includes('\u0000')) {
    await page.locator('.error-copy').filter({ hasText: 'null character' }).waitFor()
    assert.equal(await command.inputValue(), nullCommand)
    assert.equal(await page.evaluate(text => window.__smokeCommands.includes(text), nullCommand), false)
  } else {
    assert.equal(enteredNull, 'go depth 1')
    await page.waitForFunction(() => document.querySelector('[aria-label="UCI command"]')?.value === '')
    await ready()
    assert.match(await page.getByLabel('UCI console output', { exact: true }).textContent(), /bestmove /)
  }
  for (const text of ['go mate 1 depth 2', 'go mate 1 movetime 20']) {
    await submit(text)
    await page.waitForFunction(() => document.querySelector('[aria-label="UCI command"]')?.value === '')
    await ready()
    assert.match(await page.getByLabel('UCI console output', { exact: true }).textContent(), /bestmove /)
  }
  const expert = page.getByRole('checkbox', { name: 'Enable expert engine commands', exact: true })
  await expert.check()
  for (const text of ['go depth 0 depth +0001', 'go perft 0 depth 1']) {
    await submit(text)
    await page.waitForFunction(() => document.querySelector('[aria-label="UCI command"]')?.value === '')
    await ready()
    const output = await page.getByLabel('UCI console output', { exact: true }).textContent()
    assert.match(output, /bestmove /)
    assert.deepEqual([...new Set([...output.matchAll(/\binfo depth (\d+)/g)].map(match => Number(match[1])))], [1])
  }
  // Native root perft treats negative int32 depths like depth one. Keep
  // this distinct from zero, which falls through to an ordinary search.
  for (const text of ['go perft -1', 'go perft -2', 'go perft -2147483648']) {
    await submit(text)
    await page.waitForFunction(() => document.querySelector('[aria-label="UCI command"]')?.value === '')
    await ready()
    const output = await page.getByLabel('UCI console output', { exact: true }).textContent()
    assert.match(output, /Nodes searched: 20(?:\s|$)/)
    assert.doesNotMatch(output, /bestmove |\binfo depth /)
    await submit('isready')
    await page.waitForFunction(() => document.querySelector('[aria-label="UCI command"]')?.value === '')
    assert.match(await page.getByLabel('UCI console output', { exact: true }).textContent(), /readyok/)
  }
  await page.evaluate(() => {
    window.__consoleProbeVisibility = 'visible'
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => window.__consoleProbeVisibility })
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => window.__consoleProbeVisibility === 'hidden' })
  })
  const visibility = value => page.evaluate(value => {
    window.__consoleProbeVisibility = value
    document.dispatchEvent(new Event('visibilitychange'))
  }, value)
  try {
    for (const text of ['go depth 1 depth 0', 'go perft 0', 'go mate 1']) {
      await submit(text)
      await page.waitForFunction(() => document.querySelector('.bottom .status')?.textContent === 'analyzing')
      const searches = await page.evaluate(text => window.__smokeCommands.filter(command => command === text).length, text)
      await visibility('hidden')
      await page.waitForFunction(() => document.querySelector('.bottom .status')?.textContent === 'paused')
      await visibility('visible')
      await page.waitForFunction(({ text, searches }) => window.__smokeCommands.filter(command => command === text).length === searches + 1, { text, searches })
      if (text === 'go perft 0') {
        await submit('StOp')
        await command.fill('isready')
      } else {
        await command.fill('isready')
        await page.getByRole('button', { name: 'Stop engine search', exact: true }).click()
      }
      await ready()
      await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))))
      assert.equal(await command.inputValue(), 'isready', 'completion erased the next console command')
      assert.match(await page.getByLabel('UCI console output', { exact: true }).textContent(), /bestmove /)
      await command.press('Enter')
      await page.waitForFunction(() => document.querySelector('[aria-label="UCI command"]')?.value === '')
      assert.match(await page.getByLabel('UCI console output', { exact: true }).textContent(), /readyok/)
    }
  } finally {
    await page.evaluate(() => {
      delete document.visibilityState
      delete document.hidden
      document.dispatchEvent(new Event('visibilitychange'))
    })
  }
  await expert.uncheck()
}

async function checkNativePerftCancellation(page) {
  const command = page.getByRole('textbox', { name: 'UCI command', exact: true })
  const output = page.getByLabel('UCI console output', { exact: true })
  const expert = page.getByRole('checkbox', { name: 'Enable expert engine commands', exact: true })
  await expert.check()
  await command.fill('position startpos moves e2e4')
  await command.press('Enter')
  await page.waitForFunction(() => document.querySelector('[aria-label="UCI command"]')?.value === '')
  await command.fill('go perft 8')
  await command.press('Enter')
  await page.waitForFunction(() => document.querySelector('.bottom .status')?.textContent === 'analyzing')
  await command.fill('isready')
  await page.getByRole('button', { name: 'Stop engine search', exact: true }).click()
  await page.waitForFunction(() => document.querySelector('.bottom .status')?.textContent === 'unloaded', null, { timeout: 5000 })
  await output.filter({ hasText: '[app] Perft canceled; engine released.' }).waitFor()
  assert.equal(await command.inputValue(), 'isready')
  assert.doesNotMatch(await output.textContent(), /Nodes searched:|bestmove /)
  await page.getByRole('button', { name: 'Load engine', exact: true }).click()
  await page.waitForFunction(() => document.querySelector('.bottom .status')?.textContent === 'ready')
  await command.press('Enter')
  await page.waitForFunction(() => document.querySelector('[aria-label="UCI command"]')?.value === '')
  assert.match(await output.textContent(), /readyok/)
  // A fresh worker resets the prior e2-e4 console position to the start.
  await command.fill('go perft 3')
  await command.press('Enter')
  await output.filter({ hasText: 'Nodes searched: 8902' }).waitFor()
  await page.waitForFunction(() => document.querySelector('.bottom .status')?.textContent === 'ready')
  await expert.uncheck()
}

async function checkNativeSpinOptions(page) {
  const command = page.getByRole('textbox', { name: 'UCI command', exact: true })
  const threads = page.getByRole('spinbutton', { name: 'Threads', exact: true })
  const original = await threads.inputValue()
  const maximum = Number(await threads.getAttribute('max'))
  const submit = async text => { await command.fill(text); await command.press('Enter') }
  const run = async text => {
    await submit(text)
    await page.waitForFunction(() => document.querySelector('[aria-label="UCI command"]')?.value === '')
  }
  for (const value of ['0', String(maximum + 1), '1.5', 'nope']) {
    const text = `setoption name Threads value ${value}`
    await submit(text)
    await page.getByRole('alert').filter({ hasText: `for Threads.` }).waitFor()
    assert.equal(await threads.inputValue(), original)
    assert.equal(await command.inputValue(), text)
    assert.equal(await page.evaluate(text => window.__smokeCommands.includes(text), text), false)
  }
  const valid = Math.min(2, maximum)
  await run(`SETOPTION NAME tHrEaDs VALUE +000${valid}`)
  assert.equal(await threads.inputValue(), String(valid))
  assert.equal(await page.evaluate(value => window.__smokeCommands.includes(`setoption name Threads value ${value}`), valid), true)
  await run('isready')
  await run(`setoption name Threads value ${original}`)
  await run('isready')
  const overhead = page.getByRole('spinbutton', { name: 'Move Overhead', exact: true })
  const originalOverhead = await overhead.inputValue()
  await run('setoption name mOvE    OvErHeAd VALUE -0')
  assert.equal(await overhead.inputValue(), '0')
  await run(`setoption name Move Overhead value ${originalOverhead}`)
  await run('isready')
  assert.match(await page.getByLabel('UCI console output', { exact: true }).textContent(), /readyok/)
}

async function checkNativeOptionWhitespace(page) {
  const command = page.getByRole('textbox', { name: 'UCI command', exact: true })
  const option = page.getByRole('checkbox', { name: 'UCI_Chess960', exact: true })
  const output = page.getByLabel('UCI console output', { exact: true })
  const submit = async text => {
    await command.fill(text); await command.press('Enter')
    await page.waitForFunction(() => document.querySelector('[aria-label="UCI command"]')?.value === ''
      && document.querySelector('.bottom .status')?.textContent === 'ready')
  }
  // Native d exposes the applied option through its FEN castling notation.
  // Checking the checkbox alone would pass even when the worker ignored it.
  for (const [raw, value, castling] of [
    ['setoption\u00a0name\u00a0UCI_Chess960\u00a0value\u00a0true', true, 'HAha'],
    ['SETOPTION\tNAME\tUCI_Chess960\tVALUE\tFaLsE', false, 'KQkq'],
  ]) {
    const before = await page.evaluate(() => window.__smokeCommands.length)
    await submit(raw)
    assert.equal(await option.isChecked(), value)
    assert.equal((await output.textContent()).startsWith(`> ${raw}\n`), true)
    assert.equal((await page.locator('.lab-history-list button').allTextContents()).includes(raw), true)
    assert.equal(await page.evaluate(({ before, value }) => window.__smokeCommands.slice(before).includes(`setoption name UCI_Chess960 value ${value}`), { before, value }), true)
    await submit('position startpos')
    await submit('d')
    const fen = /Fen:\s*([^\n]+)/.exec(await output.textContent())?.[1]
    assert.equal(fen?.split(' ')[2], castling, 'the option control disagrees with native Stockfish')
    if (value) {
      for (const invalid of ['setoption name UCI_Chess960 value yes', 'setoption name UCI_Chess960 value', 'setoption name UCI_Chess960']) {
        const sent = await page.evaluate(() => window.__smokeCommands.length)
        const previousOutput = await output.textContent()
        await command.fill(invalid); await command.press('Enter')
        await page.locator('.error-copy').filter({ hasText: 'Use true or false for UCI_Chess960.' }).waitFor()
        assert.equal(await option.isChecked(), true)
        assert.equal(await command.inputValue(), invalid)
        assert.equal(await output.textContent(), previousOutput)
        assert.equal(await page.evaluate(() => window.__smokeCommands.length), sent)
      }
    }
  }
}

async function main() {
  assert(widths.length > 0 && widths.every(width => Number.isInteger(width) && width >= 320), 'SMOKE_WIDTHS must contain viewport widths of at least 320px')
  fs.mkdirSync(output, { recursive: true })
  const results = []
  for (const name of (process.env.SMOKE_BROWSERS || 'chromium,firefox,webkit').split(',')) {
    let browser
    try {
      assert(browsers[name], `Unknown browser: ${name}`)
      browser = await browsers[name].launch()
      for (const width of widths) {
        const context = await browser.newContext({ viewport: { width, height: 812 },
          hasTouch: width < 500, isMobile: name !== 'firefox' && width < 500,
          ...(width < 500 ? { userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1' } : {}),
        })
        const page = await context.newPage()
        const errors = []
        page.on('pageerror', error => errors.push(error.message))
        let stage = 'boot'
        try {
          await page.addInitScript(() => {
            // Page routing cannot intercept service-worker-owned requests.
            // Keep cloud readings out before the production worker can fetch
            // them, so this smoke measures the real local engine in isolation.
            const nativeFetch = window.fetch.bind(window)
            window.fetch = (input, init) => {
              const url = new URL(input instanceof Request ? input.url : String(input), location.href)
              return url.hostname === 'lichess.org' || url.hostname.endsWith('.lichess.ovh')
                ? Promise.resolve(new Response('{}', { status: 404 })) : nativeFetch(input, init)
            }
            localStorage.setItem('webchess:analysis-settings:v1', JSON.stringify({
              workspaceMode: 'analysis', analysisExperience: 'pro', autoAnalyze: false,
              showAdvancedAnalyze: true, analyzeMode: 'deep', searchDepth: 12,
            }))
            window.__smokeBestmoves = 0
            window.__smokeCommands = []
            const NativeWorker = Worker
            window.Worker = class extends NativeWorker {
              postMessage(data, ...rest) {
                if (typeof data === 'string') window.__smokeCommands.push(data)
                return super.postMessage(data, ...rest)
              }
              constructor(...args) {
                super(...args)
                this.addEventListener('message', event => {
                  if (typeof event.data === 'string' && event.data.startsWith('bestmove ')) window.__smokeBestmoves += 1
                })
              }
            }
          })
          await page.goto(base, { waitUntil: 'domcontentloaded' })
          const renderingAtBoot = await renderingCallbacks(page)
          await page.getByRole('button', { name: 'Analyze position', exact: true }).click()
          await page.waitForFunction(() => window.__smokeBestmoves >= 1)
          // The Worker event precedes React's committed position snapshot.
          // Capture the completed depth, not a still-painted shallower score.
          await page.locator('.coach-grid > div').filter({ hasText: 'Position depth' }).getByText('D12', { exact: true }).waitFor()
          const position = page.locator('.coach-grid > div').first().locator('strong')
          const before = await position.innerText()
          assert.match(before, /^[+-]?\d/)
          const source = await page.getByTestId('position-engine-source').innerText()
          assert.match(source, new RegExp(`Stockfish ${STOCKFISH_VERSION.split('.')[0]}.*build ${STOCKFISH_VERSION.replace(/\./g, '\\.')}`))

          stage = 'restricted search'
          await page.getByRole('button', { name: 'Open settings', exact: true }).click()
          await page.locator('.advanced-settings > summary').filter({ hasText: 'Advanced engine options' }).click()
          await page.getByLabel('Candidate moves', { exact: true }).fill('f3')
          await page.keyboard.press('Escape')
          await page.getByRole('button', { name: 'Analyze position', exact: true }).click()
          await page.waitForFunction(() => window.__smokeBestmoves >= 2)
          assert.equal(await position.innerText(), before)
          assert.equal(await page.getByTestId('candidate-search-notice').isVisible(), true)
          assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false)
          await page.locator('.coach-card').screenshot({ path: path.join(output, `${name}-${width}-coach.png`) })

          stage = 'modal focus and board input'
          await page.getByRole('button', { name: 'Open the Commands palette', exact: true }).click()
          const search = page.getByRole('dialog').getByRole('combobox', { name: 'Search commands' })
          await search.waitFor()
          await page.keyboard.press('f')
          assert.equal(await search.inputValue(), 'f')
          await page.keyboard.press('Escape')
          await page.locator('#chessboard-square-e2').click()
          await page.locator('#chessboard-square-e4').click()
          await page.getByRole('button', { name: /^e4, White pawn(?:,|$)/ }).waitFor()
          assert.equal(await page.locator('[id^="chessboard-square-"]').count(), 64)

          stage = 'shared engine options'
          await page.getByRole('button', { name: 'Engine Lab', exact: true }).click()
          const command = page.getByRole('textbox', { name: 'UCI command', exact: true })
          for (const value of ['96', '64']) {
            const sentBefore = await page.evaluate(() => window.__smokeCommands.length)
            await command.fill(`setoption name Hash value ${value}`)
            await command.press('Enter')
            await page.waitForFunction(({ value, sentBefore }) => {
              const field = document.querySelector('input[aria-label="Hash"]')
              return field?.value === value && window.__smokeCommands.slice(sentBefore).includes(`setoption name Hash value ${value}`)
                && JSON.parse(localStorage.getItem('webchess:analysis-settings:v1')).hashMb === Number(value)
                && document.querySelector('[aria-label="UCI command"]')?.value === ''
            }, { value, sentBefore })
          }

          stage = 'native console limit parsing'
          await checkNativeConsoleLimits(page)
          stage = 'native perft cancellation'
          await checkNativePerftCancellation(page)
          stage = 'native spin option validation'
          await checkNativeSpinOptions(page)
          stage = 'native option protocol whitespace'
          await checkNativeOptionWhitespace(page)

          stage = 'game review and export'
          await page.getByRole('button', { name: 'Review', exact: true }).click()
          await page.getByRole('button', { name: REVIEW_GAME }).click()
          await page.getByRole('button', { name: REVIEW_GAME }).waitFor()
          assert.match(await page.getByTestId('review-run-summary').innerText(), /Completed review/)
          await page.getByRole('button', { name: 'Open settings', exact: true }).click()
          const depth = page.getByRole('slider', { name: 'Search depth', exact: true })
          await depth.focus()
          await depth.press('Home')
          assert.equal(await depth.inputValue(), '6')
          await page.keyboard.press('Escape')
          await page.getByRole('button', { name: 'Fresh review', exact: true }).click()
          await page.getByRole('button', { name: REVIEW_GAME }).waitFor()
          assert.match(await page.getByTestId('review-run-summary').innerText(), /Completed review.*Target depth 6.*0 positions reused/)
          const download = page.waitForEvent('download')
          await page.getByRole('button', { name: 'Export review', exact: true }).click()
          const pgn = fs.readFileSync(await (await download).path(), 'utf8')
          assert.equal([...pgn.matchAll(/\[%eval /g)].length, 2)
          assert.ok(pgn.includes('[WebChessReviewStatus "complete"]'))
          assert.ok(pgn.includes('[WebChessReviewDepth "6"]'))
          await page.getByTestId('review-depth-guidance').waitFor()
          stage = 'saved review and comparison'
          const reviewSource = await page.getByTestId('review-engine-source').innerText()
          await page.getByRole('button', { name: 'Save review', exact: true }).click()
          await page.getByText('Review saved on this device.', { exact: false }).waitFor()
          await page.getByRole('button', { name: 'Use saved review', exact: true }).click()
          await page.getByText('Saved review opened.', { exact: false }).waitFor()
          assert.equal(await page.getByTestId('review-engine-source').innerText(), reviewSource)
          await page.getByRole('button', { name: 'Compare with open review', exact: true }).click()
          await page.getByTestId('review-comparison-summary').waitFor()
          assert.match(await page.getByTestId('review-comparison-summary').innerText(), /2\/2 positions.*0 score changes/s)
          await page.getByRole('button', { name: 'Close comparison', exact: true }).click()
          stage = 'full saved-review backup'
          const backupDownload = page.waitForEvent('download')
          await page.getByRole('button', { name: 'Export review backup', exact: true }).click()
          const backup = JSON.parse(fs.readFileSync(await (await backupDownload).path(), 'utf8'))
          assert.equal(backup.format, 'web-chess-review-backup')
          assert.equal(backup.reviews.length, 1)
          assert.equal(backup.reviews[0].evaluations.length, 2)
          assert.equal(backup.reviews[0].settings.depth, 6)
          assert.ok(backup.reviews[0].finishedAt >= backup.reviews[0].startedAt)
          await page.getByRole('button', { name: 'Delete saved review', exact: true }).click()
          await page.getByRole('button', { name: /^Confirm delete: / }).click()
          await page.waitForFunction(() => document.querySelectorAll('#saved-review-choice option').length === 0)
          await page.getByLabel('Review backup file', { exact: true }).setInputFiles({ name: 'review-backup.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(backup)) })
          await page.getByText('Imported 1 review; 0 identical reviews skipped.', { exact: true }).waitFor()
          await page.getByRole('button', { name: 'Use saved review', exact: true }).click()
          await page.getByText('Saved review opened.', { exact: false }).waitFor()
          assert.equal(await page.getByTestId('review-engine-source').innerText(), reviewSource)
          const restoredDownload = page.waitForEvent('download')
          await page.getByRole('button', { name: 'Export review backup', exact: true }).click()
          const restoredBackup = JSON.parse(fs.readFileSync(await (await restoredDownload).path(), 'utf8'))
          assert.deepEqual(restoredBackup.reviews, backup.reviews)
          stage = 'deepen a shallow report'
          await page.getByRole('button', { name: 'Deepen review', exact: true }).click()
          await page.getByRole('button', { name: REVIEW_GAME }).waitFor()
          assert.match(await page.getByTestId('review-run-summary').innerText(), /Completed review.*Target depth 10/)
          assert.equal(await page.getByTestId('review-depth-guidance').count(), 0)
          stage = 'graph explanation'
          const guide = page.locator('.graph-estimate-guide')
          await guide.locator('summary').focus()
          await page.keyboard.press('Enter')
          assert.notEqual(await guide.getAttribute('open'), null)
          assert.match(await guide.innerText(), /win as one point and a draw as half a point/)
          assert.match(await guide.innerText(), /score-based estimate otherwise/)
          assert.match(await guide.innerText(), /strong engines/)
          assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false)
          await page.keyboard.press('Enter')
          assert.equal(await guide.getAttribute('open'), null)
          stage = 'enlarged text and reading space'
          const toTop = () => page.evaluate(() => {
            document.querySelector('.main-container').scrollTop = 0
            document.querySelector('.right .panel-inner').scrollTop = 0
          })
          await page.evaluate(() => { document.documentElement.style.fontSize = '32px' })
          await toTop()
          // A board that has not started to resize is as still as one that
          // has finished, so waiting for stillness alone is not enough: on
          // CI's WebKit, running the dev server, the board was still at its
          // 1x size 0.7s after the text grew. Wait for it to fit, up to 15s,
          // then for it to stop moving, and judge it after that.
          await page.waitForFunction(`(${measureBoardFit})().fits`, null, { timeout: 15000 }).catch(() => {})
          await waitForBoardToSettle(page)
          await toTop()
          const boardFit = await page.evaluate(measureBoardFit)
          if (!boardFit.fits) {
            // CI's WebKit kept the 1x layout under 2x text, which no local
            // run reproduces. If that lasts 15s, record why: whether the page
            // runs rendering callbacks at all, and whether a window blur --
            // which clears the app's record of held pointers -- lets it catch
            // up.
            boardFit.renderingAtBoot = renderingAtBoot
            boardFit.renderingNow = await renderingCallbacks(page)
            await page.evaluate(() => window.dispatchEvent(new Event('blur')))
            await waitForBoardToSettle(page)
            boardFit.boardAfterBlur = await page.evaluate(() => {
              const board = document.querySelector('.board-surface').getBoundingClientRect()
              return [board.left, board.top, board.right, board.bottom].map(Math.round)
            })
          }
          const [boardWidth, boardHeight] = await page.locator('.board-grid').first().evaluate(el => [el.offsetWidth, el.offsetHeight])
          assert(Math.abs(boardWidth - boardHeight) <= 1, `the narrowed board is not square: ${boardWidth} by ${boardHeight}`)
          assert.equal(boardFit.fits, true, `text-only enlargement clips the board without a way to reach it: ${JSON.stringify(boardFit)}`)
          // Opening labels can make the minimum-size board taller than its
          // stage even with compact toolbars. Keyboard focus must reveal both
          // ends completely, including a piece that was already partly visible.
          for (const square of ['a8', 'h1']) {
            const target = page.locator(`[data-square="${square}"] [role="button"]`)
            await target.focus()
            const visible = await target.evaluate(el => {
              const r = el.getBoundingClientRect(), main = document.querySelector('.main-container').getBoundingClientRect()
              return { top: r.top, bottom: r.bottom, mainTop: main.top, mainBottom: main.bottom,
                hit: el.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)) }
            })
            assert(visible.top >= visible.mainTop && visible.bottom <= visible.mainBottom + 1 && visible.hit,
              `enlarged board square ${square} cannot be reached: ${JSON.stringify(visible)}`)
          }
          await page.getByRole('button', { name: REVIEW_GAME }).focus()
          const focusFits = await page.getByRole('button', { name: REVIEW_GAME }).evaluate(el => {
            const rect = el.getBoundingClientRect(), main = document.querySelector('.main-container').getBoundingClientRect()
            const header = document.querySelector('.analysis-header')
            return rect.top >= main.top && rect.bottom <= main.bottom + 1 && getComputedStyle(header).position !== 'sticky'
          })
          assert.equal(focusFits, true, 'enlarged header obscures the focused review control')
          await page.screenshot({ path: path.join(output, `${name}-${width}-large-text.png`) })
          stage = 'repetition review with real Stockfish'
          await page.evaluate(() => { document.documentElement.style.fontSize = '' })
          await page.getByRole('button', { name: 'Open PGN and FEN dialog', exact: true }).click()
          await page.locator('.dialog-section textarea').first().fill('1. Nf3 Nf6 2. Ng1 Ng8 3. Nf3 Nf6 4. Ng1 Ng8 1/2-1/2')
          await page.getByRole('button', { name: 'Import & Analyze', exact: true }).click()
          await page.getByRole('button', { name: 'Review', exact: true }).click()
          // Every review search also carries a time cap (`go depth 10 movetime …`).
          const depthTenSearches = () => page.evaluate(() => window.__smokeCommands.filter(command => /^go depth 10(\s|$)/.test(command)).length)
          const repetitionBefore = await depthTenSearches()
          await page.getByRole('button', { name: 'Fresh review', exact: true }).click()
          await page.getByTestId('review-run-summary').filter({ hasText: 'Completed review' }).waitFor()
          assert.equal(await depthTenSearches() - repetitionBefore, 8, 'known repetition consumed an engine search')
          assert.equal(await page.locator('.eval-bar-label').innerText(), '½-½')
          await page.getByRole('button', { name: 'Save review', exact: true }).click()
          await page.getByText('Review saved on this device.', { exact: false }).waitFor()
          const repetitionId = await page.getByLabel('Choose a saved review').inputValue()
          await page.getByRole('button', { name: 'Use saved review', exact: true }).click()
          await page.getByText('Saved review opened.', { exact: false }).waitFor()
          assert.match(await page.locator('.saved-review-description').innerText(), /8\/8 positions/)
          const repetitionDownload = page.waitForEvent('download')
          await page.getByRole('button', { name: 'Export review backup', exact: true }).click()
          const repetitionBackup = JSON.parse(fs.readFileSync(await (await repetitionDownload).path(), 'utf8'))
          const repetitionRun = repetitionBackup.reviews.find(run => run.id === repetitionId)
          assert.equal(repetitionRun.total, 8)
          assert.equal(repetitionRun.evaluations.length, 8)
          assert.equal(repetitionRun.settings.depth, 10)
          const rerunBefore = await depthTenSearches()
          await page.getByRole('button', { name: REVIEW_GAME }).click()
          await page.getByTestId('review-run-summary').filter({ hasText: '8 positions reused' }).waitFor()
          assert.equal(await depthTenSearches(), rerunBefore, 'reopening lost reusable real-engine readings')
          assert.deepEqual(errors, [])
          results.push({ browser: name, width, status: 'passed', source, positionScore: before,
            isolated: await page.evaluate(() => crossOriginIsolated), checks: ['real UCI search', 'restricted score isolation', 'producer identity', 'responsive layout', 'modal editing', 'e2-e4', 'shared console options', 'native console limits and next command drafts: rejected syntax, duplicate limits, zero-perft depth-1, negative perft int32 depths and readiness recovery, pause/resume, preserved and submitted drafts', 'perft 8 cancellation releases worker, preserves draft and reloads a reset console position', 'native spin validation and canonical option updates with readiness acknowledgements', 'Unicode option prefixes, original echo/history and native castling state', 'game review', 'fresh depth-6 review', 'shallow review PGN download', 'deepen review', 'save and reopen review', 'same-report comparison', 'full saved-review backup and restore', 'keyboard chart explanation', '200% text without window resize', 'enlarged panel keyboard focus', 'repetition review: eight depth-10 searches, save, reopen, backup and reuse'] })
        } catch (error) {
          const diagnostics = await page.evaluate(() => ({
            commands: window.__smokeCommands?.slice(-80),
            bestmoves: window.__smokeBestmoves,
            review: document.querySelector('[data-testid="review-run-summary"]')?.textContent,
            reviewControls: [...document.querySelectorAll('button')]
              .filter(button => /^(Fresh review|Review Game|Re-run review|Stop review)/.test(button.textContent.trim()))
              .map(button => ({ text: button.textContent.trim(), disabled: button.disabled })),
            notices: [...document.querySelectorAll('[role="alert"], [role="status"]')]
              .map(node => node.textContent.trim().slice(0, 250)).filter(Boolean).slice(-8),
          })).catch(() => null)
          results.push({ browser: name, width, status: 'failed', stage, error: String(error), pageErrors: errors, diagnostics })
          await page.screenshot({ path: path.join(output, `${name}-${width}-failure.png`) }).catch(() => {})
          process.exitCode = 1
        } finally { await context.close() }
        console.log(JSON.stringify(results.at(-1)))
      }
    } catch (error) {
      results.push({ browser: name, status: 'failed', stage: 'launch', error: String(error) })
      console.log(JSON.stringify(results.at(-1)))
      process.exitCode = 1
    } finally { await browser?.close() }
  }
  fs.writeFileSync(path.join(output, 'results.json'), JSON.stringify({ base, results }, null, 2) + '\n')
}

main().catch(error => { console.error(error); process.exitCode = 1 })
