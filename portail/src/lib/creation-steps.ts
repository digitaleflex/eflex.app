// État d'avancement du parcours de création (`/dashboard/new`), en miroir des
// cartes « Étape 1 » à « Étape 4 » de `app/dashboard/new/page.tsx`.
// Fonction pure : toute la logique de `StepIndicator` vit ici et est couverte
// par `creation-steps.test.ts`. Le contrat : chaque numéro d'étape affiché en
// haut de page correspond à une carte affichée plus bas, et aucune étape
// n'est marquée terminée avant que l'utilisateur l'ait franchie.

export type CreationSourceMode = 'git' | 'image'

export interface CreationProgress {
  /** Une analyse a abouti (mode dépôt). */
  analyzed: boolean
  /** Un plan est sélectionné (analyse non vide, stack connue). */
  planSelected: boolean
  /** Tout est prêt : le bouton « Démarrer le déploiement » est actif. */
  ready: boolean
}

/**
 * Étape courante (1..4) :
 * - mode dépôt : 1 tant qu'aucune analyse n'a abouti, 2 quand l'analyse attend
 *   encore un choix (monorepo, stack inconnue), 3 pendant la configuration,
 *   4 quand le déploiement peut démarrer ;
 * - mode image : le choix de la source est déjà fait par l'utilisateur (clic
 *   explicite), donc 2 pendant la saisie de l'image puis 4 quand tout est
 *   prêt — la configuration des variables reste facultative.
 */
export function creationStep(
  sourceMode: CreationSourceMode,
  progress: CreationProgress,
): 1 | 2 | 3 | 4 {
  if (sourceMode === 'image') return progress.ready ? 4 : 2
  if (!progress.analyzed) return 1
  if (!progress.planSelected) return 2
  return progress.ready ? 4 : 3
}
