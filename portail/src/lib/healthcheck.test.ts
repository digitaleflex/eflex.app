import { describe, expect, it, vi } from 'vitest'
import { checkHttpHealth, checkProjectHealth } from './healthcheck'

describe('checkHttpHealth', () => {
  it('returns ok for 2xx/3xx', async () => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(new Response('ok', { status: 200 }))
    const res = await checkHttpHealth('https://example.com', 1000, fetcher)
    expect(res.ok).toBe(true)
    expect(res.status).toBe(200)
  })

  it('returns failure for 500', async () => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(new Response('err', { status: 500 }))
    const res = await checkHttpHealth('https://example.com', 1000, fetcher)
    expect(res.ok).toBe(false)
    expect(res.reason).toBe('HTTP 500')
  })

  it('rejects invalid url', async () => {
    const res = await checkHttpHealth('ftp://example.com')
    expect(res.ok).toBe(false)
    expect(res.reason).toBe('URL invalide')
  })
})

describe('checkProjectHealth', () => {
  it('probes https domain root', async () => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(new Response('ok', { status: 200 }))
    const res = await checkProjectHealth('app.eflex.app', 1000, fetcher)
    expect(res.ok).toBe(true)
    expect(fetcher).toHaveBeenCalledWith('https://app.eflex.app/', expect.any(Object))
  })
})
