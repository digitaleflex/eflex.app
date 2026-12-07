import { describe, expect, it } from 'vitest'
import { formatDelayFr, relativeTime } from '@/lib/relative-time'

const now = new Date('2026-11-08T12:00:00Z')
const ago = (s: number) => new Date(now.getTime() - s * 1000)

describe('relativeTime', () => {
  it('formate en français', () => {
    expect(relativeTime(ago(10), now)).toBe("à l'instant")
    expect(relativeTime(ago(5 * 60), now)).toBe('il y a 5 minutes')
    expect(relativeTime(ago(3 * 3600), now)).toBe('il y a 3 heures')
    expect(relativeTime(ago(86_400), now)).toBe('hier')
    expect(relativeTime(ago(30 * 86_400), now)).toMatch(/2026/)
  })
})

describe('formatDelayFr', () => {
  it('formate en secondes, minutes, heures, jours', () => {
    expect(formatDelayFr(0)).toBe('0 s')
    expect(formatDelayFr(45_000)).toBe('45 s')
    expect(formatDelayFr(12 * 60_000)).toBe('12 min')
    expect(formatDelayFr(3 * 3_600_000)).toBe('3 h')
    expect(formatDelayFr(2 * 86_400_000)).toBe('2 j')
  })
})
