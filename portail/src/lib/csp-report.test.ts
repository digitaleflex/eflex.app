import { describe, expect, it } from 'vitest'
import { formatCspViolation, originOf, parseCspReports, pathOf } from '@/lib/csp-report'

describe('originOf', () => {
  it('réduit une URL à son origine, sans requête', () => {
    expect(originOf('https://evil.example.com/x?token=secret')).toBe('https://evil.example.com')
    expect(originOf('https://exemple.com:8443/a')).toBe('https://exemple.com:8443')
  })

  it('garde les marqueurs non-URL et vide le reste', () => {
    expect(originOf('inline')).toBe('inline')
    expect(originOf('eval')).toBe('eval')
    expect(originOf('data:image/png;base64,AAAA')).toBe('data')
    expect(originOf(undefined)).toBe('')
    expect(originOf(42)).toBe('')
  })
})

describe('pathOf', () => {
  it('ne conserve jamais la requête ni le fragment', () => {
    expect(pathOf('https://eflex.app/dashboard?code=SECRET#x')).toBe('/dashboard')
    expect(pathOf('https://eflex.app/')).toBe('/')
  })

  it('borne une valeur non-URL', () => {
    expect(pathOf('pas une url?x=1')).toBe('pas une url')
    expect(pathOf(null)).toBe('')
  })
})

describe('parseCspReports', () => {
  it('lit le format ancien (csp-report)', () => {
    const reports = parseCspReports({
      'csp-report': {
        'document-uri': 'https://eflex.app/dashboard?code=SECRET',
        'violated-directive': 'script-src',
        'blocked-uri': 'https://evil.example.com/x?y=1',
        disposition: 'report',
      },
    })
    expect(reports).toHaveLength(1)
    expect(reports[0]).toMatchObject({
      directive: 'script-src',
      blockedHost: 'https://evil.example.com',
      documentPath: '/dashboard',
      disposition: 'report',
    })
    expect(JSON.stringify(reports)).not.toContain('SECRET')
  })

  it('lit le format moderne (report-to) et préfère effectiveDirective', () => {
    const reports = parseCspReports([
      {
        type: 'csp-violation',
        body: {
          documentURL: 'https://eflex.app/login',
          effectiveDirective: 'img-src',
          violatedDirective: 'default-src',
          blockedURL: 'data:image/png;base64,AAAA',
          sourceFile: 'https://cdn.kkiapay.me/k.js?x=1',
          disposition: 'enforce',
        },
      },
    ])
    expect(reports[0]).toMatchObject({
      directive: 'img-src',
      blockedHost: 'data',
      documentPath: '/login',
      disposition: 'enforce',
      sourceHost: 'https://cdn.kkiapay.me',
    })
  })

  it('ignore les entrées invalides, déduplique et borne à 5', () => {
    expect(parseCspReports(null)).toEqual([])
    expect(parseCspReports({ 'csp-report': { 'blocked-uri': 'x' } })).toEqual([])
    const same = { 'csp-report': { 'effective-directive': 'style-src', 'document-uri': 'https://a.b/c' } }
    expect(parseCspReports([same, same])).toHaveLength(1)
    const many = Array.from({ length: 12 }, (_, i) => ({
      'csp-report': { 'effective-directive': 'script-src', 'blocked-uri': `https://h${i}.example.com` },
    }))
    expect(parseCspReports(many)).toHaveLength(5)
  })
})

describe('formatCspViolation', () => {
  it('produit une ligne compacte sans URL complète', () => {
    const line = formatCspViolation({
      directive: 'script-src',
      blockedHost: 'https://evil.example.com',
      documentPath: '/dashboard',
      disposition: 'report',
      sourceHost: null,
    })
    expect(line).toBe('[csp] report directive=script-src blocked=https://evil.example.com page=/dashboard')
  })
})
