/**
 * Corrélation push GitHub → projets (pur, testable). Utilisé par
 * `POST /api/webhooks/github` : un push ne doit déployer que les projets qui
 * correspondent **exactement** au dépôt, jamais un homonyme approchant.
 */

/** SHA « nul » envoyé par GitHub pour une référence supprimée : rien à déployer. */
export const NULL_SHA = '0'.repeat(40)

/** Normalise `owner/repo` pour une comparaison exacte (GitHub est insensible à la casse). */
export function normalizeRepoFullName(value: string | null | undefined): string {
  return (value ?? '').trim().toLowerCase()
}

/**
 * Vrai si le push doit être ignoré sans déploiement : branche supprimée
 * (`deleted: true`) ou SHA nul (`after` à zéro, suppression de référence).
 */
export function isDeletedPush(payload: { deleted?: boolean; after?: string }): boolean {
  if (payload.deleted === true) return true
  const after = (payload.after ?? '').trim().toLowerCase()
  return after === NULL_SHA
}

/**
 * Vrai si le projet correspond au dépôt du push : comparaison exacte sur
 * `repoFullName` normalisé, avec repli sur l'URL du dépôt pour les projets
 * historiques sans `repoFullName`. Quand l'installation GitHub est renseignée
 * des deux côtés, elle doit correspondre (une App partagée peut voir des
 * dépôts homonymes sur plusieurs installations).
 */
export function matchesPushProject(
  project: { repoFullName?: string | null; repoUrl?: string | null; installationId?: string | null },
  normalizedFullName: string,
  installationId: string | null,
): boolean {
  if (!normalizedFullName) return false
  const stored = normalizeRepoFullName(project.repoFullName)
  const repoUrl = (project.repoUrl ?? '').trim().toLowerCase()
  const urlMatches =
    repoUrl === `https://github.com/${normalizedFullName}` ||
    repoUrl === `https://github.com/${normalizedFullName}.git` ||
    repoUrl === `git@github.com:${normalizedFullName}.git` ||
    repoUrl.endsWith(`github.com/${normalizedFullName}`) ||
    repoUrl.endsWith(`github.com/${normalizedFullName}.git`)
  if (stored !== normalizedFullName && !urlMatches) return false
  if (installationId && project.installationId && project.installationId !== installationId) return false
  return true
}

/** Longueur maximale conservée d'un message de commit (borne de stockage). */
export const COMMIT_MESSAGE_MAX_LENGTH = 2000

/**
 * Message du commit poussé (`head_commit.message`, repli sur le premier
 * commit listé). Null si absent ou non textuel : l'affichage se replie alors
 * sur le SHA court.
 */
export function headCommitMessage(payload: {
  head_commit?: { message?: unknown } | null
  commits?: Array<{ message?: unknown }> | null
}): string | null {
  const candidates = [payload.head_commit?.message, payload.commits?.[0]?.message]
  for (const candidate of candidates) {
    if (typeof candidate === 'string' && candidate.trim()) {
      return candidate.trim().slice(0, COMMIT_MESSAGE_MAX_LENGTH)
    }
  }
  return null
}

/** Première ligne d'un message de commit, bornée pour l'affichage carte. */
export function commitFirstLine(message: string, maxLength = 120): string {
  const first = message.split('\n', 1)[0]?.trim() ?? ''
  return first.length > maxLength ? `${first.slice(0, maxLength - 1).trimEnd()}…` : first
}
