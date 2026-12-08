/**
 * Suivi de migration par projet (MIG-4, #335) : pur et testable.
 *
 * Chaque étape n'est « faite » que sur preuve (déploiement `live`, domaine
 * `verifiedAt`, sonde reçue). Aucune donnée devinée : les libellés disent ce
 * qui est mesuré (« Variables configurées », pas « importées »).
 */

export type MigrationStepId = 'repo' | 'env' | 'first-deploy' | 'domain' | 'cutover' | 'monitoring'

export type MigrationStepStatus = 'done' | 'todo'

export interface MigrationStep {
  id: MigrationStepId
  label: string
  status: MigrationStepStatus
  /** Preuve ou blocage, en une phrase (dates, hôtes, comptes — jamais de secret). */
  detail: string
  /** Où agir : une seule action par étape. */
  href: string
  /** Libellé du geste pour la prochaine action du projet. */
  actionLabel: string
}

export type MigrationOverall = 'todo' | 'doing' | 'done'

export interface ProjectMigrationState {
  projectId: string
  name: string
  overall: MigrationOverall
  steps: MigrationStep[]
  /** Premier geste restant, null si tout est fait. */
  nextAction: { label: string; href: string } | null
}

export interface MigrationProjectInput {
  projectId: string
  name: string
  repoUrl: string | null
  envVarCount: number
  /** Date du premier déploiement `live`, null si aucun. */
  firstLiveAt: Date | null
  domains: Array<{
    hostname: string
    verifiedAt: Date | null
    tlsValid: boolean | null
    tlsCheckedAt: Date | null
  }>
  monitors: Array<{ enabled: boolean; lastStatus: string; lastCheckedAt: Date | null }>
}

export type MigrationFilter = 'all' | 'todo' | 'doing' | 'done'

const PROJECT_URL = (projectId: string, suffix: string) => `/dashboard/projects/${projectId}${suffix}`

function shortRepo(repoUrl: string | null): string {
  if (!repoUrl) return 'aucun dépôt'
  const match = repoUrl.match(/github\.com[/:]([^/]+\/[^/]+?)(?:\.git)?$/i)
  return match?.[1] ?? repoUrl
}

function dateFr(date: Date): string {
  return date.toLocaleDateString('fr-FR', { dateStyle: 'medium' })
}

/**
 * État de migration d'un projet. Règle de synthèse : `done` si tout est fait,
 * `doing` dès qu'un déploiement a réussi, `todo` sinon (projet à migrer).
 */
export function projectMigrationState(input: MigrationProjectInput): ProjectMigrationState {
  const verifiedDomains = input.domains.filter((domain) => domain.verifiedAt !== null)
  const cutoverDomains = verifiedDomains.filter((domain) => domain.tlsValid === true)
  const activeMonitors = input.monitors.filter(
    (monitor) => monitor.enabled && monitor.lastStatus === 'up' && monitor.lastCheckedAt !== null,
  )

  const steps: MigrationStep[] = [
    {
      id: 'repo',
      label: 'Dépôt connecté',
      status: input.repoUrl ? 'done' : 'todo',
      detail: input.repoUrl ? shortRepo(input.repoUrl) : 'Aucun dépôt relié au projet.',
      href: PROJECT_URL(input.projectId, '/settings'),
      actionLabel: 'Connecter un dépôt',
    },
    {
      id: 'env',
      label: 'Variables configurées',
      status: input.envVarCount > 0 ? 'done' : 'todo',
      detail:
        input.envVarCount > 0
          ? `${input.envVarCount} variable${input.envVarCount > 1 ? 's' : ''} chiffrée${input.envVarCount > 1 ? 's' : ''}`
          : 'Aucune variable : ajoutez celles de l’application (ou importez-les depuis Vercel).',
      href: PROJECT_URL(input.projectId, '/settings#variables'),
      actionLabel: 'Configurer les variables',
    },
    {
      id: 'first-deploy',
      label: 'Premier déploiement réussi',
      status: input.firstLiveAt ? 'done' : 'todo',
      detail: input.firstLiveAt
        ? `En ligne depuis le ${dateFr(input.firstLiveAt)}`
        : 'Aucun déploiement en ligne pour l’instant.',
      href: PROJECT_URL(input.projectId, '?tab=deployments'),
      actionLabel: 'Lancer un déploiement',
    },
    {
      id: 'domain',
      label: 'Domaine vérifié',
      status: verifiedDomains.length > 0 ? 'done' : 'todo',
      detail:
        verifiedDomains.length > 0
          ? verifiedDomains.map((domain) => `${domain.hostname} (vérifié le ${dateFr(domain.verifiedAt!)})`).join(', ')
          : 'Ajoutez le domaine de production puis créez l’enregistrement DNS indiqué.',
      href: PROJECT_URL(input.projectId, '/settings#domaines'),
      actionLabel: 'Ajouter un domaine',
    },
    {
      id: 'cutover',
      label: 'Bascule DNS effectuée',
      status: cutoverDomains.length > 0 ? 'done' : 'todo',
      detail:
        cutoverDomains.length > 0
          ? `Certificat valide pour ${cutoverDomains.map((domain) => domain.hostname).join(', ')}`
          : verifiedDomains.length > 0
            ? 'DNS vérifié mais certificat pas encore valide : relancez un déploiement.'
            : 'Prouvée par un certificat valide après la bascule DNS.',
      href: PROJECT_URL(
        input.projectId,
        verifiedDomains.length > 0 ? '?tab=deployments' : '/settings#domaines',
      ),
      actionLabel: verifiedDomains.length > 0 ? 'Relancer un déploiement' : 'Préparer la bascule',
    },
    {
      id: 'monitoring',
      label: 'Surveillance active',
      status: activeMonitors.length > 0 ? 'done' : 'todo',
      detail:
        activeMonitors.length > 0
          ? `Sonde reçue${activeMonitors[0]!.lastCheckedAt ? ` le ${dateFr(activeMonitors[0]!.lastCheckedAt!)}` : ''}`
          : 'Aucune sonde reçue : activez la surveillance du site.',
      href: PROJECT_URL(input.projectId, ''),
      actionLabel: 'Activer la surveillance',
    },
  ]

  const doneCount = steps.filter((step) => step.status === 'done').length
  const overall: MigrationOverall =
    doneCount === steps.length ? 'done' : input.firstLiveAt ? 'doing' : 'todo'
  const next = steps.find((step) => step.status === 'todo') ?? null

  return {
    projectId: input.projectId,
    name: input.name,
    overall,
    steps,
    nextAction: next ? { label: next.actionLabel, href: next.href } : null,
  }
}

/** Filtre « à migrer / en cours / terminé » du tableau de suivi. */
export function filterMigrationStates(
  states: ProjectMigrationState[],
  filter: MigrationFilter,
): ProjectMigrationState[] {
  if (filter === 'all') return states
  return states.filter((state) => state.overall === filter)
}
