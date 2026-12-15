/**
 * Analyse des rapports de violation CSP envoyés par les navigateurs
 * (`report-uri` / `report-to`, en-têtes servis par `security-headers.mjs`).
 *
 * Objectif : permettre de valider la politique avant de la passer en enforce
 * (`CSP_ENFORCE=1`). Les rapports viennent du navigateur, donc du public :
 * - champs inconnus ignorés, longueurs bornées ;
 * - URL réduites à leur origine / chemin, **sans requête ni fragment**
 *   (une page bloquée peut contenir un jeton dans son query string) ;
 * - doublons écartés, nombre d'entrées par requête borné.
 */

export type CspViolation = {
  /** Directive réellement appliquée (`script-src`, `img-src`…). */
  directive: string
  /** Origine de la ressource bloquée (`https://exemple.com`) ou marqueur (`inline`, `eval`, `data`). */
  blockedHost: string
  /** Chemin de la page qui a déclenché la violation (sans query ni fragment). */
  documentPath: string
  disposition: 'enforce' | 'report' | string
  /** Origine du script fautif, si fournie. */
  sourceHost: string | null
}

const MAX_TEXT = 120
const MAX_VIOLATIONS = 5

function clean(value: unknown): string {
  return typeof value === 'string' ? value.trim().slice(0, MAX_TEXT) : ''
}

/** Origine seule : `https://exemple.com:8443`, ou marqueur court (`inline`, `eval`, `data`, `blob`). */
export function originOf(value: unknown): string {
  const raw = clean(value)
  if (!raw) return ''
  if (/^[a-z][a-z0-9+.-]*:\/\/?/i.test(raw) && !/^[a-z][a-z0-9+.-]*:\/\//i.test(raw)) {
    // `inline`, `eval`, `data:application/json…` : pas d'hôte.
    return (raw.split(':')[0] ?? raw).toLowerCase()
  }
  try {
    const url = new URL(raw)
    // Schémas sans hôte (`data:`, `blob:`, `filesystem:`) : le schéma suffit.
    if (!url.host) return url.protocol.replace(/:$/, '').toLowerCase()
    return `${url.protocol}//${url.host}`
  } catch {
    return raw.replace(/[?#].*$/, '').toLowerCase()
  }
}

/** Chemin seul (jamais la requête) d'une URL de document. */
export function pathOf(value: unknown): string {
  const raw = clean(value)
  if (!raw) return ''
  try {
    return new URL(raw).pathname.slice(0, MAX_TEXT)
  } catch {
    return raw.replace(/[?#].*$/, '').slice(0, MAX_TEXT)
  }
}

function fromLegacy(entry: Record<string, unknown>): CspViolation | null {
  const report = entry['csp-report']
  if (!report || typeof report !== 'object') return null
  const r = report as Record<string, unknown>
  const directive = clean(r['effective-directive']) || clean(r['violated-directive']).split(' ')[0] || ''
  if (!directive) return null
  return {
    directive,
    blockedHost: originOf(r['blocked-uri']),
    documentPath: pathOf(r['document-uri']),
    disposition: clean(r.disposition) || 'report',
    sourceHost: originOf(r['source-file']) || null,
  }
}

function fromModern(entry: Record<string, unknown>): CspViolation | null {
  if (entry.type !== 'csp-violation') return null
  const body = entry.body
  if (!body || typeof body !== 'object') return null
  const b = body as Record<string, unknown>
  const directive = clean(b.effectiveDirective) || clean(b.violatedDirective).split(' ')[0] || ''
  if (!directive) return null
  return {
    directive,
    blockedHost: originOf(b.blockedURL),
    documentPath: pathOf(b.documentURL),
    disposition: clean(b.disposition) || 'report',
    sourceHost: originOf(b.sourceFile) || null,
  }
}

/** Extrait jusqu'à 5 violations distinctes d'un corps de rapport (ancien ou nouveau format). */
export function parseCspReports(payload: unknown): CspViolation[] {
  const entries = Array.isArray(payload) ? payload : [payload]
  const seen = new Set<string>()
  const out: CspViolation[] = []
  for (const entry of entries) {
    if (!entry || typeof entry !== 'object') continue
    const record = entry as Record<string, unknown>
    const violation = fromLegacy(record) ?? fromModern(record)
    if (!violation) continue
    const key = `${violation.directive}|${violation.blockedHost}|${violation.documentPath}|${violation.sourceHost}`
    if (seen.has(key)) continue
    seen.add(key)
    out.push(violation)
    if (out.length >= MAX_VIOLATIONS) break
  }
  return out
}

/** Ligne de journal compacte et sûre (aucune requête, aucun secret). */
export function formatCspViolation(violation: CspViolation): string {
  const source = violation.sourceHost ? ` source=${violation.sourceHost}` : ''
  return `[csp] ${violation.disposition} directive=${violation.directive} blocked=${violation.blockedHost || 'unknown'} page=${violation.documentPath || 'unknown'}${source}`
}
