import IORedis, { type Redis } from 'ioredis'

let client: Redis | null | undefined

function redis(): Redis | null {
  if (client !== undefined) return client
  const url = process.env.REDIS_URL?.trim()
  if (!url) {
    client = null
    return client
  }
  client = new IORedis(url, { maxRetriesPerRequest: 1, enableReadyCheck: false, lazyConnect: false })
  client.on('error', () => {
    // Les verrous ne doivent jamais faire tomber le processus.
  })
  return client
}

/**
 * Exécute `fn` seulement si le verrou distribué Redis est acquis.
 * Sans Redis, exécute `fn` (mode mono-instance, comportement historique).
 * Le verrou expire automatiquement (TTL) pour éviter un blocage définitif.
 */
export async function withDistributedLock<T>(
  name: string,
  ttlMs: number,
  fn: () => Promise<T>,
): Promise<T | null> {
  const r = redis()
  if (!r) return fn()

  const key = `eflex:lock:${name}`
  const token = `${process.pid}:${Date.now()}:${Math.random().toString(36).slice(2)}`
  let acquired = false
  try {
    const res = await r.set(key, token, 'PX', ttlMs, 'NX')
    acquired = res === 'OK'
  } catch {
    // Redis indisponible : on préfère exécuter la tâche (idempotente) plutôt que la perdre.
    return fn()
  }
  if (!acquired) return null

  try {
    return await fn()
  } finally {
    // Libération best-effort, uniquement si on possède encore le verrou.
    try {
      const current = await r.get(key)
      if (current === token) await r.del(key)
    } catch {
      // TTL fera le ménage.
    }
  }
}

/** Test-only. */
export function _resetDistributedLockClient(): void {
  client = undefined
}
