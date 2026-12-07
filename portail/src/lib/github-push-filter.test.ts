import { describe, expect, it } from 'vitest'
import { COMMIT_MESSAGE_MAX_LENGTH, commitFirstLine, headCommitMessage } from '@/lib/github-push-filter'

describe('headCommitMessage', () => {
  it("retourne le message du head_commit", () => {
    expect(headCommitMessage({ head_commit: { message: 'feat: blog en ligne' } })).toBe('feat: blog en ligne')
  })

  it('se replie sur le premier commit listé', () => {
    expect(headCommitMessage({ head_commit: null, commits: [{ message: 'fix: typo' }] })).toBe('fix: typo')
  })

  it('retourne null sans message (ancien déclenchement, payload incomplet)', () => {
    expect(headCommitMessage({})).toBeNull()
    expect(headCommitMessage({ head_commit: null, commits: [] })).toBeNull()
    expect(headCommitMessage({ head_commit: { message: '   ' } })).toBeNull()
    expect(headCommitMessage({ head_commit: { message: 42 } })).toBeNull()
  })

  it('borne la longueur stockée', () => {
    const long = `titre\n${'x'.repeat(5000)}`
    const result = headCommitMessage({ head_commit: { message: long } })
    expect(result?.length).toBe(COMMIT_MESSAGE_MAX_LENGTH)
    expect(result?.startsWith('titre')).toBe(true)
  })
})

describe('commitFirstLine', () => {
  it("ne garde que la première ligne", () => {
    expect(commitFirstLine('feat: blog\n\nDétails longs')).toBe('feat: blog')
  })

  it('tronque proprement avec une ellipse', () => {
    const result = commitFirstLine('x'.repeat(200), 120)
    expect(result.length).toBeLessThanOrEqual(120)
    expect(result.endsWith('…')).toBe(true)
  })

  it('chaîne vide sans message', () => {
    expect(commitFirstLine('')).toBe('')
  })
})
