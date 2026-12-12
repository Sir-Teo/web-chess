// Report drift without trusting or automatically promoting new code.
import { execFileSync } from 'node:child_process'
import builds from './builds.json' with { type: 'json' }
const remote = 'https://github.com/official-stockfish/Stockfish.git'
const refs = execFileSync('git',['ls-remote',remote,'HEAD','refs/tags/sf_*'],{encoding:'utf8'})
  .trim().split('\n').map(row=>row.split(/\s+/))
const latest = refs.map(row=>row[1].replace('refs/tags/','')).filter(tag=>/^sf_\d+(?:\.\d+)*$/.test(tag))
  .sort((a,b)=>a.localeCompare(b,'en',{numeric:true})).at(-1)
const head = refs.find(row=>row[1]==='HEAD')?.[0]
if (!head || !latest) throw Error('Unable to identify upstream revisions')
console.log('Stable',latest,'development',head)
if (latest!==builds.release.tag || head!==builds.dev.commit) {
  console.log('::warning::Stockfish has moved. Review the source and NNUE, then run both native and browser checks before changing scripts/native/builds.json.')
  console.log('https://github.com/official-stockfish/Stockfish/compare/'+builds.dev.commit+'...'+head)
  if (process.argv.includes('--strict')) process.exitCode = 1
}
