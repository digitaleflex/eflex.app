/**
 * Règles pures de l'accompagnement d'agence (#336, MIG-5). Module sans import :
 * importable côté client (formulaire de l'équipe) comme côté serveur (routes,
 * contrôle d'accès). La logique avec base de données vit dans
 * `lib/accompaniment.ts`.
 */

/** Rôle accordé à l'accompagnant : il gère projets et membres, sans supprimer l'organisation. */
export const ACCOMPANIMENT_ROLE = 'admin' as const

/** Durée proposée par défaut dans l'interface (jours). */
export const ACCOMPANIMENT_DEFAULT_DAYS = 30

/** Durée minimale acceptée (jours). */
export const ACCOMPANIMENT_MIN_DAYS = 1

/** Durée maximale acceptée (jours) : un accompagnement ne devient jamais permanent. */
export const ACCOMPANIMENT_MAX_DAYS = 90

/** Durées proposées dans l'interface. */
export const ACCOMPANIMENT_DURATION_CHOICES = [15, 30, 60, 90] as const

/** Valide une durée demandée (formulaire ou API). */
export function validateAccompanimentDays(value: unknown): { ok: true; days: number } | { ok: false; error: string } {
  const days = typeof value === 'undefined' ? ACCOMPANIMENT_DEFAULT_DAYS : value
  if (typeof days !== 'number' || !Number.isInteger(days)) {
    return { ok: false, error: 'La durée doit être un nombre entier de jours.' }
  }
  if (days < ACCOMPANIMENT_MIN_DAYS || days > ACCOMPANIMENT_MAX_DAYS) {
    return { ok: false, error: `La durée doit être comprise entre ${ACCOMPANIMENT_MIN_DAYS} et ${ACCOMPANIMENT_MAX_DAYS} jours.` }
  }
  return { ok: true, days }
}

/** Échéance correspondant à une durée, à partir de `now` (injectable pour les tests). */
export function accompanimentExpiresAt(days: number, now: Date = new Date()): Date {
  return new Date(now.getTime() + days * 86_400_000)
}

/** Vrai quand l'appartenance est expirée à `now`. */
export function isAccompanimentExpired(expiresAt: Date | null | undefined, now: Date = new Date()): boolean {
  if (!expiresAt) return false
  return expiresAt.getTime() <= now.getTime()
}

/** Vrai quand la ligne porte un accompagnement à durée limitée (expiré ou non). */
export function isAccompanimentMember(row: { expiresAt: Date | null }): boolean {
  return row.expiresAt !== null
}

/** Seul le propriétaire peut accorder ou révoquer un accompagnement. */
export const canGrantAccompaniment = (role: string): boolean => role === 'owner'

/** Clause Prisma : appartenances encore valides (permanentes ou non échues). */
export function activeMembershipClause(now: Date = new Date()) {
  return { OR: [{ expiresAt: null }, { expiresAt: { gt: now } }] }
}
