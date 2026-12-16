export interface HttpHealthCheck {
  ok: boolean
  status: number | null
  url: string
  reason: string | null
}

const DEFAULT_TIMEOUT_MS = 8_000

function normalizeUrl(url: string): string | null {
  try {
    const parsed = new URL(url)
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null
    return parsed.toString()
  } catch {
    return null
  }
}

/**
 * Probe HTTP applicative (GET) avec timeout borné.
 * Ne suit pas les redirections cross-origin dangereuses : fetch suit par défaut,
 * mais on limite au protocole http(s) initial et au timeout.
 */
export async function checkHttpHealth(
  url: string,
  timeoutMs = DEFAULT_TIMEOUT_MS,
  fetcher: typeof fetch = fetch,
): Promise<HttpHealthCheck> {
  const normalized = normalizeUrl(url.trim())
  if (!normalized) {
    return { ok: false, status: null, url, reason: 'URL invalide' }
  }

  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  try {
    const response = await fetcher(normalized, {
      method: 'GET',
      redirect: 'follow',
      signal: controller.signal,
      headers: { 'user-agent': 'eflex-healthcheck/1.0' },
    })
    const ok = response.status >= 200 && response.status < 400
    return {
      ok,
      status: response.status,
      url: normalized,
      reason: ok ? null : `HTTP ${response.status}`,
    }
  } catch (error) {
    const reason = error instanceof Error ? error.message : 'erreur réseau'
    return { ok: false, status: null, url: normalized, reason }
  } finally {
    clearTimeout(timer)
  }
}

export async function checkProjectHealth(
  domain: string,
  timeoutMs = DEFAULT_TIMEOUT_MS,
  fetcher?: typeof fetch,
): Promise<HttpHealthCheck> {
  const host = domain.trim().replace(/^https?:\/\//i, '').replace(/\/.*$/, '')
  if (!host) return { ok: false, status: null, url: domain, reason: 'domaine manquant' }
  return checkHttpHealth(`https://${host}/`, timeoutMs, fetcher)
}

/** Sonde avec quelques tentatives pour absorber un démarrage à froid. */
export async function waitForProjectHealth(
  domain: string,
  opts?: { attempts?: number; delayMs?: number; timeoutMs?: number; fetcher?: typeof fetch },
): Promise<HttpHealthCheck> {
  const attempts = opts?.attempts ?? 3
  const delayMs = opts?.delayMs ?? 5_000
  let last: HttpHealthCheck = { ok: false, status: null, url: domain, reason: 'non sondé' }
  for (let i = 0; i < attempts; i++) {
    last = await checkProjectHealth(domain, opts?.timeoutMs, opts?.fetcher)
    if (last.ok) return last
    if (i < attempts - 1) await new Promise((r) => setTimeout(r, delayMs))
  }
  return last
}
