import { afterEach, describe, expect, it, vi } from 'vitest'
import { smokeCheckUrl } from './http-smoke'

const realFetch = globalThis.fetch

afterEach(() => {
  globalThis.fetch = realFetch
  vi.restoreAllMocks()
})

describe('smokeCheckUrl', () => {
  it('accepte une réponse 200 saine', async () => {
    globalThis.fetch = vi.fn().mockResolvedValue(
      new Response('<html><body>ok</body></html>', {
        status: 200,
        headers: { 'content-type': 'text/html' },
      }),
    )
    const res = await smokeCheckUrl('https://app.example.com')
    expect(res).toEqual({ ok: true, status: 200, reason: null })
  })

  it('accepte une réponse 401 (app protégée mais vivante)', async () => {
    globalThis.fetch = vi.fn().mockResolvedValue(new Response('unauthorized', { status: 401 }))
    const res = await smokeCheckUrl('https://app.example.com')
    expect(res.ok).toBe(true)
    expect(res.status).toBe(401)
  })

  it('signale une erreur 500', async () => {
    globalThis.fetch = vi.fn().mockResolvedValue(
      new Response('oops', { status: 500, headers: { 'content-type': 'text/plain' } }),
    )
    const res = await smokeCheckUrl('https://app.example.com')
    expect(res.ok).toBe(false)
    expect(res.status).toBe(500)
  })

  it("détecte une erreur Server Component Next.js (digest RSC + $RX) malgré un 200", async () => {
    const body = `<!DOCTYPE html><html><body>ok<script>$RX("B:1","2417892602")</script><script>self.__next_f.push([1,"22:E{\\"digest\\":\\"2417892602\\"}\\n"])</script></body></html>`
    globalThis.fetch = vi.fn().mockResolvedValue(
      new Response(body, { status: 200, headers: { 'content-type': 'text/html' } }),
    )
    const res = await smokeCheckUrl('https://tripmateasy.eflex.app')
    expect(res.ok).toBe(false)
    expect(res.status).toBe(200)
    expect(res.reason).toContain('erreur serveur')
  })

  it('détecte la page "Application error" générique', async () => {
    globalThis.fetch = vi.fn().mockResolvedValue(
      new Response('<html><body>Application error: a server-side exception has occurred</body></html>', {
        status: 200,
        headers: { 'content-type': 'text/html' },
      }),
    )
    const res = await smokeCheckUrl('https://app.example.com')
    expect(res.ok).toBe(false)
  })

  it('signale un échec réseau', async () => {
    globalThis.fetch = vi.fn().mockRejectedValue(new Error('connect ECONNREFUSED'))
    const res = await smokeCheckUrl('https://app.example.com')
    expect(res.ok).toBe(false)
    expect(res.status).toBeNull()
    expect(res.reason).toContain('ECONNREFUSED')
  })
})
