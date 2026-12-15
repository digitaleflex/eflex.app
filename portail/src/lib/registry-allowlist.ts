/**
 * Allowlist des registres Docker (issue #347) : fusionne les registres publics
 * par défaut, `EFLEX_ALLOWED_REGISTRIES` et la liste administrable stockée dans
 * `PlatformSetting` (`security.allowed_registries`, tableau JSON d'hôtes).
 *
 * Toute entrée est renormalisée à la lecture (`normalizeRegistryHost`) : une
 * valeur interne (`localhost`, IP, `.local`, `.internal`…) enregistrée en base
 * ne peut jamais ouvrir un registre local. Ce module est serveur uniquement.
 */
import { prisma } from '@/lib/prisma'
import {
  allowedRegistryHosts,
  isValidDockerImageRef,
  normalizeRegistryHost,
  normalizeRegistryHosts,
} from '@/lib/docker-image-ref'

/** Clé `PlatformSetting` de la liste administrable (tableau JSON d'hôtes). */
export const REGISTRY_ALLOWLIST_SETTING_KEY = 'security.allowed_registries'

/** Garde-fou : une allowlist illimitée n'a pas de sens et alourdit chaque validation. */
export const MAX_REGISTRY_HOSTS = 50

export type RegistryListResult = { ok: true; value: string[] } | { ok: false; error: string }

/**
 * Valide une liste venue du client. Les lignes vides sont ignorées ; chaque
 * entrée est normalisée (minuscules, port retiré) et une entrée interne est
 * refusée avec un message actionnable.
 */
export function parseRegistryListInput(input: unknown): RegistryListResult {
  if (!Array.isArray(input)) {
    return { ok: false, error: 'La liste des registres doit être un tableau de noms d’hôtes.' }
  }

  const entries: string[] = []
  for (const raw of input) {
    if (typeof raw !== 'string') {
      return { ok: false, error: 'Chaque registre doit être un nom d’hôte texte.' }
    }
    const entry = raw.trim()
    if (entry.length === 0) continue
    if (entry.length > 253) {
      return {
        ok: false,
        error: `Registre trop long : « ${entry.slice(0, 40)}… ». Un nom d’hôte fait 253 caractères maximum.`,
      }
    }
    if (normalizeRegistryHost(entry) === null) {
      return {
        ok: false,
        error: `Registre refusé : « ${entry} ». Indiquez un nom d’hôte public, sans schéma ni port (ex. registry.example.com) : localhost, les adresses IP et les domaines internes (.local, .internal, .lan…) ne sont jamais autorisés.`,
      }
    }
    entries.push(entry)
  }

  const value = normalizeRegistryHosts(entries)
  if (value.length > MAX_REGISTRY_HOSTS) {
    return { ok: false, error: `Trop de registres : ${MAX_REGISTRY_HOSTS} maximum.` }
  }
  return { ok: true, value }
}

/**
 * Liste stockée en base, normalisée. Toute entrée interne est écartée ici : le
 * contenu de la base n'est jamais utilisé tel quel.
 */
export async function readStoredRegistryHosts(): Promise<string[]> {
  try {
    const row = await prisma.platformSetting.findUnique({
      where: { key: REGISTRY_ALLOWLIST_SETTING_KEY },
      select: { value: true },
    })
    if (!row) return []
    const parsed: unknown = JSON.parse(row.value)
    return Array.isArray(parsed) ? normalizeRegistryHosts(parsed).slice(0, MAX_REGISTRY_HOSTS) : []
  } catch {
    // Base indisponible ou JSON corrompu : on retombe sur les défauts publics.
    return []
  }
}

/** Écrit la liste (tableau JSON) et renvoie la valeur normalisée écrite. */
export async function writeStoredRegistryHosts(hosts: readonly string[]): Promise<string[]> {
  const value = normalizeRegistryHosts(hosts).slice(0, MAX_REGISTRY_HOSTS)
  const serialized = JSON.stringify(value)
  await prisma.platformSetting.upsert({
    where: { key: REGISTRY_ALLOWLIST_SETTING_KEY },
    create: { key: REGISTRY_ALLOWLIST_SETTING_KEY, value: serialized },
    update: { value: serialized },
  })
  return value
}

/** Allowlist effective : défauts publics + environnement + réglage en base. */
export function buildAllowedRegistryHosts(
  stored: readonly unknown[],
  env: Record<string, string | undefined> = process.env,
): ReadonlySet<string> {
  return new Set([...allowedRegistryHosts(env), ...normalizeRegistryHosts(stored)])
}

/** Comme `buildAllowedRegistryHosts`, en lisant la liste stockée en base. */
export async function resolveAllowedRegistryHosts(
  env: Record<string, string | undefined> = process.env,
): Promise<ReadonlySet<string>> {
  return buildAllowedRegistryHosts(await readStoredRegistryHosts(), env)
}

/** Valide une référence d'image contre l'allowlist effective (environnement + base). */
export async function isAllowedDockerImageRef(
  value: string,
  env: Record<string, string | undefined> = process.env,
): Promise<boolean> {
  return isValidDockerImageRef(value, await resolveAllowedRegistryHosts(env))
}
