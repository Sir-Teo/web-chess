// Pack every three- and four-piece Syzygy table into one file for the app to
// hold offline: public/tables/syzygy-3-4.bin, listed in
// src/engine/tablePack.json. The tables are Ronald de Man's, from Lichess's
// mirror, each held to the SHA-256 the mirror publishes.
//
//   npm run tables:pack
import { createHash } from 'node:crypto'
import { mkdirSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const mirror = 'https://tablebase.lichess.ovh/tables/standard/'
const at = path => fileURLToPath(new URL('../' + path, import.meta.url))
const sha256 = bytes => createHash('sha256').update(bytes).digest('hex')
async function get(path) {
  const response = await fetch(mirror + path)
  if (!response.ok) throw Error(`${path} answered ${response.status}`)
  return Buffer.from(await response.arrayBuffer())
}

const pieces = 'QRBNP'
const names = []
for (const a of pieces) {
  names.push(`K${a}vK`)
  for (const b of pieces) if (pieces.indexOf(b) >= pieces.indexOf(a)) names.push(`K${a}${b}vK`, `K${a}vK${b}`)
}
const sums = new Map((await get('sha256')).toString('utf8').trim().split('\n').map(line => {
  const [digest, file] = line.trim().split(/\s+\*?/)
  return [file.split('/').pop(), digest]
}))
const wanted = names.flatMap(name => [`${name}.rtbw`, `${name}.rtbz`]).sort()
const packed = []
for (const file of wanted) {
  const bytes = await get(`3-4-5-${file.endsWith('w') ? 'wdl' : 'dtz'}/${file}`)
  if (sha256(bytes) !== sums.get(file)) throw Error(`${file} does not match its published checksum`)
  packed.push([file, bytes])
}
const pack = Buffer.concat(packed.map(([, bytes]) => bytes))
mkdirSync(at('public/tables'), { recursive: true })
writeFileSync(at('public/tables/syzygy-3-4.bin'), pack)
writeFileSync(at('src/engine/tablePack.json'), JSON.stringify({
  file: 'syzygy-3-4.bin', size: pack.length, sha256: sha256(pack), tables: packed.map(([file, bytes]) => [file, bytes.length]),
}) + '\n')
console.log(`Packed ${packed.length} files, ${pack.length} bytes.`)
