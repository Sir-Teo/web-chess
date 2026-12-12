// Standard Syzygy. File sizes and BLAKE2b-512 values are pinned from
// https://tablebase.lichess.ovh/tables/standard/{bytes.tsv,b2}.
import { createHash } from 'node:crypto'
import { createReadStream, readFileSync, mkdirSync, statfsSync, statSync, renameSync, rmSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
const run = promisify(execFile)
const dir = resolve(process.env.STOCKFISH_TABLE_DIR || '.native/extra')
const args = process.argv.slice(2)
const packs = new Set('KRRvKRR KBNvKBN KRNvKRN KRBvKRB KQQvKQQ KRRRvKR KRRRRvK KRRRRRvK KRRRRvKR KQQQQvK KQQQQQvK KQQQvKN KQQQQvKN'.split(' '))
const all = args.includes('--seven') ? 7 : args.includes('--six') ? 6 : 5
const catalog = readFileSync(new URL('syzygy.tsv',import.meta.url),'utf8').trim().split('\n').map(row=>{
  const [file,bytes,hash]=row.split('\t')
  const [material,ext]=file.split('.')
  const [a,b]=material.split('v')
  const count=a.length+b.length
  const kind=ext==='rtbw'?'wdl':'dtz'
  const folder=count===7 ? '7/'+a.length+'v'+b.length+'_'+(material.includes('P')?'pawnful':'pawnless') : (count===6?'6-':'3-4-5-')+kind
  return {file,bytes:Number(bytes),hash,material,count,url:'https://tablebase.lichess.ovh/tables/standard/'+folder+'/'+file}
})
for (const flag of args) if (!['--seven','--six','--five','--check','--plan'].includes(flag)) throw Error('Unknown option '+flag)
const plan=catalog.filter(t=>t.count<=all || (!args.includes('--five') && all===5 && packs.has(t.material)))
mkdirSync(dir,{recursive:true})
const space=statfsSync(dir)
const missing=plan.reduce((n,t)=>n+(statSync(join(dir,t.file),{throwIfNoEntry:false})?.size===t.bytes?0:t.bytes),0)
console.log(plan.length/2,'additional pairs,',missing,'bytes missing in',dir)
if (args.includes('--plan')) process.exit(0)
if (!args.includes("--check") && missing && missing+512*1024**2>space.bavail*space.bsize) throw Error('Insufficient disk space. Set STOCKFISH_TABLE_DIR to a larger volume.')
async function valid(file,entry) {
  if (statSync(file,{throwIfNoEntry:false})?.size!==entry.bytes) return false
  const h=createHash('blake2b512')
  for await (const chunk of createReadStream(file)) h.update(chunk)
  return h.digest('hex')===entry.hash
}
const failed=[]
async function worker(){
  while(plan.length){
    const entry=plan.shift()
    const dest=join(dir,entry.file)
    const temp=dest+'.'+process.pid+'.part'
    try {
      if(await valid(dest,entry)) continue
      if(args.includes('--check')) throw Error('File missing or damaged')
      await run('curl',['--proto','=https','--proto-redir','=https','-fsSL','--retry','3','--connect-timeout','20','--speed-limit','1024','--speed-time','90',entry.url,'-o',temp])
      if(!await valid(temp,entry)) throw Error('Checksum mismatch')
      renameSync(temp,dest)
    } catch(e) {
      failed.push(entry.file)
      console.error(entry.file,e.message)
    } finally { rmSync(temp,{force:true}) }
  }
}
await Promise.all(Array.from({length:4},worker))
if(failed.length) throw Error('Failed to verify '+failed.length+' files. Repeat to retry.')
console.log('All requested files verified. Restart the launcher to load the new tables.')
