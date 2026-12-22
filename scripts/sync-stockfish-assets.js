import fs from 'fs'
import { createHash } from 'node:crypto'
import path from 'path'
import { fileURLToPath } from 'url'
import { networkFromWasm } from '../src/engine/engineNetwork.ts'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const repoRoot = path.resolve(__dirname, '..')
const stockfishRoot = path.join(repoRoot, 'node_modules', 'stockfish')
const stockfishBin = path.join(stockfishRoot, 'bin')
const publicEngine = path.join(repoRoot, 'public', 'engine')

// Our own builds of the same version, made by scripts/engine/build.js.
const own = JSON.parse(fs.readFileSync(path.join(__dirname, 'engine', 'builds.json'), 'utf8'))

const packageJson = JSON.parse(fs.readFileSync(path.join(stockfishRoot, 'package.json'), 'utf8'))
const major = packageJson.version.split('.')[0]
// Only the lite builds are self-hosted; the full ones (~100 MB each) load from
// unpkg. src/engine/profiles.ts derives every path from the version recorded
// below, so the names here and there cannot drift apart.
const files = [
  `stockfish-${major}-lite-single.js`,
  `stockfish-${major}-lite-single.wasm`,
  `stockfish-${major}-lite.js`,
  `stockfish-${major}-lite.wasm`,
]

function copyFile(source, destination) {
  if (!fs.existsSync(source)) {
    throw new Error(`Missing Stockfish asset: ${source}`)
  }
  fs.copyFileSync(source, destination)
}

if (own.version !== packageJson.version) {
  throw new Error(`scripts/engine builds Stockfish.js ${own.version}, not ${packageJson.version}. Move its pins and run npm run engine:build first.`)
}
const ownAssets = Object.assign({}, ...Object.values(own.variants).map(variant => variant.files))
for (const [file, expected] of Object.entries(ownAssets)) {
  const bytes = fs.readFileSync(path.join(publicEngine, file))
  if (createHash('sha256').update(bytes).digest('hex') !== expected.sha256) throw new Error(`${file} is not the build scripts/engine/builds.json records.`)
}

fs.mkdirSync(publicEngine, { recursive: true })

// A previous major's binaries would otherwise ship forever alongside the new.
for (const stale of fs.readdirSync(publicEngine)) {
  if (/^stockfish-.*\.(js|wasm)$/.test(stale) && !files.includes(stale) && !ownAssets[stale]) {
    fs.rmSync(path.join(publicEngine, stale))
    console.log(`Removed stale engine asset ${stale}.`)
  }
}

for (const file of files) {
  copyFile(path.join(stockfishBin, file), path.join(publicEngine, file))
}

copyFile(path.join(stockfishRoot, 'Copying.txt'), path.join(publicEngine, 'Copying.txt'))

// The lite builds name their embedded NNUE network in their header comment.
// Recorded so a review can say which network graded it; verify each WASM
// file contains its expected network name before writing the manifest.
const liteHeader = fs.readFileSync(path.join(stockfishBin, `stockfish-${major}-lite-single.js`), 'utf8').slice(0, 4096)
const liteNet = /network_name=(nn-[0-9a-f]+)/.exec(liteHeader)?.[1]

const fullFiles = ['-single.js', '-single.wasm', '.js', '.wasm'].map(ext => `stockfish-${major}${ext}`)
const assets = Object.fromEntries([...files, ...fullFiles].map(file => {
  const bytes = fs.readFileSync(path.join(stockfishBin, file))
  return [file, { size: bytes.length, sha256: createHash('sha256').update(bytes).digest('hex') }]
}))
function network(file) {
  const names = fs.readFileSync(path.join(stockfishBin, file)).toString('latin1').match(/nn-[a-f0-9]{12}\.nnue/g)
  if (!names?.length || new Set(names).size !== 1) throw new Error(`Check embedded NNUE in ${file}`)
  return names[0].split('.')[0]
}
const fullNet = network(fullFiles[1])
if (network(fullFiles[3]) !== fullNet || !liteNet || network(files[1]) !== liteNet || network(files[3]) !== liteNet) {
  throw new Error('Single and threaded networks must agree.')
}

// Where the Full network lies in the published single-threaded engine, so that
// our own Full builds can be handed it (src/engine/engineNetwork.ts). It starts
// twelve bytes before its description, and its name is the start of its
// SHA-256, which is what finds its end.
function locateNetwork(file, name) {
  const wasm = fs.readFileSync(path.join(stockfishBin, file))
  const start = wasm.indexOf('Network trained with') - 12
  const digest = name.slice(3)
  let at = 8
  const number = () => {
    let value = 0
    for (let scale = 1; ; scale *= 128) {
      const byte = wasm[at++]
      value += (byte & 127) * scale
      if (byte < 128) return value
    }
  }
  let address
  let end = 0
  while (at < wasm.length) {
    const section = wasm[at++]
    const next = number() + at
    if (section === 11) {
      for (let left = number(); left > 0; left -= 1) {
        at += 2
        const to = number()
        at += 1
        const length = number()
        if (at <= start && start < at + length) address = to + start - at
        end = Math.max(end, to + length)
        at += length
      }
    }
    at = next
  }
  if (address === undefined) throw new Error(`No network found in ${file}.`)
  const bytes = Buffer.from(networkFromWasm(wasm, address, end - address))
  // Everything after the network is the engine's own data, well under 2 MB.
  let size = bytes.length - 2 ** 21
  const hash = createHash('sha256').update(bytes.subarray(0, size))
  for (; size <= bytes.length; size += 1) {
    const sha256 = hash.copy().digest('hex')
    if (sha256.startsWith(digest)) return { from: file, address, size, sha256 }
    hash.update(bytes.subarray(size, size + 1))
  }
  throw new Error(`The network in ${file} is not ${name}.`)
}

// Track the build actually copied into public/, even if node_modules changes later.
fs.writeFileSync(path.join(repoRoot, 'src', 'engine', 'localStockfishBuild.json'),
  `${JSON.stringify({ version: packageJson.version, liteNet, fullNet, fullNetwork: locateNetwork(fullFiles[1], fullNet), assets: { ...assets, ...ownAssets } }, null, 2)}\n`)
console.log(`Synced Stockfish ${packageJson.version} assets to public/engine.`)
