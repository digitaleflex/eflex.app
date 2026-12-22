import { PLANS, type PlanId } from '@/lib/plans'

export type EnforcementStatus = 'not_enforced' | 'configured' | 'unknown'

export interface ExecutionResourceProfile {
  /** Identifiant stable du profil (actuellement commun à tous les plans). */
  id: string
  label: string
  /** Limite CPU par application, telle qu'appliquée par la plateforme (null = non imposée). */
  cpuLimit: string | null
  /** Limite mémoire par application, telle qu'appliquée par la plateforme (null = non imposée). */
  memoryLimit: string | null
  /** Limite de disque par application, telle qu'appliquée par la plateforme (null = non imposée). */
  diskLimit: string | null
  /** État réel de l'application des limites côté plateforme/hébergement. */
  enforcement: EnforcementStatus
  /** Résumé factuel affichable dans l'interface (français). */
  summary: string
  /** Détails factuels (sources/conditions). */
  details: string[]
  /** Comportement attendu en cas de dépassement des ressources de l'hébergement (factuel). */
  overageBehavior: string[]
  /** Ce qui reste à faire pour une application réelle par plan. */
  remainingWork: string[]
}

function limitsEnforcedByConfig(env: Record<string, string | undefined> = process.env): boolean {
  return env.EFLEX_ENFORCE_PLAN_LIMITS === '1'
}

const SHARED_HOSTING_PROFILE: ExecutionResourceProfile = {
  id: 'shared-hosting',
  label: 'Hébergement partagé (profil commun)',
  cpuLimit: null,
  memoryLimit: null,
  diskLimit: null,
  enforcement: 'not_enforced',
  summary:
    'Aucune limite CPU, mémoire ou disque par application n’est imposée par le plan dans la plateforme.',
  details: [
    'Les applications s’exécutent sur la capacité de l’hébergement configuré (Coolify/serveur).',
    'Le portail ne configure pas, pour le moment, de quotas CPU/mémoire/disque dédiés par application ni différenciés par plan.',
    'Les relevés CPU/mémoire affichés ailleurs sont des mesures instantanées quand l’hébergement les expose ; ils ne constituent pas une limite appliquée.',
  ],
  overageBehavior: [
    'CPU : en cas de forte contention sur l’hôte, le temps processeur peut être partagé ou réduit (ralentissements possibles). Le comportement exact dépend de la configuration de l’hôte et du moteur de conteneurs.',
    'Mémoire : si un conteneur dépasse la mémoire disponible qui lui est allouée par l’hôte/le moteur, il peut être arrêté (OOM kill) puis redémarré selon la politique de redémarrage. Aucun seuil garanti n’est défini par le plan dans la plateforme.',
    'Disque : en cas de saturation du stockage de l’hôte ou des volumes, les écritures peuvent échouer et l’application peut se dégrader. Le comportement exact dépend de l’infrastructure.',
  ],
  remainingWork: [
    'Définir et appliquer des profils de ressources par plan côté hébergement (Coolify/infra).',
    'Exposer et faire respecter des limites CPU/mémoire/disque par application lorsque l’infrastructure le permet.',
    'Aligner la facturation et l’interface sur les limites réellement configurées et mesurables.',
  ],
}

function formatCpu(value: number): string {
  return Number.isInteger(value) ? `${value} vCPU` : `${value} vCPU`
}

function formatMemory(mb: number): string {
  return mb >= 1024 && mb % 1024 === 0 ? `${mb / 1024} Go` : `${mb} Mo`
}

/** Profil de ressources d’exécution connu pour un plan. */
export function executionResourcesForPlan(planId: PlanId): ExecutionResourceProfile {
  const plan = PLANS[planId] ?? PLANS.free
  if (!limitsEnforcedByConfig()) return SHARED_HOSTING_PROFILE
  return {
    id: `plan-${planId}`,
    label: `Forfait ${plan.label}`,
    cpuLimit: formatCpu(plan.maxCpus),
    memoryLimit: formatMemory(plan.maxMemoryMb),
    diskLimit: null,
    enforcement: 'configured',
    summary:
      `Des limites CPU et mémoire par défaut sont appliquées au déploiement selon le forfait (${formatMemory(plan.maxMemoryMb)} / ${formatCpu(plan.maxCpus)}).`,
    details: [
      'Les limites CPU/mémoire sont poussées vers l’hébergement (Coolify) au déploiement quand EFLEX_ENFORCE_PLAN_LIMITS=1.',
      'Une limite déjà configurée sur l’application n’est jamais écrasée.',
      'Aucun quota disque par application n’est imposé par la plateforme à ce stade.',
      'La réalité dépend de la prise en charge effective par l’hébergement cible (validation opérationnelle requise).',
    ],
    overageBehavior: [
      `CPU : limité au plafond du forfait (${formatCpu(plan.maxCpus)}). Au-delà, le conteneur est bridé (ralentissements).`,
      `Mémoire : limité au plafond du forfait (${formatMemory(plan.maxMemoryMb)}). Un dépassement peut provoquer un arrêt OOM puis un redémarrage selon la politique de redémarrage.`,
      'Disque : en cas de saturation du stockage de l’hôte/volume, les écritures peuvent échouer (pas de quota disque par application imposé par le plan).',
    ],
    remainingWork: [
      'Valider l’effet réel sur un Coolify de production (builds, OOM, redémarrages) puis conserver EFLEX_ENFORCE_PLAN_LIMITS=1.',
      'Ajouter un quota disque/build et une alerte d’usage à 80 %.',
      'Mesurer l’usage réel (pas seulement les limites configurées).',
    ],
  }
}

/** Indique si un profil différencié par plan est effectivement appliqué. */
export function hasPerPlanExecutionEnforcement(): boolean {
  return limitsEnforcedByConfig()
}
