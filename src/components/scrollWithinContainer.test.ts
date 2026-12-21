import { describe, expect, it } from 'vitest'
import { nearestScrollDelta } from './scrollWithinContainer'

describe('nearestScrollDelta', () => {
  it('leaves an item that is already in view alone', () => {
    expect(nearestScrollDelta(20, 40, 0, 100)).toBe(0)
    expect(nearestScrollDelta(0, 100, 0, 100)).toBe(0)
  })

  it('scrolls only as far as the edge the item is past', () => {
    expect(nearestScrollDelta(-15, 5, 0, 100)).toBe(-15)
    expect(nearestScrollDelta(90, 120, 0, 100)).toBe(20)
  })

  it('shows as much as fits of an item larger than the view', () => {
    expect(nearestScrollDelta(-10, 150, 0, 100)).toBe(0)
    expect(nearestScrollDelta(30, 180, 0, 100)).toBe(30)
    expect(nearestScrollDelta(-120, 60, 0, 100)).toBe(-40)
  })
})
