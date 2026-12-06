import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const repoRoot = path.resolve(__dirname, '..')
const stockfishRoot = path.join(repoRoot, 'node_modules', 'stockfish')
const stockfishBin = path.join(stockfishRoot, 'bin')
const publicEngine = path.join(repoRoot, 'public', 'engine')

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

fs.mkdirSync(publicEngine, { recursive: true })

// A previous major's binaries would otherwise ship forever alongside the new.
for (const stale of fs.readdirSync(publicEngine)) {
  if (/^stockfish-.*\.(js|wasm)$/.test(stale) && !files.includes(stale)) {
    fs.rmSync(path.join(publicEngine, stale))
    console.log(`Removed stale engine asset ${stale}.`)
  }
}

for (const file of files) {
  copyFile(path.join(stockfishBin, file), path.join(publicEngine, file))
}

copyFile(path.join(stockfishRoot, 'Copying.txt'), path.join(publicEngine, 'Copying.txt'))

// The lite builds name their embedded NNUE network in their header comment.
// Recorded so a review can say which network graded it; the full builds load
// theirs at run time and do not say, so nothing is claimed for them.
const liteHeader = fs.readFileSync(path.join(stockfishBin, `stockfish-${major}-lite-single.js`), 'utf8').slice(0, 4096)
const liteNet = /network_name=(nn-[0-9a-f]+)/.exec(liteHeader)?.[1]

// Track the build actually copied into public/, even if node_modules changes later.
fs.writeFileSync(path.join(repoRoot, 'src', 'engine', 'localStockfishBuild.json'),
  `${JSON.stringify(liteNet ? { version: packageJson.version, liteNet } : { version: packageJson.version }, null, 2)}\n`)
console.log(`Synced Stockfish ${packageJson.version} assets to public/engine.`)
