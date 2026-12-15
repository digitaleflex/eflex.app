import { NextResponse, type NextRequest } from 'next/server'
import { allowIp } from '@/lib/rate-limit'
import { formatCspViolation, parseCspReports } from '@/lib/csp-report'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

/** Corps maximal accepté d'un rapport CSP (un navigateur envoie quelques Ko). */
const MAX_BODY_BYTES = 16 * 1024

/**
 * Collecteur des violations CSP (`report-uri` / `report-to` de
 * `security-headers.mjs`). Permet de vérifier la politique avant de la passer
 * en enforce (`CSP_ENFORCE=1`).
 *
 * - Public (le navigateur s'envoie sans authentification) : limite par IP et
 *   corps borné, jamais de blocage de la page.
 * - Répond toujours 204 : un rapport ne doit jamais influencer la navigation.
 * - Ne journalise que des champs nettoyés (`lib/csp-report.ts`) : jamais l'URL
 *   complète de la page (query string possiblement secrète).
 */
export async function POST(request: NextRequest) {
  const noContent = () => new NextResponse(null, { status: 204 })

  const declared = Number(request.headers.get('content-length') ?? 0)
  if (Number.isFinite(declared) && declared > MAX_BODY_BYTES) return noContent()

  if (!(await allowIp(request, 'csp-report', 60, 60_000))) return noContent()

  let payload: unknown
  try {
    const text = (await request.text()).slice(0, MAX_BODY_BYTES)
    payload = JSON.parse(text)
  } catch {
    return noContent()
  }

  for (const violation of parseCspReports(payload)) {
    console.warn(formatCspViolation(violation))
  }
  return noContent()
}
