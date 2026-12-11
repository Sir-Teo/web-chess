import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { PlayerNamesField } from './PlayerNamesField'

describe('PlayerNamesField', () => {
  it('shows the remembered names as one list, labelled and explained', () => {
    const markup = renderToStaticMarkup(<PlayerNamesField names={['Ann', 'ann_on_lichess']} onChange={() => {}} />)
    expect(markup).toContain('value="Ann, ann_on_lichess"')
    expect(markup).toMatch(/<label[^>]*for="([^"]+)"[^>]*>Your names<\/label><input id="\1"/)
    expect(markup).toMatch(/aria-describedby="([^"]+)"[\s\S]*<p id="\1"[^>]*>A review puts these players’ mistakes in your deck/)
  })
})
