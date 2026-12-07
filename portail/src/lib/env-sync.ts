/**
 * Poussée des variables d'environnement vers l'hébergement (worker).
 *
 * Un appel HTTP par variable : la boucle séquentielle historique coûte une
 * latence réseau par variable (pire avec le repli 409 → PATCH, soit deux
 * appels). Cette version garde le même contrat d'erreur mais fait voler
 * plusieurs écritures à la fois, avec une concurrence bornée et un échec
 * rapide à la première erreur.
 */
import { setEnvironmentVariable } from '@/lib/coolify'

/** Une écriture vers l'hébergement : `buildtime` = variable de build (Nixpacks). */
export interface EnvSyncEntry {
  key: string
  value: string
  buildtime?: boolean
}

/** Première écriture en échec : la clé fautive est conservée pour le message. */
export interface EnvSyncError {
  key: string
  message: string
}

/** Envoi unitaire injectable (tests) ; même signature que `setEnvironmentVariable`. */
export type EnvSender = (
  appId: string,
  key: string,
  value: string,
  buildtime?: boolean,
) => Promise<{ ok: boolean } | { error: string }>

/** Écritures simultanées maximales vers l'API d'hébergement. */
export const ENV_SYNC_CONCURRENCY = 5

export async function pushEnvironmentVariables(
  appId: string,
  entries: Array<EnvSyncEntry>,
  sender: EnvSender = setEnvironmentVariable,
  concurrency: number = ENV_SYNC_CONCURRENCY,
): Promise<{ ok: true } | { error: EnvSyncError }> {
  const queue = [...entries]
  let firstError: EnvSyncError | null = null
  const workerCount = Math.max(1, Math.min(concurrency, queue.length))
  const workers = Array.from({ length: workerCount }, async () => {
    for (let entry = queue.shift(); entry !== undefined; entry = queue.shift()) {
      if (firstError) return
      const result = await sender(appId, entry.key, entry.value, entry.buildtime === true)
      if ('error' in result && !firstError) {
        firstError = { key: entry.key, message: result.error }
        return
      }
    }
  })
  await Promise.all(workers)
  if (firstError) return { error: firstError }
  return { ok: true }
}
