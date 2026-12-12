// Run against the production bundle with CHROMIUM_PATH set for system Chromium.
import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { preview } from 'vite'

const server = await preview({preview:{host:'127.0.0.1',port:4393,open:false}})
const browser = await chromium.launch({executablePath:process.env.CHROMIUM_PATH})
try {
  const phone = {
    viewport: { width: 320, height: 568 }, hasTouch: true, isMobile: true,
    userAgent: 'Android Mobile', serviceWorkers: 'block',
  }
  let page = await browser.newPage(phone)
  page.setDefaultTimeout(12000)
  const errors = []
  page.on('pageerror', e => errors.push(e.message))
  await page.addInitScript(() => {
    localStorage.setItem('webchess:analysis-settings:v1', JSON.stringify({
      workspaceMode:'analysis',analysisExperience:'pro',autoAnalyze:false,engineProfile:'auto'
    }))
  })
  await page.goto(server.resolvedUrls.local[0])
  const tap = name => page.getByRole('button',{name,exact:true}).tap()
  const board = page.locator('.board-area')
  await board.waitFor()
  const rotate = async (width,height) => {
    await page.setViewportSize({width,height})
    await page.waitForFunction(([w,h]) => innerWidth===w && innerHeight===h,[width,height])
    // The panels transition for 220ms on rotation.
    await page.waitForTimeout(400)
  }
  const measure = async () => {
    const layout = await page.evaluate(() => {
      const box = s => document.querySelector(s).getBoundingClientRect()
      const board = box('.board-area')
      const bar = box('.mobile-actions')
      return {
        width: innerWidth, top:board.top, bottom:board.bottom, side:board.width,
        square:Math.abs(board.height - board.width)<1,
        visible: board.top>=box('.top').bottom-1 && board.bottom<=box('.bottom').top+1,
        actions: Array.from(document.querySelectorAll('.mobile-actions button')).filter(b=>{
          const r=b.getBoundingClientRect()
          return r.left>=bar.left-1 && r.right<=bar.right+1 && r.width>=43
        }).length,
        overflow:document.documentElement.scrollWidth-innerWidth
      }
    })
    console.log(layout)
    assert(layout.square && layout.side>=192 && layout.visible)
    assert.equal(layout.overflow,0)
    assert.equal(layout.actions,5)
  }
  for(const [width,height] of [[320,568],[375,667],[390,844],[430,932],[768,1024]]) {
    await rotate(width,height)
    await measure()
    await tap('↓ Tools')
    await tap('Engine Lab')
    await page.locator('.runtime-panel').waitFor()
    await tap('↑ Board')
    await page.waitForFunction(()=>document.querySelector('.main-container').scrollTop<2)
  }
  await page.locator('#chessboard-square-e2').tap()
  await page.locator('#chessboard-square-e4').tap()
  await page.locator('#chessboard-square-e4 [data-piece]').waitFor()
  for(const [width,height] of [[568,320],[640,360],[844,390],[932,430]]) {
    await rotate(width,height)
    await page.locator('.main-container').evaluate(s=>s.scrollTop=s.scrollHeight)
    await page.waitForTimeout(200)
    await measure()
  }
  await rotate(390,844)
  if(await page.getByRole('button',{name:'↑ Board'}).count()) await tap('↑ Board')
  await page.waitForFunction(()=>document.querySelector('.main-container').scrollTop<2)
  await measure()
  await page.locator('#chessboard-square-e4 [data-piece]').waitFor()
  await page.close()

  // Start with fresh storage so the previous analysis cannot restore a game.
  page = await browser.newPage(phone)
  page.setDefaultTimeout(12000)
  page.on('pageerror', e => errors.push(e.message))
  await page.goto(server.resolvedUrls.local[0])
  const start = page.getByTestId('quick-start')
  await start.waitFor()
  await rotate(320, 568)
  const rect = await start.boundingBox()
  const footer = await page.locator('.bottom').boundingBox()
  assert(rect.y + rect.height <= footer.y + 1, 'Quick start must fit without scrolling')
  await start.tap()
  await page.locator('.wc-btn-pause').waitFor()
  for (const [width, height] of [[320, 568], [568, 320], [844, 390], [375, 667]]) {
    await rotate(width, height)
    await measure()
    assert(await page.locator('.wc-speed').evaluate(el => el.scrollWidth <= el.clientWidth + 1))
  }
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
  await server.close()
}
