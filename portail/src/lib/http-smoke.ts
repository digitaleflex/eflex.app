/** Timeout réseau par défaut (ms). */
const DEFAULT_TIMEOUT_MS = 8_000
/** Nombre maximal d'octets lus pour la détection (évite de charger une page entière). */
const MAX_BYTES = 256_000

export interface SmokeCheck {
  ok: boolean
  /** Code HTTP, ou null si la requête a échoué avant la réponse. */
  status: number | null
  /** Cause lisible en cas d'échec. */
  reason: string | null
}

/**
 * Détecte les marqueurs d'une erreur serveur Next.js rendue dans le HTML.
 * Un déploiement peut répondre 200 tout en ayant planté un Server Component
 * (frontière Suspense en erreur : digest RSC + appel `$RX`), comme une 500 classique.
 */
function hasServerErrorMarker(body: string): boolean {
  // Appel de récupération d'erreur d'une frontière Suspense (Next.js streaming).
  // $RC(...) = frontière résolue ; $RX("B:…","<digest>") = frontière en erreur.
  if (/\$RX\("B:[^"]+","[^"]+"/.test(body)) return true
  if (body.includes('Application error: a server-side exception has occurred')) return true
  if (body.includes('Internal Server Error') && body.includes('<h1')) return true
  return false
}

function truncateToBytes(text: string, maxBytes: number): string {
  const buf = Buffer.from(text, 'utf8')
  if (buf.length <= maxBytes) return text
  return buf.subarray(0, maxBytes).toString('utf8')
}

/**
 * Contrôle HTTP léger après mise en ligne : confirme que l'URL répond sans
 * erreur serveur évidente. Ne suit pas l'authentification applicative ; un 401/403
 * est considéré comme une réponse saine (l'application répond).
 *
 * Conservateur par design : ne signale qu'un échec certain (5xx, erreur RSC
 * explicite, échec réseau). Il ne doit JAMAIS servir à rétrograder un
 * déploiement déjà marqué "live".
 */
export async function smokeCheckUrl(
  url: string,
  options: { timeoutMs?: number; maxBytes?: number } = {},
): Promise<SmokeCheck> {
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS
  const maxBytes = options.maxBytes ?? MAX_BYTES
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      redirect: 'follow',
      headers: { 'user-agent': 'eflex-smoke-check/1.0', accept: 'text/html,*/*' },
    })
    const status = res.status
    const contentType = res.headers.get('content-type') ?? ''
    let body = ''
    if (contentType.includes('text/html') || contentType.includes('text/plain') || contentType.includes('application/json')) {
      body = truncateToBytes(await res.text(), maxBytes)
    }
    if (status >= 500) {
      return { ok: false, status, reason: `HTTP ${status}` }
    }
    if (hasServerErrorMarker(body)) {
      return { ok: false, status, reason: `erreur serveur détectée dans la page (HTTP ${status})` }
    }
    return { ok: true, status, reason: null }
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    const reason = error instanceof Error && error.name === 'AbortError' ? 'délai dépassé' : message
    return { ok: false, status: null, reason }
  } finally {
    clearTimeout(timer)
  }
}
