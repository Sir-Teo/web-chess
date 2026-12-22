// Build Web Chess's own WebAssembly engines from the pinned Stockfish.js
// source, with stockfish.patch applied. Needs git, make, node and Emscripten
// (the version in builds.json) on the PATH. Takes about five minutes.
//
//   npm run engine:build              every variant, into public/engine
//   npm run engine:build -- lite-single-relaxed   only this one
//   npm run engine:build -- --check               build, and compare with builds.json
//
// builds.json records what came out, and the same source gives the same bytes,
// which `--check` proves in CI. tests/engine/ownEngines.test.ts holds their
// readings to the npm package's.
import { execFileSync, spawn } from 'node:child_process'
import { createHash } from 'node:crypto'
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = fileURLToPath(new URL('.', import.meta.url))
const root = resolve(here, '../..')
const pins = JSON.parse(readFileSync(join(here, 'builds.json'), 'utf8'))
const args = process.argv.slice(2)
const check = args.includes('--check')
if (check) args.splice(args.indexOf('--check'), 1)
const wanted = args.length ? args : Object.keys(pins.variants)
for (const name of wanted) if (!pins.variants[name]) throw Error(`Unknown engine ${name}. Choose from ${Object.keys(pins.variants).join(', ')}.`)

const sha256 = bytes => createHash('sha256').update(bytes).digest('hex')
const emcc = execFileSync('emcc', ['--version'], { encoding: 'utf8' }).split('\n')[0]
if (!emcc.includes(` ${pins.emscripten} `)) throw Error(`These builds are made with Emscripten ${pins.emscripten}, not ${emcc}.`)

const work = mkdtempSync(join(tmpdir(), 'web-chess-engine-'))
const out = check ? join(work, 'out') : join(root, 'public/engine')
const git = (...command) => execFileSync('git', command, { cwd: join(work, 'source'), encoding: 'utf8' }).trim()

function run(command, options) {
  return new Promise((done, fail) => {
    const child = spawn(process.execPath, command, { ...options, stdio: ['ignore', 'pipe', 'pipe'] })
    let log = ''
    child.stdout.on('data', data => { log += data })
    child.stderr.on('data', data => { log += data })
    child.on('close', code => code ? fail(Error(log.slice(-4000))) : done())
  })
}

async function build(name) {
  const variant = pins.variants[name]
  const tree = join(work, name)
  cpSync(join(work, 'source'), tree, { recursive: true })
  await run(['build.js', ...variant.args, '--no-split', '--skip-em-check', '--do-not-verify-nets', '--force', '-j2', '--basename=engine'], {
    cwd: tree,
    env: { ...process.env, ...variant.env, CXXFLAGS: variant.relaxed ? '-mrelaxed-simd' : '' },
  })
  const files = {}
  for (const extension of ['js', 'wasm']) {
    const file = `stockfish-${pins.version.split('.')[0]}-${name}.${extension}`
    const bytes = readFileSync(join(tree, 'src', `engine.${extension}`))
    writeFileSync(join(out, file), bytes)
    files[file] = { size: bytes.length, sha256: sha256(bytes) }
  }
  console.log(`Built ${name}: ${Object.values(files).map(file => file.size).join(' + ')} bytes.`)
  return files
}

try {
  mkdirSync(join(work, 'source'))
  mkdirSync(out, { recursive: true })
  git('init', '-q')
  git('fetch', '-q', '--depth=1', process.env.STOCKFISH_JS_REPO ?? pins.repository, pins.commit)
  git('checkout', '-q', '--detach', 'FETCH_HEAD')
  if (git('rev-parse', 'HEAD') !== pins.commit) throw Error('Wrong source revision')
  git('apply', join(here, 'stockfish.patch'))

  // The lite network is embedded; the Full one stays in the package's own file.
  const net = join(work, 'source/src', pins.liteNet.file)
  if (process.env.STOCKFISH_NET_FILE) cpSync(process.env.STOCKFISH_NET_FILE, net)
  else if (!existsSync(net)) {
    const response = await fetch(`https://tests.stockfishchess.org/api/nn/${pins.liteNet.file}`)
    if (!response.ok) throw Error(`The network server answered ${response.status}`)
    writeFileSync(net, Buffer.from(await response.arrayBuffer()))
  }
  if (sha256(readFileSync(net)) !== pins.liteNet.sha256) throw Error('Untrusted weights')
  // Stands in for the Full network, which is loaded at start instead.
  writeFileSync(join(work, 'source/src', pins.fullNet.file), '\0')

  const queue = [...wanted]
  const built = {}
  await Promise.all([0, 1].map(async () => {
    for (let name = queue.shift(); name; name = queue.shift()) built[name] = await build(name)
  }))
  if (check) {
    const changed = Object.entries(built).flatMap(([name, files]) =>
      Object.entries(files).filter(([file, { sha256 }]) => sha256 !== pins.variants[name].files?.[file]?.sha256).map(([file]) => file))
    if (changed.length) throw Error(`Not the bytes builds.json records: ${changed.join(', ')}`)
    console.log('Every engine rebuilt from source, byte for byte.')
  } else {
    for (const [name, files] of Object.entries(built)) pins.variants[name].files = files
    writeFileSync(join(here, 'builds.json'), `${JSON.stringify(pins, null, 2)}\n`)
    console.log('Recorded in builds.json. Run npm run sync:stockfish next.')
  }
} finally {
  rmSync(work, { recursive: true, force: true })
}
