import { prisma } from '@/lib/prisma'
import { notify } from '@/lib/notifications'

type CounterMap = Map<string, number>

export interface RouterErrorSample {
  router: string
  code: string
  value: number
}

export interface AbuseSpike {
  projectId: string
  router: string
  status5xx: number
  status429: number
}

const METRIC_NAME = 'traefik_router_requests_total'

/** Parse les lignes Prometheus `traefik_router_requests_total{...} <value>`. */
export function parseTraefikRouterRequests(text: string): RouterErrorSample[] {
  const out: RouterErrorSample[] = []
  for (const raw of text.split('\n')) {
    const line = raw.trim()
    if (!line || line.startsWith('#') || !line.startsWith(METRIC_NAME)) continue
    // traefik_router_requests_total{code="500",...,router="foo@docker",...} 42
    const braceStart = line.indexOf('{')
    const braceEnd = line.indexOf('}', braceStart + 1)
    if (braceStart === -1 || braceEnd === -1) continue
    const labelsRaw = line.slice(braceStart + 1, braceEnd)
    const valueRaw = line.slice(braceEnd + 1).trim().split(/\s+/)[0] ?? ''
    const value = Number.parseFloat(valueRaw)
    if (!Number.isFinite(value) || value < 0) continue

    const labels = parseLabels(labelsRaw)
    const router = labels.router
    const code = labels.code
    if (!router || !code) continue
    out.push({ router, code, value })
  }
  return out
}

