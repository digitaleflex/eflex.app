import { beforeEach, describe, expect, it, vi } from 'vitest'
import { __resetRateLimitStateForTests } from '@/lib/rate-limit'

import { POST } from './route'

function req(body: unknown, contentType = 'application/csp-report', ip = '203.0.113.10') {
  return new Request('http://localhost/api/csp-report', {
    method: 'POST',
    headers: { 'content-type': contentType, 'x-forwarded-for': ip },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  }) as unknown as Parameters<typeof POST>[0]
}

describe('POST /api/csp-report', () => {
  beforeEach(() => {
    __resetRateLimitStateForTests()
  })

  it('journalise un résumé nettoyé et répond 204', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const res = await POST(
      req({
        'csp-report': {
          'blocked-uri': 'https://evil.test/x.js?token=SECRET',
          'violated-directive': 'script-src-elem',
          'document-uri': 'https://eflex.app/login?code=SECRET',
          disposition: 'report',
        },
      }),
    )
    expect(res.status).toBe(204)
    expect(warn).toHaveBeenCalledTimes(1)
    const line = String(warn.mock.calls[0]?.[0] ?? '')
    expect(line).toContain('[csp]')
    expect(line).toContain('blocked=https://evil.test')
    expect(line).toContain('page=/login')
    expect(line).not.toContain('SECRET')
    expect(line).not.toContain('token=')
    warn.mockRestore()
  })

  it('ignore un corps invalide sans planter', async () => {
    const res = await POST(req('{not-json'))
    expect(res.status).toBe(204)
  })

  it('limite le débit par IP', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    let lastStatus = 204
    for (let i = 0; i < 61; i++) {
      const res = await POST(req({ 'csp-report': { 'violated-directive': 'script-src', 'blocked-uri': `https://h${i}.test` } }, 'application/csp-report', '198.51.100.7'))
      lastStatus = res.status
    }
    expect(lastStatus).toBe(429)
    vi.restoreAllMocks()
  })
})
