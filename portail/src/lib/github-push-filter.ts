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
