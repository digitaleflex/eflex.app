import { describe, expect, it } from 'vitest'
import { extractDeploymentHealthReport } from '@/lib/deployment-health-report'

describe('extractDeploymentHealthReport', () => {
  it('renvoie null sans journal ni rapport', () => {
    expect(extractDeploymentHealthReport(null)).toBeNull()
    expect(extractDeploymentHealthReport('')).toBeNull()
    expect(extractDeploymentHealthReport('[SSL] Certificat valide pour app.eflex.app.')).toBeNull()
  })

  it('extrait un rapport sain', () => {
    const logs = [
      '[SSL] Certificat valide pour app.eflex.app (expire le 17/03/2027).',
      '[HTTP] Sonde OK sur https://app.eflex.app/ (200).',
      '[RAPPORT] domaine=app.eflex.app tls=ok http=ok http_status=200',
    ].join('\n')

    expect(extractDeploymentHealthReport(logs)).toEqual({
      domain: 'app.eflex.app',
      tls: 'ok',
      http: 'ok',
      httpStatus: 200,
      warnings: [],
    })
  })

  it('signale une sonde HTTP en échec sans rétrograder le statut live', () => {
    const logs = [
      '[HTTP] Sonde en échec sur https://app.eflex.app/ après 3 tentatives : HTTP 503. Déploiement live côté hébergement mais endpoint non confirmé (degraded).',
      '[RAPPORT] domaine=app.eflex.app tls=ok http=degraded http_status=503',
    ].join('\n')

    const report = extractDeploymentHealthReport(logs)
    expect(report?.http).toBe('degraded')
    expect(report?.tls).toBe('ok')
    expect(report?.httpStatus).toBe(503)
    expect(report?.warnings).toHaveLength(1)
    expect(report?.warnings[0]).toContain('Sonde en échec')
  })

  it('signale un certificat non valide', () => {
    const logs = [
      '[SSL] Certificat non valide pour app.eflex.app : certificat auto-signé. Vérifiez le DNS (A/AAAA) et les logs Traefik.',
      '[HTTP] Sonde OK sur https://app.eflex.app/ (200).',
      '[RAPPORT] domaine=app.eflex.app tls=invalide http=ok http_status=200',
    ].join('\n')

    const report = extractDeploymentHealthReport(logs)
    expect(report?.tls).toBe('invalide')
    expect(report?.warnings).toEqual([
      'Certificat non valide pour app.eflex.app : certificat auto-signé. Vérifiez le DNS (A/AAAA) et les logs Traefik.',
    ])
  })

  it("garde le dernier rapport et déduplique les avertissements", () => {
    const logs = [
      '[SSL] Certificat non valide pour app.eflex.app : timeout. Vérifiez le DNS (A/AAAA) et les logs Traefik.',
      '[RAPPORT] domaine=app.eflex.app tls=invalide http=degraded',
      '[SSL] Certificat non valide pour app.eflex.app : timeout. Vérifiez le DNS (A/AAAA) et les logs Traefik.',
      '[HTTP] Sonde OK sur https://app.eflex.app/ (200).',
      '[RAPPORT] domaine=app.eflex.app tls=invalide http=ok http_status=200',
    ].join('\n')

    const report = extractDeploymentHealthReport(logs)
    expect(report?.http).toBe('ok')
    expect(report?.httpStatus).toBe(200)
    expect(report?.warnings).toHaveLength(1)
  })

  it('ignore un statut http_status non numérique', () => {
    const report = extractDeploymentHealthReport('[RAPPORT] domaine=app.eflex.app tls=inconnu http=ok http_status=abc')
    expect(report).toEqual({ domain: 'app.eflex.app', tls: 'inconnu', http: 'ok', httpStatus: null, warnings: [] })
  })
})
