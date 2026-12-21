import { describe, expect, it } from 'vitest'
import {
  aggregateErrorCounters,
  detectAbuseSpikes,
  formatSpikeMessage,
  parseTraefikRouterRequests,
  projectIdFromRouter,
} from './traefik-abuse-alert'

describe('projectIdFromRouter', () => {
  it('extrait l’id projet d’un routeur EFLEX', () => {
    expect(projectIdFromRouter('clx123abc456def-app@docker')).toBe('clx123abc456def')
  })

  it('ignore les routeurs non EFLEX', () => {
    expect(projectIdFromRouter('api@internal')).toBeNull()
    expect(projectIdFromRouter('coolify-proxy@docker')).toBeNull()
    expect(projectIdFromRouter('short-app@docker')).toBeNull()
  })
})

describe('parseTraefikRouterRequests', () => {
  it('parse les compteurs par routeur et code', () => {
    const text = [
      '# HELP traefik_router_requests_total total',
      '# TYPE traefik_router_requests_total counter',
      'traefik_router_requests_total{code="200",method="GET",protocol="http",router="proj12345678-app@docker",service="s@docker"} 10',
      'traefik_router_requests_total{code="502",method="GET",protocol="http",router="proj12345678-app@docker",service="s@docker"} 3',
      'traefik_router_requests_total{code="429",method="GET",protocol="http",router="proj12345678-app@docker",service="s@docker"} 7',
      'traefik_router_requests_total{code="500",method="GET",protocol="http",router="other@docker",service="s@docker"} 99',
      'some_other_metric{router="x"} 1',
    ].join('\n')
    const samples = parseTraefikRouterRequests(text)
    expect(samples).toEqual([
      { router: 'proj12345678-app@docker', code: '200', value: 10 },
      { router: 'proj12345678-app@docker', code: '502', value: 3 },
      { router: 'proj12345678-app@docker', code: '429', value: 7 },
      { router: 'other@docker', code: '500', value: 99 },
    ])
  })
})

describe('detectAbuseSpikes', () => {
  it('signale un dépassement 5xx sur delta', () => {
    const prev = aggregateErrorCounters([
      { router: 'proj12345678-app@docker', code: '500', value: 10 },
    ])
    const cur = aggregateErrorCounters([
      { router: 'proj12345678-app@docker', code: '500', value: 45 },
    ])
    expect(detectAbuseSpikes(prev, cur, { status5xx: 30, status429: 60 })).toEqual([
      { projectId: 'proj12345678', router: 'proj12345678-app@docker', status5xx: 35, status429: 0 },
    ])
  })

  it('signale un dépassement 429', () => {
    const prev = aggregateErrorCounters([
      { router: 'proj12345678-app@docker', code: '429', value: 5 },
    ])
    const cur = aggregateErrorCounters([
      { router: 'proj12345678-app@docker', code: '429', value: 70 },
    ])
    expect(detectAbuseSpikes(prev, cur, { status5xx: 30, status429: 60 })).toEqual([
      { projectId: 'proj12345678', router: 'proj12345678-app@docker', status5xx: 0, status429: 65 },
    ])
  })

  it('n’alerte pas sous le seuil', () => {
    const prev = aggregateErrorCounters([{ router: 'proj12345678-app@docker', code: '500', value: 1 }])
    const cur = aggregateErrorCounters([{ router: 'proj12345678-app@docker', code: '500', value: 5 }])
    expect(detectAbuseSpikes(prev, cur, { status5xx: 30, status429: 60 })).toEqual([])
  })

  it('n’alerte pas au premier scrape (pas de delta connu)', () => {
    const prev = aggregateErrorCounters([])
    const cur = aggregateErrorCounters([{ router: 'proj12345678-app@docker', code: '500', value: 500 }])
    expect(detectAbuseSpikes(prev, cur, { status5xx: 30, status429: 60 })).toEqual([])
  })

  it('ignore les routeurs non EFLEX', () => {
    const prev = aggregateErrorCounters([{ router: 'coolify@docker', code: '500', value: 1 }])
    const cur = aggregateErrorCounters([{ router: 'coolify@docker', code: '500', value: 999 }])
    expect(detectAbuseSpikes(prev, cur, { status5xx: 30, status429: 60 })).toEqual([])
  })
})

describe('formatSpikeMessage', () => {
  it('formate un message lisible', () => {
    expect(formatSpikeMessage({ projectId: 'p', router: 'r', status5xx: 12, status429: 0 })).toBe('12 réponse(s) 5xx')
    expect(formatSpikeMessage({ projectId: 'p', router: 'r', status5xx: 12, status429: 70 })).toBe('12 réponse(s) 5xx et 70 réponse(s) 429')
  })
})
