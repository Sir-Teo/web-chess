// One checked download for the installer and the source build.
import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { basename } from 'node:path'
import { sha } from './runtime.js'

/** Fetch over HTTPS and keep the file only for the caller that pinned its digest. */
export function download(url, target, digest) {
  try {
    execFileSync('curl', ['--proto','=https','--proto-redir','=https','--fail','--silent','--show-error','--location','--retry','2','--max-time','240','--output',target,url], { encoding: 'utf8', stdio: ['ignore','ignore','pipe'] })
  } catch (error) {
    const detail = String(error.stderr ?? '').trim()
    // curl exits with 22 for any HTTP error; only 404 and 410 mean it is gone.
    throw Object.assign(Error(`Could not download ${url}${detail ? ` (${detail})` : ''}`, { cause: error }), {
      missing: error.status === 22 && /\b(404|410)\b/.test(detail),
    })
  }
  if (sha(readFileSync(target)) !== digest) throw Error('Download checksum mismatch for ' + basename(target))
}
