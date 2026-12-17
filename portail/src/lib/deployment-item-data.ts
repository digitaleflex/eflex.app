import { diagnoseFailure, type Diagnosis } from '@/lib/deployment-diagnosis'
import { extractDeploymentHealthReport, type DeploymentHealthReport } from '@/lib/deployment-health-report'

/**
 * Données d'un déploiement transmises au composant client `DeploymentItem`.
 *
 * Le journal brut (`logsSummary`) n'en fait jamais partie : il est stocké sans masquage
 * et tout ce qui est passé à un composant client part dans la charge utile envoyée au
 * navigateur. Le diagnostic est donc calculé ici, côté serveur, et seul son résultat
 * (cause + action + noms des variables manquantes, jamais leurs valeurs) est transmis.
 * Le rapport de santé post-déploiement est extrait de la même façon (champs structurés,
 * jamais le journal brut). Les journaux lisibles passent par la route dédiée, qui masque
 * les secrets.
 */
export type DeploymentStage = {
  status: string
  at: string
}

export type DeploymentItemData = {
  id: string
  status: string
  commitSha: string
  createdAt: Date
  app: { id: string; name: string } | null
  diagnosis: Diagnosis | null
  /** Rapport post-déploiement (sonde HTTP/TLS) quand le worker l'a consigné. */
  healthReport: DeploymentHealthReport | null
}

export type DeploymentWithLogs = {
  id: string
  status: string
  commitSha: string
  createdAt: Date
  logsSummary: string | null
  app: { id: string; name: string } | null
}

/** Champs choisis un par un (jamais d'étalement) : aucun champ ajouté au `select` ne fuit. */
export function toDeploymentItemData(deployment: DeploymentWithLogs, projectId: string): DeploymentItemData {
  return {
    id: deployment.id,
    status: deployment.status,
    commitSha: deployment.commitSha,
    createdAt: deployment.createdAt,
    app: deployment.app ? { id: deployment.app.id, name: deployment.app.name } : null,
    diagnosis:
      deployment.status === 'failed'
        ? diagnoseFailure({ status: deployment.status, logs: deployment.logsSummary, projectId })
        : null,
    healthReport: extractDeploymentHealthReport(deployment.logsSummary),
  }
}
