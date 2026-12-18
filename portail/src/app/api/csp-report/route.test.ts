import { describe, expect, it, vi } from 'vitest'

import { POST } from './route'

function req(body: unknown, contentType = 'application/csp-report') {
  return new Request('http://localhost/api/csp-report', {
    method: 'POST',
    headers: { 'content-type': contentType },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  }) as any
}

describe('POST /api/csp-report', () => {
  it('journalise un résumé et répond 204', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const res = await POST(
      req({
        'csp-report': {
          'blocked-uri': 'https://evil.test/x.js',
          'violated-directive': 'script-src-elem',
          'document-uri': 'https://eflex.app/login',
          disposition: 'report',
        },
      }),
    )
    expect(res.status).toBe(204)
    expect(warn).toHaveBeenCalledWith('[csp-report]', expect.stringContaining('evil.test/x.js'))
    warn.mockRestore()
  })

  it('ignore un corps invalide sans planter', async () => {
    const res = await POST(req('{not-json'))
    expect(res.status).toBe(204)
  })
})