function parseLabels(raw: string): Record<string, string> {
  const labels: Record<string, string> = {}
  // labels Prometheus: key="value",key2="value2" (valeurs échappées simples)
  const re = /([a-zA-Z_][a-zA-Z0-9_]*)="((?:\\.|[^"\\])*)"/g
  let m: RegExpExecArray | null
  while ((m = re.exec(raw)) !== null) {
    labels[m[1]!] = m[2]!.replace(/\\([\\n"])/g, '$1')
  }
  return labels
}

/** Extrait l'id de projet EFLEX d'un nom de routeur Traefik (`<projectId>-app@docker`). */
export function projectIdFromRouter(router: string): string | null {
  const name = router.replace(/@.*$/, '')
  if (!name.endsWith('-app')) return null
  const id = name.slice(0, -4)
  // cuid/uuid-like: alphanum + tirets, longueur raisonnable
  if (!/^[a-z0-9][a-z0-9-]{8,}$/i.test(id)) return null
  return id
}

/** Agrège les compteurs 5xx/429 par routeur EFLEX. */
export function aggregateErrorCounters(samples: RouterErrorSample[]): CounterMap {
  const counters: CounterMap = new Map()
  for (const s of samples) {
    if (!projectIdFromRouter(s.router)) continue
    const codeNum = Number.parseInt(s.code, 10)
    const is5xx = codeNum >= 500 && codeNum <= 599
    const is429 = codeNum === 429
    if (!is5xx && !is429) continue
    const key = `${s.router}|${is5xx ? '5xx' : '429'}`
    counters.set(key, (counters.get(key) ?? 0) + s.value)
  }
  return counters
}

/** Calcule les deltas entre deux scrapes et renvoie les pics au-dessus du seuil. */
export function detectAbuseSpikes(
  previous: CounterMap,
  current: CounterMap,
  thresholds: { status5xx: number; status429: number },
): AbuseSpike[] {
  const routers = new Set<string>()
  for (const key of current.keys()) routers.add(key.split('|')[0]!)
  const spikes: AbuseSpike[] = []
  for (const router of routers) {
    const projectId = projectIdFromRouter(router)
    if (!projectId) continue
    const delta5xx = delta(previous, current, `${router}|5xx`)
    const delta429 = delta(previous, current, `${router}|429`)
    if (delta5xx >= thresholds.status5xx || delta429 >= thresholds.status429) {
      spikes.push({ projectId, router, status5xx: delta5xx, status429: delta429 })
    }
  }
  return spikes
}

function delta(previous: CounterMap, current: CounterMap, key: string): number {
  const prev = previous.get(key)
  const cur = current.get(key) ?? 0
  if (prev === undefined) return 0 // premier scrape : pas d'alerte sur l'historique cumulé
  const d = cur - prev
  return d > 0 ? d : 0
}

export function formatSpikeMessage(spike: AbuseSpike): string {
  const parts: string[] = []
  if (spike.status5xx > 0) parts.push(`${spike.status5xx} réponse(s) 5xx`)
  if (spike.status429 > 0) parts.push(`${spike.status429} réponse(s) 429`)
  return parts.join(' et ')
}

// --- runtime (worker) ---

let previousCounters: CounterMap | null = null
let running = false

function thresholdsFromEnv(env: Record<string, string | undefined> = process.env) {
  const read = (name: string, fallback: number) => {
    const n = Number.parseInt(env[name] ?? '', 10)
    return Number.isFinite(n) && n > 0 ? n : fallback
  }
  return { status5xx: read('TRAEFIK_ABUSE_5XX_THRESHOLD', 30), status429: read('TRAEFIK_ABUSE_429_THRESHOLD', 60) }
}

export async function runTraefikAbuseAlertCheck(env: Record<string, string | undefined> = process.env): Promise<void> {
  const url = env.TRAEFIK_METRICS_URL?.trim()
  if (!url) return
  if (running) return
  running = true
  try {
    const headers: Record<string, string> = { accept: 'text/plain' }
    const auth = env.TRAEFIK_METRICS_AUTH_HEADER?.trim()
    if (auth) headers.authorization = auth
    const response = await fetch(url, { headers, signal: AbortSignal.timeout(10_000) })
    if (!response.ok) {
      console.warn(`[eflex/traefik-abuse] métriques indisponibles (${response.status})`)
      return
    }
    const text = await response.text()
    const samples = parseTraefikRouterRequests(text)
    const current = aggregateErrorCounters(samples)

    if (previousCounters) {
      const spikes = detectAbuseSpikes(previousCounters, current, thresholdsFromEnv(env))
      for (const spike of spikes) {
        await notifySpike(spike)
      }
    }
    // Toujours mettre à jour le snapshot (même premier passage) pour mesurer le delta suivant.
    previousCounters = current
  } catch (error) {
    console.warn('[eflex/traefik-abuse] contrôle impossible', error)
  } finally {
    running = false
  }
}

async function notifySpike(spike: AbuseSpike): Promise<void> {
  const project = await prisma.project.findUnique({
    where: { id: spike.projectId },
    select: { id: true, name: true, organizationId: true },
  })
  if (!project) return
  const admins = await prisma.member.findMany({
    where: { organizationId: project.organizationId, role: { in: ['owner', 'admin'] } },
    select: { userId: true },
  })
  const window = new Date().toISOString().slice(0, 16) // déduplication par minute (fenêtre de scrape)
  await notify({
    userIds: admins.map((m) => m.userId),
    type: 'security.abuse_spike',
    title: `Pic d’erreurs détecté sur ${project.name}`,
    body: `Trafic anormal observé (${formatSpikeMessage(spike)}). La limitation de débit Traefik est active ; vérifiez l’application et ses journaux.`,
    href: `/dashboard/projects/${project.id}`,
    organizationId: project.organizationId,
    dedupeKey: `abuse-spike:${project.id}:${window}`,
  }).catch(() => {})
}

export function startTraefikAbuseAlertMaintenance(): void {
  const url = process.env.TRAEFIK_METRICS_URL?.trim()
  if (!url) return
  console.log('[eflex/traefik-abuse] surveillance des métriques Traefik activée')
  void runTraefikAbuseAlertCheck()
  const timer = setInterval(() => {
    void runTraefikAbuseAlertCheck()
  }, 60_000)
  timer.unref?.()
}

/** Test-only: réinitialise l'état en mémoire. */
export function _resetTraefikAbuseAlertState(): void {
  previousCounters = null
  running = false
}
