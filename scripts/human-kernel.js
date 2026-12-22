// Compile src/human/convolve.c to WebAssembly and write it into the source as
// base64: at under a kilobyte it is not worth a request of its own.
// Needs a clang that targets wasm32, such as Emscripten's (CLANG=/path/to/clang).
import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const out = mkdtempSync(path.join(tmpdir(), 'human-kernel-'))
try {
  const wasm = path.join(out, 'kernel.wasm')
  execFileSync(process.env.CLANG ?? 'clang', [
    '--target=wasm32', '-O3', '-msimd128', '-funroll-loops', '-nostdlib', '-Wl,--no-entry', '-Wl,--strip-all', '-Wl,--import-memory',
    '-o', wasm, path.join(root, 'src/human/convolve.c'),
  ], { stdio: 'inherit' })
  const bytes = readFileSync(wasm)
  writeFileSync(path.join(root, 'src/human/convolveKernel.ts'),
    `/** src/human/convolve.c, compiled by scripts/human-kernel.js. ${bytes.length} bytes. */\nexport const CONVOLVE_KERNEL =\n  '${bytes.toString('base64')}'\n`)
  console.log(`Wrote a ${bytes.length}-byte kernel.`)
} finally {
  rmSync(out, { recursive: true, force: true })
}
