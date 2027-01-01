/**
 * Ligne de déploiement : Dépôt → Build → En ligne.
 *
 * Traduit le statut enregistré en trois segments, sans rien supposer de plus.
 * Deux points viennent du worker (`src/worker.ts`) :
 * - le statut `deploying` est posé dès que l'hébergement accepte le build. La construction
 *   a donc lieu pendant ce statut : le segment « Build » reste actif jusqu'à `live` ;
 * - l'étape d'un échec n'est pas enregistrée. On sait seulement si l'hébergement avait
 *   accepté le build (`coolifyBuildId`) : avant, l'arrêt est côté dépôt ; après, côté build.
 */
export type LineSegment = 'todo' | 'active' | 'done' | 'failed'
export type LineSegments = readonly [LineSegment, LineSegment, LineSegment]

export function deploymentLine(status: string, buildStarted: boolean): LineSegments {
  switch (status) {
    case 'analyzing':
    case 'provisioning':
      return ['active', 'todo', 'todo']
    case 'building':
    case 'deploying':
      return ['done', 'active', 'todo']
    case 'live':
      return ['done', 'done', 'done']
    case 'failed':
      return buildStarted ? ['done', 'failed', 'todo'] : ['failed', 'todo', 'todo']
    default:
      // En file, annulé ou statut inconnu : aucune étape n'est affirmée.
      return ['todo', 'todo', 'todo']
  }
}

export const SEGMENT_LABELS: Record<LineSegment, string> = {
  todo: 'À venir',
  active: 'En cours',
  done: 'Terminé',
  failed: 'Arrêté ici',
}
