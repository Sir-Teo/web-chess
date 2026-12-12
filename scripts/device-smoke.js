import { preview } from 'vite'
import { chromium } from 'playwright'
import assert from 'node:assert/strict'
const server = await preview({preview:{port:0,host:'127.0.0.1'}})
const browser = await chromium.launch({ executablePath:process.env.CHROMIUM_PATH })
try {
  for (const [name,width,height,cores,memory,touch,rate] of [
    ['phone',360,800,4,2,true,4], ['tablet',820,1180,8,8,true,2],
    ['small laptop',1280,720,2,4,false,2], ['laptop',1440,900,8,8,false,1],
  ]) {
    const page = await browser.newPage({viewport:{width,height},hasTouch:touch,isMobile:touch,
      userAgent: touch ? (width===360 ? 'Android Mobile' : 'Macintosh AppleWebKit/605.1.15') : undefined,
      serviceWorkers:'block'})
    const session=await page.context().newCDPSession(page)
    await session.send('Emulation.setCPUThrottlingRate',{rate})
    const errors=[]
    page.on('pageerror',e=>errors.push(e.message))
    await page.addInitScript(({cores,memory,touch})=>{
      Object.defineProperties(navigator,{hardwareConcurrency:{value:cores},deviceMemory:{value:memory},maxTouchPoints:{value:touch?5:0}})
      localStorage.setItem('webchess:analysis-settings:v1',JSON.stringify({workspaceMode:'analysis',analysisExperience:'pro',autoAnalyze:true,searchDepth:10,engineProfile:'auto'}))
      window.commands=[]
      window.Worker=class extends Worker {
        constructor(...args) {
          super(...args)
          this.addEventListener('message',e=>{
            if(String(e.data).startsWith('bestmove ')) window.result=[e.data,Math.round(performance.now())]
          })
        }
        postMessage(value,...rest) {
          if(typeof value==='string') window.commands.push(value)
          super.postMessage(value,...rest)
        }
      }
    },{cores,memory,touch})
    await page.goto('http://127.0.0.1:'+server.httpServer.address().port+'/web-chess/')
    await page.waitForFunction(()=>window.result).catch(async e=>{console.log(errors,await page.evaluate(()=>window.commands.slice(-10))); throw e})
    const reading=await page.evaluate(()=>({result:window.result,options:window.commands.filter(x=>/Threads|Hash|MultiPV/.test(x)),overflow:document.documentElement.scrollWidth-innerWidth}))
    console.log(name,JSON.stringify(reading))
    assert.deepEqual(errors,[])
    assert.equal(reading.overflow,0)
    const expectedHash = touch ? 16 : memory <= 4 ? 32 : 64
    assert(reading.options.includes('setoption name Hash value '+expectedHash))
    assert(reading.options.includes('setoption name MultiPV value '+(expectedHash===64 ? 2 : 1)))
    if (expectedHash < 64) assert(!reading.options.some(s=>/Threads value [2-9]/.test(s)))
    await page.close()
  }
} finally {
  await browser.close()
  await server.close()
}
