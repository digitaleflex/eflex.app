import { afterEach, describe, expect, it, vi } from 'vitest'
import { fetchVercelProjectDomains, fetchVercelProjectRedirects } from '@/lib/migrations/vercel'

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

describe('fetchVercelProjectDomains (MIG-6, #337)', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('liste les domaines en excluant les *.vercel.app', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        jsonResponse({
          domains: [
            { name: 'example.com', apexName: 'example.com', verified: true },
            { name: 'www.example.com', apexName: 'example.com', redirect: 'example.com', redirectStatusCode: 307, verified: true },
            { name: 'preview-xyz.vercel.app', apexName: '', verified: true },
            { name: '', apexName: 'example.com' },
          ],
          pagination: { count: 4, next: null, prev: null },
        }),
      ),
    )
    const result = await fetchVercelProjectDomains('token-test', 'prj_123')
    expect(result.projectId).toBe('prj_123')
    expect(result.truncated).toBe(false)
    expect(result.domains).toEqual([
      { name: 'example.com', apexName: 'example.com', verified: true },
      { name: 'www.example.com', apexName: 'example.com', redirect: 'example.com', redirectStatusCode: 307, verified: true },
    ])
  })

  it('signale un jeton refusé sans exposer le jeton', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonResponse({ error: 'nope' }, 401)))
    await expect(fetchVercelProjectDomains('token-test', 'prj_123')).rejects.toThrow('Jeton Vercel refusé')
  })

  it('signale un projet introuvable', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonResponse({ error: 'nope' }, 404)))
    await expect(fetchVercelProjectDomains('token-test', 'prj_inconnu')).rejects.toThrow('introuvable ou inaccessible')
  })
})

describe('fetchVercelProjectRedirects (MIG-6, #337)', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('liste les redirections de niveau projet', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        jsonResponse({
          pagination: { numPages: 1, page: 1, per_page: 100 },
          redirects: [
            { source: '/ancien', destination: '/nouveau', statusCode: 308 },
            { source: '/blog/:slug', destination: 'https://blog.example.com/:slug' },
            { source: '', destination: '/x' },
          ],
        }),
      ),
    )
    const redirects = await fetchVercelProjectRedirects('token-test', 'prj_123')
    expect(redirects).toEqual([
      { source: '/ancien', destination: '/nouveau', statusCode: 308 },
      { source: '/blog/:slug', destination: 'https://blog.example.com/:slug' },
    ])
  })

  it('retourne une liste vide sans redirections', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonResponse({ pagination: {}, redirects: [] })))
    await expect(fetchVercelProjectRedirects('token-test', 'prj_123')).resolves.toEqual([])
  })
})
