// Run after npm run build. No account, remote engine or saved game required.
import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { preview } from 'vite'

const server = await preview({preview:{host:'127.0.0.1',port:4394,open:false}})
const browser = await chromium.launch({executablePath:process.env.CHROMIUM_PATH})
try {
  for (const width of [1440,390,320]) {
    const touch = width < 600
    const page = await browser.newPage({viewport:{width,height:880},hasTouch:touch,isMobile:touch,
      colorScheme:width===390?'dark':'light', serviceWorkers:'block'})
    page.setDefaultTimeout(30000)
    const errors=[]
    page.on('pageerror',e=>errors.push(e.message))
    await page.addInitScript(phone=>{
      Object.defineProperties(navigator,{hardwareConcurrency:{value:phone?4:6}, deviceMemory:{value:phone?2:8}})
      localStorage.setItem('webchess:analysis-settings:v1',JSON.stringify({workspaceMode:'analysis',
        analysisExperience:'pro',autoAnalyze:false,engineProfile:'auto'}))
      window.sent=[]
      const post=Worker.prototype.postMessage
      Worker.prototype.postMessage=function(...args){
        if(typeof args[0]==='string') window.sent.push(args[0])
        return post.apply(this,args)
      }
    },touch)
    const button = name => page.getByRole('button',{name,exact:true})
    const activate = node => touch ? node.tap() : node.click()
    const tool = name => activate(page.getByText(name,{exact:true}))
    const checkFit = async () => {
      const overflow = await page.evaluate(()=>[document.documentElement,...document.querySelectorAll('.runtime-panel,.lab-tools,.lab-support,.variant-board')].filter(n=>n.scrollWidth>n.clientWidth+1).map(n=>n.className||n.tagName))
      assert.deepEqual(overflow,[])
    }
    await page.goto(server.resolvedUrls.local[0])
    await activate(button('Engine Lab'))
    await page.waitForSelector('.runtime-panel button:enabled')
    if(!touch){
      for (const [label,values] of [['Low power',[1,16,1]],['Device defaults',[4,64,2]]]){
        await page.evaluate(()=>window.sent=[])
        await activate(button(label))
        await page.waitForFunction(v=>['Threads','Hash','MultiPV'].every((n,i)=>window.sent.includes('setoption name '+n+' value '+v[i])),values)
        await page.waitForFunction(name=>document.querySelector('.runtime-presets [aria-pressed=true]')?.textContent===name,label)
        console.log(label,'applied',values)
      }
    } else await page.getByText(/Low power · Recommended/).waitFor()
    await checkFit()
    await tool('Offline engines and networks')
    await button('Install Full Single').waitFor()
    await checkFit()
    await tool('Offline engines and networks')
    await tool('Device benchmark')
    await activate(button('Run device benchmark'))
    await page.locator('.bench-results').waitFor()
    assert.equal(await page.locator('.bench-track').count(),3)
    await checkFit()
    await tool('Chess960 board')
    const square = name => page.locator('.variant-board [data-square="' + name + '"]')
    await activate(square('e2'))
    await page.waitForFunction(() => getComputedStyle(document.querySelector('.variant-board [data-square="e4"] > div:last-child')).backgroundImage.includes('gradient'))
    await activate(square('e4'))
    await page.locator('.variant-board').getByText(/Black to move/).waitFor()
    await checkFit()
    await activate(button('Release engine'))
    await activate(button('Load engine'))
    await page.waitForSelector('.runtime-panel button:enabled')
    assert.deepEqual(errors,[])
    console.log(width,'benchmark, engine storage, Chess960, layout and reload passed')
    await page.close()
  }
} finally {
  await browser.close()
  await server.close()
}
