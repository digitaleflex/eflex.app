/**
 * Extrait un rapport de santé post-déploiement depuis le journal stocké.
 *
 * Le journal brut ne doit jamais être envoyé au client (il peut contenir des
 * secrets). Ce module ne renvoie que des champs structurés issus des lignes
 * `[RAPPORT]`, `[HTTP]` et `[SSL]` émises par le worker après un déploiement live.
 */
export type DeploymentHealthReport = {
  /** Domaine principal sondé (public, déjà affiché ailleurs dans l'UI). */
  domain: string | null
  tls: 'ok' | 'invalide' | 'inconnu' | null
  http: 'ok' | 'degraded' | null
  httpStatus: number | null
  /** Avertissements lisibles (certificat/sonde en échec), sans préfixe technique. */
  warnings: string[]
}

const RAPPORT_PREFIX = '[RAPPORT] '
const HTTP_PREFIX = '[HTTP] '
const SSL_PREFIX = '[SSL] '

function parseRapportLine(line: string): Omit<DeploymentHealthReport, 'warnings'> | null {
  if (!line.startsWith(RAPPORT_PREFIX)) return null
  const body = line.slice(RAPPORT_PREFIX.length)
  const fields = new Map<string, string>()
  for (const part of body.trim().split(/\s+/)) {
    const eq = part.indexOf('=')
    if (eq <= 0) continue
    fields.set(part.slice(0, eq), part.slice(eq + 1))
  }

  const tlsRaw = fields.get('tls')
  const httpRaw = fields.get('http')
  const statusRaw = fields.get('http_status')
  const parsedStatus = statusRaw ? Number.parseInt(statusRaw, 10) : NaN

  return {
    domain: fields.get('domaine') ?? null,
    tls: tlsRaw === 'ok' || tlsRaw === 'invalide' || tlsRaw === 'inconnu' ? tlsRaw : null,
    http: httpRaw === 'ok' || httpRaw === 'degraded' ? httpRaw : null,
    httpStatus: Number.isFinite(parsedStatus) ? parsedStatus : null,
  }
}

function warningFromLine(line: string): string | null {
  if (line.startsWith(SSL_PREFIX)) {
    const message = line.slice(SSL_PREFIX.length).trim()
    if (/non valide/i.test(message)) return message
    return null
  }
  if (line.startsWith(HTTP_PREFIX)) {
    const message = line.slice(HTTP_PREFIX.length).trim()
    if (/en échec/i.test(message)) return message
    return null
  }
  return null
}

/** Extrait le rapport de santé, ou `null` si aucune sonde post-déploiement n'est présente. */
export function extractDeploymentHealthReport(logs: string | null | undefined): DeploymentHealthReport | null {
  if (!logs) return null

  const lines = logs.split('\n')
  let rapport: Omit<DeploymentHealthReport, 'warnings'> | null = null
  for (let i = lines.length - 1; i >= 0; i -= 1) {
    const parsed = parseRapportLine(lines[i] ?? '')
    if (parsed) {
      rapport = parsed
      break
    }
  }
  if (!rapport) return null

  const seen = new Set<string>()
  const warnings: string[] = []
  for (const line of lines) {
    const warning = warningFromLine(line)
    if (!warning || seen.has(warning)) continue
    seen.add(warning)
    warnings.push(warning)
  }

  return { ...rapport, warnings }
}
