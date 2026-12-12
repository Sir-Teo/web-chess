import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { launch } from './server.js'
import { configuration } from './runtime.js'

// Exercise the product entry points, including a persisted browser profile.
// A local launcher must override that preference for every new engine.
const config = configuration()
const app = await launch(config,0)
let browser
try {
  browser = await chromium.launch({executablePath:process.env.CHROMIUM_PATH || undefined})
  const requests = [], errors = []
  async function open(settings) {
    const page=await browser.newPage()
    page.on('pageerror', error=>errors.push(error.message))
    page.on('request', request=>{
      if(request.url().startsWith('https:') || /\.wasm/.test(request.url())) requests.push(request.url())
    })
    page.setDefaultTimeout(30000)
    await page.addInitScript(settings=>{
      localStorage.setItem('webchess:analysis-settings:v1',JSON.stringify(settings))
      localStorage.setItem('webchess:engine-preferences:v1','ponder')
      window.commands = []
      window.Worker = class extends Worker {
        constructor(...args) {
          super(...args)
          this.addEventListener('message',event=>{
            if (typeof event.data === 'string' && /^(bestmove |id name |info string Native|__BOOT_ERROR__)/.test(event.data)) window.commands.push(event.data)
          })
        }
        postMessage(value,...args) {
          if(typeof value === 'string') window.commands.push(value)
          return super.postMessage(value,...args)
        }
      }
    },settings)
    await page.goto(app.url)
    await page.locator('.app-shell').waitFor()
    return page
  }
  const page = await open({workspaceMode:'analysis',analysisExperience:'pro',autoAnalyze:false,analyzeMode:'deep',searchDepth:12,multiPv:1,engineProfile:'lite-single-local'})
  const click = name => page.getByRole('button',{name,exact:true}).click()
  await click('Analyze position')
  await page.getByTestId('position-engine-source').filter({hasText:'Native'}).waitFor()
  for(const square of ['f2','f3','e7','e5','g2','g4']) await page.locator('#chessboard-square-'+square).click()
  await click('Review')
  await click('Review Game')
  await page.getByTestId('review-run-summary').filter({hasText:/Completed review/}).waitFor()
  await page.getByText('Verify grades and inspect searches',{exact:true}).click()
  const download=page.waitForEvent('download')
  await click('Download search data')
  const data=JSON.parse(readFileSync(await (await download).path(),'utf8'))
  assert.equal(data.readings.length,4)
  assert.equal(data.manifest.binary,config.meta.binary)
  assert.equal(data.manifest.network,config.meta.network)
  assert.equal(data.settings.engine.version,config.meta.version)
  assert(!JSON.stringify(data).includes('nonce'))
  for(const r of data.readings){
    assert.equal(r.engine.profile,'native')
    assert.equal(r.network,'nn-'+config.meta.network.slice(0,12))
    assert.equal(r.threads,1)
    assert.equal(r.multiPv,1)
    assert(r.positionCommand.startsWith('position fen '))
  }
  await click('Check all with native Stockfish')
  await page.getByText(/Original grades and deck unchanged/).first().waitFor()
  console.log('Native analysis, four-position review, provenance export and full recheck passed')
  await page.close()

  const play=await open({workspaceMode:'play',lastDifficulty:8,lastSideChoice:'black',timeControlId:'3+2'})
  const fresh=play.getByRole('button',{name:/start fresh/i})
  if (await fresh.count()) await fresh.first().click()
  await play.getByTestId('quick-start').click()
  await play.waitForFunction(()=>window.commands.some(c=>c.startsWith('bestmove ')),null,{timeout:60000})
  const commands=await play.evaluate(()=>window.commands)
  console.log('Native Maximum',commands.filter(c=>/^(id name|setoption name (Threads|Ponder|MultiPV)|@play |bestmove)/.test(c)))
  assert(commands.includes('id name '+config.meta.name))
  assert(commands.some(c=>/^@play .*go wtime \d+ btime \d+ winc 2000 binc 2000/.test(c)))
  assert(commands.includes('setoption name Threads value '+config.meta.threads))
  assert(commands.includes('setoption name Ponder value true'))
  assert(!commands.some(c=>c.startsWith('__BOOT_ERROR__')))
  const best=commands.find(c=>c.startsWith('bestmove ')).split(' ')
  if (best[2]==='ponder') {
    await play.waitForSelector('#chessboard-square-'+best[3].slice(0,2))
    for (const square of [best[3].slice(0,2),best[3].slice(2,4)]) await play.locator('#chessboard-square-'+square).click()
    await play.waitForFunction(()=>window.commands.some(c=>c.includes('Native ponder hit')),null,{timeout:20000})
    console.log('Ponder hit after predicted human reply',best[3])
  }
  await play.close()
  assert.deepEqual(errors,[])
  assert.deepEqual(requests,[])
  console.log('Local only. No external requests or WASM used.')
} catch (e) {
  for (const ctx of browser?.contexts() ?? []) for (const p of ctx.pages()) {
    console.error((await p.locator('body').innerText()).slice(-900),await p.evaluate(()=>window.commands?.slice(-15)))
  }
  throw e
} finally {
  await browser?.close()
  await app.close()
}
