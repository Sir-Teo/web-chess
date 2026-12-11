import { describe, expect, it } from 'vitest'
import { firstScreenShowsAnalyzeTab } from './analyzeTabChunk'

describe('firstScreenShowsAnalyzeTab', () => {
  it('waits for the tab when the app was left in Analysis on it', () => {
    expect(firstScreenShowsAnalyzeTab({ workspaceMode: 'analysis', analysisTab: 'analyze' }, false)).toBe(true)
  })

  it('does not wait in Play, the first screen of a first visit', () => {
    expect(firstScreenShowsAnalyzeTab({ workspaceMode: 'play', analysisTab: 'analyze' }, false)).toBe(false)
  })

  it('does not wait for it when Analysis opens on another tab', () => {
    expect(firstScreenShowsAnalyzeTab({ workspaceMode: 'analysis', analysisTab: 'review' }, false)).toBe(false)
    expect(firstScreenShowsAnalyzeTab({ workspaceMode: 'analysis', analysisTab: 'engine-lab' }, true)).toBe(false)
  })

  it('waits for it when a shared position opens Analysis from Play', () => {
    expect(firstScreenShowsAnalyzeTab({ workspaceMode: 'play', analysisTab: 'analyze' }, true)).toBe(true)
  })
})
