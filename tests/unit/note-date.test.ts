import { describe, expect, it } from 'vitest'
import {
  formatClock,
  formatNoteDate,
  formatWordCount
} from '../../src/renderer/src/features/notebooks/formatNoteDate'

// Built from local-time parts so the tests pass in any time zone.
const at = (y: number, m: number, d: number, h = 0, min = 0) =>
  new Date(y, m - 1, d, h, min).getTime()
const NOW = at(2026, 10, 18, 15, 30)

describe('formatNoteDate', () => {
  it('says "Today" with the time for the same calendar day', () => {
    expect(formatNoteDate(at(2026, 10, 18, 14, 2), NOW)).toBe('Today 14:02')
    expect(formatNoteDate(at(2026, 10, 18, 0, 5), NOW)).toBe('Today 00:05')
    expect(formatNoteDate(at(2026, 10, 18, 23, 59), NOW)).toBe('Today 23:59')
  })

  it('says "Yesterday" for the previous calendar day, even a minute apart', () => {
    expect(formatNoteDate(at(2026, 10, 17, 23, 59), NOW)).toBe('Yesterday')
    expect(formatNoteDate(at(2026, 10, 17, 0, 0), NOW)).toBe('Yesterday')
    const justAfterMidnight = at(2026, 10, 18, 0, 1)
    expect(formatNoteDate(at(2026, 10, 17, 23, 59), justAfterMidnight)).toBe('Yesterday')
  })

  it('uses day and month for earlier dates this year', () => {
    expect(formatNoteDate(at(2026, 10, 12, 9, 0), NOW)).toBe('12 Oct')
    expect(formatNoteDate(at(2026, 1, 3, 9, 0), NOW)).toBe('3 Jan')
  })

  it('adds the year for other years', () => {
    expect(formatNoteDate(at(2025, 10, 12, 9, 0), NOW)).toBe('12 Oct 2025')
    expect(formatNoteDate(at(2025, 12, 31, 23, 0), at(2026, 1, 1, 8, 0))).toBe('Yesterday')
  })
})

describe('formatWordCount', () => {
  it('pluralises', () => {
    expect(formatWordCount(0)).toBe('0 words')
    expect(formatWordCount(1)).toBe('1 word')
    expect(formatWordCount(2)).toBe('2 words')
  })
})

describe('formatClock', () => {
  it('shows 24-hour HH:MM with a leading zero', () => {
    expect(formatClock(at(2026, 10, 18, 9, 5))).toBe('09:05')
    expect(formatClock(at(2026, 10, 18, 0, 0))).toBe('00:00')
    expect(formatClock(at(2026, 10, 18, 23, 59))).toBe('23:59')
  })
})
