import { describe, expect, it } from 'vitest'
import { isFlagEnabled } from './features'

describe('isFlagEnabled', () => {
  it('is on only for "true"', () => {
    expect(isFlagEnabled('true')).toBe(true)
    expect(isFlagEnabled(' TRUE ')).toBe(true)
  })

  it('is off when unset or anything else', () => {
    expect(isFlagEnabled(undefined)).toBe(false)
    expect(isFlagEnabled('')).toBe(false)
    expect(isFlagEnabled('false')).toBe(false)
    expect(isFlagEnabled('1')).toBe(false)
  })
})
