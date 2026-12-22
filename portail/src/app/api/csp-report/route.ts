import { NextResponse, type NextRequest } from 'next/server'
import { checkIp, rateLimitHeaders } from '@/lib/rate-limit'
import { formatCspViolation, parseCspReports } from '@/lib/csp-report'

export const dynamic = 'force-dynamic'

const MAX_BYTES = 16_384
const RATE_LIMIT = { limit: 60, windowMs: 60_000 }

/**
 * Collecte les rapports CSP (Report-Only puis enforce). On journalise un résumé
 * compact et nettoyé (origine/chemin, jamais la requête) pour l'analyse des 7 jours
 * avant bascule (#344). Endpoint public, limité par IP.
 */
export async function POST(request: NextRequest) {
  const rate = await checkIp(request, 'csp-report', RATE_LIMIT.limit, RATE_LIMIT.windowMs)
  if (!rate.allowed) {
    return new NextResponse(null, { status: 429, headers: rateLimitHeaders(rate) })
  }

  const contentLength = Number(request.headers.get('content-length') ?? '0')
  if (Number.isFinite(contentLength) && contentLength > MAX_BYTES) {
    return new NextResponse(null, { status: 413 })
  }

  let body: unknown = null
  try {
    const text = await request.text()
    if (text.length > MAX_BYTES) return new NextResponse(null, { status: 413 })
    body = text ? JSON.parse(text) : null
  } catch {
    // Corps invalide : on ignore silencieusement (rapport non fiable).
    return new NextResponse(null, { status: 204 })
  }

  for (const violation of parseCspReports(body)) {
    console.warn(formatCspViolation(violation))
  }

  return new NextResponse(null, { status: 204 })
}
