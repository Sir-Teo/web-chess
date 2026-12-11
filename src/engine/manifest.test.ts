import { describe, expect, it } from 'vitest'
import manifest from '../../public/manifest.json'
import { SHARE_TARGET_PARAMS } from './shareTargetUrl'

/** The installed app's entry points have to agree with the code that reads them. */
describe('web app manifest', () => {
  it('shares into the app under the parameter names the app reads', () => {
    expect(manifest.share_target).toEqual({
      action: './',
      method: 'GET',
      params: { ...SHARE_TARGET_PARAMS },
    })
  })

  it('opens .pgn files, and hands later launches to the open window', () => {
    expect(manifest.file_handlers).toEqual([{ action: './', accept: { 'application/x-chess-pgn': ['.pgn'] } }])
    expect(manifest.launch_handler.client_mode[0]).toBe('focus-existing')
  })

  it('launches at the page the share target opens', () => {
    expect(manifest.start_url).toBe('.')
    expect(new URL(manifest.share_target.action, 'https://example.com/web-chess/').pathname).toBe('/web-chess/')
  })
})
