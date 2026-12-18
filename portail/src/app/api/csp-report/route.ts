import { NextResponse, type NextRequest } from 'next/server'

export const dynamic = 'force-dynamic'

const MAX_BYTES = 16_384

/**
 * Collecte les rapports CSP (Report-Only puis enforce). On journalise un résumé
 * compact (pas de stockage PII) pour l'analyse des 7 jours avant bascule (#344).
 */
export async function POST(request: NextRequest) {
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

  const report = (body as { 'csp-report'?: Record<string, unknown> } | null)?.['csp-report'] ?? null
  if (report && typeof report === 'object') {
    const summary = {
      blockedUri: report['blocked-uri'],
      violatedDirective: report['violated-directive'],
      effectiveDirective: report['effective-directive'],
      documentUri: report['document-uri'],
      disposition: report['disposition'],
      sourceFile: report['source-file'],
      lineNumber: report['line-number'],
    }
    console.warn('[csp-report]', JSON.stringify(summary))
  }

  return new NextResponse(null, { status: 204 })
}
