/**
 * Worker de déploiement (issue 06). Tourne dans le processus du portail,
 * démarré par `src/instrumentation-node.ts` (via `src/instrumentation.ts`). BullMQ reprend automatiquement les
 * jobs « stalled » après un redémarrage, ce qui rend le pipeline résilient
 * sans second conteneur à maintenir.
 *
 * Chaque étape est **reprenable** : `coolifyAppId` est stocké dès sa création,
 * donc une reprise ne provoque jamais de doublon côté Coolify.
 */
import { inOrganizationNetwork } from '@/lib/org-network'
import { Worker, type Job } from 'bullmq'
import { prisma } from '@/lib/prisma'
import { decrypt } from '@/lib/crypto'
import { isDockerImagePlan, resolveDeploymentContext } from '@/lib/deployment-context'
import {
  buildProjectArtifacts,
  buildApplicationLabels,
  composeDomains,
  coolifyApplicationSettings,
  deploymentKind,
  dockerImageRef,
  isDockerImageSourcePlan,
  nixpacksRuntimeVariables,
  resolveDefaultBuildPack,
  persistentVolumesEnabled,
  safePersistentVolumes,
} from '@/lib/deploy-plan'
import { inspectCompose, type ComposeInspection } from '@/lib/compose-safety'
import { fetchRepositoryFile } from '@/lib/repo-file'
import { isTerminal, planStep, TERMINAL_STATUSES, type DeploymentStatus } from '@/lib/deployment-state'
import { parseGitHubUrl } from '@/lib/github-url'
import { resolveProjectToken } from '@/lib/git-credentials'
import { expireStaleDeployments, WATCHDOG_INTERVAL_MS } from '@/lib/deployment-watchdog'
import { startBillingMaintenance } from '@/lib/billing-renewal'
import { effectivePlan } from '@/lib/billing'
import { resourceCapsForPlan } from '@/lib/app-config-validation'
import { startAccompanimentMaintenance } from '@/lib/accompaniment'
import { startAnalyticsAlertsMaintenance } from '@/lib/analytics-alerts'
import { startDatabaseBackupMaintenance } from '@/lib/database-backups'
import { startSiteMonitoringMaintenance } from '@/lib/site-monitoring'
import { startBuildLogRetentionMaintenance } from '@/lib/deployment-log-retention'
import { startRetentionMaintenance } from '@/lib/retention'
import { startTraefikAbuseAlertMaintenance } from '@/lib/traefik-abuse-alert'
import { DEPLOYMENT_QUEUE, deploymentsQueue, enqueueDeployment, redisConnection } from '@/lib/queue'
import { reconcileDeploymentQueue, RECONCILE_INTERVAL_MS } from '@/lib/queue-reconcile'
import { COOLIFY_FAILED, COOLIFY_LIVE } from '@/lib/coolify-status'
import { announceDeploymentStatus } from '@/lib/deployment-events'
import { diagnoseFailure } from '@/lib/deployment-diagnosis'
import { createDeployKey, deleteDeployKey } from '@/lib/github-app'
import { persistCreatedAppId } from '@/lib/coolify-app-id'
import { generateDeployKeyPair } from '@/lib/ssh-key'
import { waitForTls } from '@/lib/tls'
import { waitForProjectHealth } from '@/lib/healthcheck'
import { pushEnvironmentVariables } from '@/lib/env-sync'
import { isCommitSha } from '@/lib/deployment-rollback'
import { collectProjectSecretValues, maskAndRedactSecrets } from '@/lib/log-lines'
import {
  cancelDeployment as cancelCoolifyDeployment,
  checkStorageAccess,
  createApplication,
  createDockerImageApplication,
  createPrivateKey,
  deployApplication,
  deleteApplication,
  ensureNoDuplicateEnvVars,
  deployApplicationCommit,
  ensureApplicationStorages,
  getApplicationAdvancedConfig,
  getDeploymentLogs,
  getDeploymentStatus,
  setApplicationLabels,
  updateApplication,
  updateApplicationAdvancedConfig,
  updateDockerImageApplication,
} from '@/lib/coolify'

const POLL_ATTEMPTS = 200
const POLL_DELAY_MS = 3_000
/** Taille max des journaux de build conservés par déploiement (masqués). Rétention : 30 jours (voir docs/operations/retention-logs.md). */
const MAX_LOGS = Math.max(4_000, Number.parseInt(process.env.DEPLOYMENT_LOG_MAX_CHARS ?? '262144', 10) || 262_144)


function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

function formatCpuLimit(cpus: number): string {
  return Number.isInteger(cpus) ? String(cpus) : String(cpus)
}

async function ensureDefaultResourceLimits(
  appId: string,
  organizationId: string,
): Promise<{ applied: string[]; error?: string }> {
  const plan = await effectivePlan(organizationId)
  const caps = resourceCapsForPlan(plan.id)
  const current = await getApplicationAdvancedConfig(appId)
  if ('error' in current) return { applied: [], error: current.error }

  const patch: Record<string, string> = {}
  if (!current.limitsMemory.trim()) patch.limitsMemory = `${caps.maxMemoryMb}m`
  if (!current.limitsCpus.trim()) patch.limitsCpus = formatCpuLimit(caps.maxCpus)
  // Sans swap explicite, on borne au même plafond que la mémoire (pas de swap overcommit).
  if (!current.limitsMemorySwap.trim() && (!current.limitsMemory.trim() || patch.limitsMemory)) {
    patch.limitsMemorySwap = patch.limitsMemory ?? current.limitsMemory
  }

  if (Object.keys(patch).length === 0) return { applied: [] }
  const updated = await updateApplicationAdvancedConfig(appId, patch)
  if ('error' in updated) return { applied: [], error: updated.error }
  return { applied: Object.keys(patch) }
}

/** Temps réel et notifications : prévient les membres de l'organisation (jamais bloquant). */
async function announce(
  deploymentId: string,
  status: string,
  previousStatus?: string,
): Promise<void> {
  try {
    const d = await prisma.deployment.findUnique({
      where: { id: deploymentId },
      select: {
        groupId: true,
        appId: true,
        logsSummary: true,
        app: { select: { name: true } },
        project: { select: { id: true, name: true, organizationId: true } },
      },
    })
    if (!d) return
    await announceDeploymentStatus({
      organizationId: d.project.organizationId,
      projectId: d.project.id,
      projectName: d.project.name,
      deploymentId,
      status,
      groupId: d.groupId,
      appId: d.appId,
      appName: d.app?.name ?? null,
      previousStatus,
      // Cause probable de l’échec, diagnostiquée sur les journaux déjà stockés
      // (jamais inventée : `diagnoseFailure` renvoie null sans motif reconnu).
      failureCause:
        status === 'failed'
          ? (diagnoseFailure({ status, logs: d.logsSummary, projectId: d.project.id })?.cause ?? null)
          : null,
    })
  } catch (error) {
    console.error('[eflex/worker] annonce du statut impossible :', error instanceof Error ? error.message : error)
  }
}

async function setStatus(id: string, next: DeploymentStatus): Promise<boolean> {
  const current = await prisma.deployment.findUnique({
    where: { id },
    select: { status: true, logsSummary: true },
  })
  if (!current) return false
  const plan = planStep(current.status, next)
  if (plan === 'blocked') return false
  if (plan === 'noop') {
    // Idempotence/reprise : l'étape est déjà atteinte (ou dépassée). On ne
    // régresse jamais et on ne ré-émet pas d'événement.
    return true
  }
  const transitionLine = `[transition] ${current.status} → ${next} (${new Date().toISOString()})`
  const logsSummary = [current.logsSummary, transitionLine]
    .filter((line): line is string => Boolean(line))
    .join('\n')
    .slice(-MAX_LOGS)
  // Mise à jour conditionnelle : une annulation concurrente gagne et la
  // transition du worker est abandonnée (jamais d'écrasement de `cancelled`).
  const updated = await prisma.deployment.updateMany({
    where: { id, status: current.status },
    data: { status: next, logsSummary },
  })
  if (updated.count !== 1) return false
  await announce(id, next, current.status)
  return true
}

/** Statut courant en base (null si le déploiement a disparu). */
async function currentStatus(id: string): Promise<string | null> {
  const deployment = await prisma.deployment.findUnique({ where: { id }, select: { status: true } })
  return deployment?.status ?? null
}

async function fail(id: string, message: string): Promise<void> {
  const current = await prisma.deployment.findUnique({
    where: { id },
    select: { status: true, logsSummary: true },
  })
  // Un déploiement annulé (ou déjà terminé) ne doit jamais repasser en échec.
  if (!current || isTerminal(current.status)) return
  const safeMessage = maskAndRedactSecrets(message, [])
  const updated = await prisma.deployment.updateMany({
    where: { id, status: { notIn: [...TERMINAL_STATUSES] } },
    data: {
      status: 'failed',
      logsSummary: sanitizeStoredSummary(
        [current.logsSummary, safeMessage].filter((line): line is string => Boolean(line)).join('\n'),
        [],
      ),
    },
  })
  if (updated.count !== 1) return
  await announce(id, 'failed')
  console.error(`[eflex/worker] déploiement ${id} en échec : ${safeMessage.slice(0, 200)}`)
}

async function deploymentSecrets(deploymentId: string): Promise<string[]> {
  const deployment = await prisma.deployment.findUnique({
    where: { id: deploymentId },
    select: {
      appId: true,
      project: { select: { id: true, envVars: { select: { key: true, value: true, appId: true } } } },
    },
  })
  if (!deployment) return []
  return collectProjectSecretValues(
    deployment.project.envVars,
    deployment.project.id,
    deployment.appId ?? null,
    decrypt,
  )
}

function sanitizeStoredSummary(text: string | null, secrets: readonly string[]): string | null {
  if (!text) return null
  const safe = maskAndRedactSecrets(text, secrets)
  return safe.slice(-MAX_LOGS) || null
}

async function storeLogs(id: string, status: 'live' | 'deploying'): Promise<void> {
  const deployment = await prisma.deployment.findUnique({
    where: { id },
    select: { status: true, coolifyBuildId: true },
  })
  if (!deployment?.coolifyBuildId) return
  if (isTerminal(deployment.status)) return
  const logs = await getDeploymentLogs(deployment.coolifyBuildId)
  const secrets = await deploymentSecrets(id)
  const summary = 'error' in logs ? null : sanitizeStoredSummary(logs.logs, secrets)
  const updated = await prisma.deployment.updateMany({
    where: { id, status: { notIn: [...TERMINAL_STATUSES] } },
    data: { status, logsSummary: summary },
  })
  if (status === 'live' && updated.count === 1) await announce(id, 'live')
}

/** Ajoute une ligne au journal du déploiement (sans écraser les logs Coolify). */
async function appendLogs(id: string, line: string): Promise<void> {
  const deployment = await prisma.deployment.findUnique({ where: { id }, select: { logsSummary: true } })
  const safeLine = maskAndRedactSecrets(line, [])
  const next = [deployment?.logsSummary, safeLine].filter(Boolean).join('\n')
  await prisma.deployment.update({
    where: { id },
    data: { logsSummary: sanitizeStoredSummary(next, []) },
  })
}

export async function processDeployment(
  deploymentId: string,
  options: { rollback?: boolean; attemptsMade?: number } = {},
): Promise<void> {
  const deployment = await prisma.deployment.findUnique({
    where: { id: deploymentId },
    include: {
      project: { include: { domains: true, apps: { orderBy: [{ position: 'asc' }, { name: 'asc' }] } } },
      app: true,
    },
  })
  if (!deployment) return
  if (isTerminal(deployment.status)) return // idempotence

  const attempt = (options.attemptsMade ?? 0) + 1
  if (deployment.status !== 'queued') {
    // Reprise/retraitement (redémarrage, livraison dupliquée ou tentative
    // BullMQ) : on poursuit depuis l'état courant sans régresser.
    console.info(
      `[eflex/worker] reprise du déploiement ${deploymentId} (tentative ${attempt}) depuis l’état « ${deployment.status} ».`,
    )
  }
  if (attempt > 1) {
    await appendLogs(
      deploymentId,
      `[worker] Reprise automatique BullMQ (tentative ${attempt}) depuis l’état « ${deployment.status} ».`,
    )
  }

  const project = deployment.project
  const app = deployment.app
  const effectiveApp = app ?? project.apps[0] ?? null

  // Retour arrière : la cible est le commit enregistré sur le déploiement. On
  // valide avant toute transition pour ne pas laisser un déploiement bloqué en
  // « analyse » si le SHA est inexploitable.
  const rollbackCommit = options.rollback ? deployment.commitSha : null
  if (options.rollback && !isCommitSha(rollbackCommit)) {
    await fail(
      deploymentId,
      'Retour arrière impossible : le commit cible est invalide (identifiant de 40 caractères hexadécimaux attendu).',
    )
    return
  }

  // Résolution du contexte (pure) : utile aussi pour reprendre le suivi d'un
  // build Coolify déjà déclenché sans le redéclencher.
  const resolved = resolveDeploymentContext({
    project: { ...project, apps: project.apps },
    app: effectiveApp
      ? {
          id: effectiveApp.id,
          name: effectiveApp.name,
          root: effectiveApp.root,
          position: effectiveApp.position,
          plan: effectiveApp.plan,
          domain: effectiveApp.domain,
        }
      : null,
  })
  if ('error' in resolved) {
    await fail(deploymentId, resolved.error)
    return
  }
  const context = resolved.context
  const { plan, hosts, domain } = context

  // Idempotence/reprise : si un build Coolify est déjà associé, on ne relance
  // pas un nouveau déploiement (les retries BullMQ ne doivent pas créer de
  // doublon côté hébergement). On reprend le suivi du build existant.
  if (deployment.coolifyBuildId) {
    await appendLogs(
      deploymentId,
      `[reprise] Build d’hébergement déjà associé (${deployment.coolifyBuildId}) : reprise du suivi sans nouveau déclenchement.`,
    )
    console.info(
      `[eflex/worker] déploiement ${deploymentId} : suivi du build existant ${deployment.coolifyBuildId}.`,
    )
    await monitorDeployment(deploymentId, deployment.coolifyBuildId, {
      hosts,
      domain,
      app,
      projectId: project.id,
      primary: context.primary,
    })
    return
  }

  // Annulé avant même le démarrage (job encore en file) : rien à faire.
  if (!(await setStatus(deploymentId, 'analyzing'))) {
    const status = await currentStatus(deploymentId)
    if (status && !isTerminal(status)) {
      console.warn(
        `[eflex/worker] déploiement ${deploymentId} non démarrable depuis « ${status} » (verrou ou état incohérent).`,
      )
    }
    return
  }

  const imageSource = isDockerImagePlan(plan) || isDockerImageSourcePlan(plan)
  if (imageSource) {
    const image = dockerImageRef(plan)
    if (!image) {
      await fail(deploymentId, "Source image Docker invalide : aucune référence d'image fournie.")
      return
    }
    if (!(await setStatus(deploymentId, 'provisioning'))) return

    let appId = effectiveApp ? effectiveApp.coolifyAppId : null
    const saveCoolifyAppId = async (value: string): Promise<void> => {
      if (effectiveApp) {
        await prisma.projectApp.update({ where: { id: effectiveApp.id }, data: { coolifyAppId: value } })
        return

      }

      // Mono legacy non backfillé : écriture miroir retirée (phase 3).
    }

    const portsExposes = String((plan as { port?: number }).port ?? 80)
    if (!appId) {
      const created = await inOrganizationNetwork(project.organizationId, () => createDockerImageApplication({
        name: context.deployKey,
        dockerRegistryImageName: image,
        portsExposes,
        domains: hosts,
        customLabels: hosts.length > 0 ? buildApplicationLabels(context.deployKey, hosts, Number(portsExposes) || 80) : undefined,
      }))
      if ('error' in created) {
        await fail(deploymentId, `Préparation de l'hébergement (image Docker) impossible : ${created.error}`)
        return
      }
      appId = created.id
      const persisted = await persistCreatedAppId({
        appId,
        write: saveCoolifyAppId,
        rollback: (id) => inOrganizationNetwork(project.organizationId, () => deleteApplication(id)),
      })
      if (!persisted.ok) {
        await fail(
          deploymentId,
          `Enregistrement de l'application impossible (${persisted.error}). ` +
            (persisted.rolledBack ? 'Elle a été retirée de l\'hébergement ; relancez le déploiement.' : 'Vérifiez qu\'aucune application orpheline ne subsiste dans l\'hébergement.'),
        )
        return
      }
    } else {
      const updatedImage = await updateDockerImageApplication(appId, { dockerRegistryImageName: image, portsExposes })
      if ('error' in updatedImage) {
        await fail(deploymentId, `Mise à jour de l'application image impossible : ${updatedImage.error}`)
        return
      }
    }


    if (hosts.length > 0) {
      const labels = buildApplicationLabels(context.deployKey, hosts, Number(portsExposes) || 80)
      const labeled = await setApplicationLabels(appId, labels, hosts)
      if ('error' in labeled) {
        await fail(deploymentId, `Configuration réseau non appliquée : ${labeled.error}`)
        return
      }
    }

    const envVars = await prisma.envVar.findMany({
      where: {
        projectId: project.id,
        ...(app ? { OR: [{ appId: null }, { appId: app.id }] } : {}),
      },
    })
    const imageEntries: Array<{ key: string; value: string }> = []
    for (const variable of envVars) {
      try {
        imageEntries.push({ key: variable.key, value: decrypt(variable.value, `${project.id}:${variable.key}`) })
      } catch (error) {
        await fail(deploymentId, `Variable « ${variable.key} » illisible : ${error instanceof Error ? error.message : 'erreur inconnue'}`)
        return
      }
    }

    // Garde-fou : certains frameworks exigent une base de données. Si aucune
    // variable de connexion n'est présente, on échoue tôt avec un message
    // explicite plutôt que de laisser le conteneur boucler en crash.
    const DB_REQUIRED_FRAMEWORKS = new Set([
      'nextjs', 'nuxt', 'remix', 'solidstart', 'redwoodjs',
      'laravel', 'php', 'python', 'node',
    ])
    const hasDbVar = imageEntries.some((v) =>
      /DATABASE|DB_URL|NEON|POSTGRES|MYSQL|MONGO/i.test(v.key),
    )
    if (DB_REQUIRED_FRAMEWORKS.has(plan.framework) && !hasDbVar) {
      await fail(
        deploymentId,
        `Variable de base de données manquante : le framework « ${plan.framework} » nécessite ` +
          `une variable DATABASE_URL (ou équivalent : NEON_DATABASE_URL, POSTGRES_URL, …). ` +
          `Ajoutez-la dans Paramètres → Variables d'environnement, puis redéployez.`,
      )
      return
    }

    const imagePushed = await pushEnvironmentVariables(appId, imageEntries)
    if ('error' in imagePushed) {
      await fail(deploymentId, `Variable « ${imagePushed.error.key} » non transmise : ${imagePushed.error.message}`)
      return
    }

    await appendLogs(deploymentId, `[source] Déploiement depuis l'image Docker \`${image}\` (port ${portsExposes}).`)

    // Limites CPU/RAM par défaut (issue #346), désactivées sauf EFLEX_ENFORCE_PLAN_LIMITS=1.
    if (process.env.EFLEX_ENFORCE_PLAN_LIMITS === '1') {
      const limits = await ensureDefaultResourceLimits(appId, project.organizationId)
      if (limits.error) {
        await appendLogs(deploymentId, `[limites] application des limites par défaut impossible : ${limits.error}`)
      } else if (limits.applied.length > 0) {
        await appendLogs(deploymentId, `[limites] limites par défaut appliquées (${limits.applied.join(', ')}) selon le forfait.`)
      }
    }

    if (!(await setStatus(deploymentId, 'building'))) return
    // Garde-fou : nettoyer les doublons de variables d'environnement avant déploiement.
    const envCleanup = await ensureNoDuplicateEnvVars(appId)
    if (envCleanup.removed > 0) {
      await appendLogs(deploymentId, `[env] ${envCleanup.removed} doublon(s) de variable supprimé(s) avant déploiement.`)
    }
    if (envCleanup.errors.length > 0) {
      await appendLogs(deploymentId, `[env] avertissement : ${envCleanup.errors.join('; ')}`)
    }
    const started = await deployApplication(appId)
    if ('error' in started) {
      await fail(deploymentId, `Déclenchement du déploiement impossible : ${started.error}`)
      return
    }
    await prisma.deployment.update({
      where: { id: deploymentId },
      data: { coolifyBuildId: started.deploymentId, commitSha: deployment.commitSha },
    })

    await monitorDeployment(deploymentId, started.deploymentId, {
      hosts,
      domain,
      app,
      projectId: project.id,
      primary: context.primary,
    })
    return
  }

  const artifacts = buildProjectArtifacts(plan, context.deployKey, domain ?? undefined)
  const settings = coolifyApplicationSettings(plan)
  const composeSource = artifacts.repositoryCompose
  const kind = deploymentKind(plan, artifacts)

  // Aiguillage avant tout appel Coolify :
  //   - compose fourni par le dépôt → Application `dockercompose` ;
  //   - plan généré mono-service → chemin historique ;
  //   - plan généré multi-services → refus explicite, aucun faux espoir.
  if (kind === 'invalid-compose') {
    await fail(
      deploymentId,
      'Ce plan indique un déploiement compose, mais aucun fichier `docker-compose.yml`, `docker-compose.yaml`, `compose.yml` ou `compose.yaml` exploitable n’a été trouvé dans le dépôt. ' +
        "Action : ajoutez un fichier compose à la racine de l’application dans votre dépôt (chemin D1, compose fourni), vérifiez qu’il décrit bien vos services, puis relancez le déploiement.",
    )
    return
  }
  if (kind === 'multiple-without-compose') {
    const persistence =
      artifacts.persistentVolumes.length > 0
        ? ` Persistance déclarée (${artifacts.persistentVolumes.map((volume) => volume.mountPath).join(', ')}) non appliquée : aucun stockage d’hébergement n’est créé tant que le déploiement est refusé. ` +
          'Pour conserver ces données, ajoutez un fichier compose (D1) qui déclare les volumes partagés entre services (par exemple `storage` pour Laravel).'
        : ''
    await fail(
      deploymentId,
      `Ce plan nécessite plusieurs services (${artifacts.services.join(', ')}), mais la plateforme ne génère pas de compose multi-services.${persistence} ` +
        "Action : ajoutez un fichier `docker-compose.yml` (ou `compose.yaml`) à la racine de l’application dans votre dépôt, avec tous les services nécessaires. " +
        "EFLEX déploiera alors ce compose fourni tel quel (voie D1). Sans ce fichier, le déploiement ne peut pas continuer et aucun compose n’est écrit dans le dépôt.",
    )
    return
  }

  // Compose : on relit le fichier que Coolify va déployer et on refuse les
  // clauses qui donneraient accès à l'hôte. Cette validation est refaite à
  // chaque déploiement (le dépôt peut avoir changé depuis l'analyse).
  let composeInspection: ComposeInspection | null = null
  let composeService: string | undefined
  let composeContent: string | null = null
  if (composeSource) {
    const fetched = await fetchRepositoryFile({
      repoUrl: project.repoUrl,
      branch: project.branch,
      repoPrivate: project.repoPrivate,
      userId: project.userId,
      installationId: project.installationId,
      path: composeSource.repoPath,
    })
    if ('error' in fetched) {
      await fail(deploymentId, `Compose non vérifié : ${fetched.error}`)
      return
    }
    // Les labels Traefik du compose ne peuvent viser que les domaines du projet.
    const inspection = inspectCompose(fetched.content, hosts)
    if (!inspection.ok) {
      await fail(deploymentId, `Déploiement refusé : ${inspection.error}`)
      return
    }
    composeInspection = inspection
    composeContent = fetched.content
    composeService = inspection.primaryService ?? composeSource.service
    for (const warning of inspection.warnings) {
      await appendLogs(deploymentId, `[compose] ${warning}`)
    }
    if (!composeService) {
      await appendLogs(
        deploymentId,
        '[compose] Aucun service public identifié : le domaine du projet ne sera pas attaché. Déclarez `ports` ou les labels Traefik websecure dans le compose.',
      )
    }
  }

  if (!(await setStatus(deploymentId, 'provisioning'))) return

  // Dépôt avec son propre Dockerfile (framework `docker`) : Coolify clone le
  // dépôt et utilise ce Dockerfile. Sinon, Nixpacks construit l'image avec les
  // commandes du BuildPlan (le champ `dockerfile` de l'API ne clone pas le
  // dépôt, il ne peut donc pas transporter notre Dockerfile généré).
  const repoHasDockerfile =
    !composeSource && artifacts.buildPack === 'dockerfile' && artifacts.dockerfile === null
  const attachedDomains = composeDomains(hosts, composeService)

  let appId = effectiveApp ? effectiveApp.coolifyAppId : null
  let privateKeyUuid = project.coolifyPrivateKeyUuid ?? undefined
  const repoRef = parseGitHubUrl(project.repoUrl)

  /** Écrit l'identifiant Coolify sur l'application ciblée. */
  const saveCoolifyAppId = async (value: string): Promise<void> => {
    if (effectiveApp) {
      await prisma.projectApp.update({ where: { id: effectiveApp.id }, data: { coolifyAppId: value } })
      return

    }

    // Mono legacy non backfillé : écriture miroir retirée (phase 3).
  }

  // Dépôt privé : Coolify a besoin d'une deploy key. On la crée à la première
  // création d'application, puis on réutilise la clé stockée sur le projet.
  if (!appId && project.repoPrivate && !privateKeyUuid) {
    const token = await resolveProjectToken({ userId: project.userId, installationId: project.installationId })
    if (!repoRef || !token) {
      await fail(
        deploymentId,
        'Ce dépôt est privé : connectez la GitHub App ou enregistrez un jeton personnel dans Paramètres → Connexion GitHub.',
      )
      return
    }
    const { privateKeyPem, publicKeyOpenSsh } = generateDeployKeyPair()
    let githubKeyId: number | null = null
    try {
      githubKeyId = await createDeployKey(token, repoRef.owner, repoRef.repo, publicKeyOpenSsh, `eflex-${project.slug}`)
      const coolifyKey = await createPrivateKey(privateKeyPem, `eflex-${project.slug}`)
      if ('error' in coolifyKey) throw new Error(coolifyKey.error)
      privateKeyUuid = coolifyKey.id
      await prisma.project.update({
        where: { id: project.id },
        data: { githubDeployKeyId: githubKeyId, coolifyPrivateKeyUuid: privateKeyUuid },
      })
    } catch (error) {
      if (githubKeyId !== null) {
        await deleteDeployKey(token, repoRef.owner, repoRef.repo, githubKeyId).catch(() => undefined)
      }
      await fail(
        deploymentId,
        `Accès au dépôt privé impossible : ${error instanceof Error ? error.message : 'erreur inconnue'}`,
      )
      return
    }
  }

  if (!appId) {
    const created = await inOrganizationNetwork(project.organizationId, () => createApplication({
      name: context.deployKey,
      // Une deploy key ne fonctionne qu'avec l'URL SSH.
      gitRepository:
        privateKeyUuid && repoRef
          ? `git@github.com:${repoRef.owner}/${repoRef.repo}.git`
          : project.repoUrl,
      gitBranch: project.branch,
      privateKeyUuid,
      buildPack: composeSource ? 'dockercompose' : repoHasDockerfile ? 'dockerfile' : resolveDefaultBuildPack(),
      // Monorepo/compose : `base_directory` est le dossier de l'application.
      // `root` vide reste inchangé : Coolify garde sa valeur par défaut `/`.
      baseDirectory: plan.root !== '' ? settings.baseDirectory : undefined,
      ...(composeSource
        ? {
            dockerComposeLocation: settings.dockerComposeLocation,
            dockerComposeDomains: attachedDomains,
            // Contenu initial : Coolify exige que le compose soit connu pour
            // accepter `docker_compose_domains`. Il relira le dépôt ensuite.
            dockerComposeRaw: composeContent ?? undefined,
          }
        : {
            portsExposes: String(artifacts.portsExposes),
            dockerfileLocation: repoHasDockerfile ? settings.dockerfileLocation : undefined,
            installCommand: repoHasDockerfile ? undefined : settings.installCommand,
            buildCommand: repoHasDockerfile ? undefined : settings.buildCommand,
            startCommand: repoHasDockerfile ? undefined : settings.startCommand,
            publishDirectory: repoHasDockerfile ? undefined : settings.publishDirectory,
            fqdn: domain ?? undefined,
            domains: hosts,
            customLabels:
              hosts.length > 0
                ? buildApplicationLabels(context.deployKey, hosts, artifacts.portsExposes)
                : undefined,
            postDeploymentCommand:
              artifacts.postDeploy.length > 0 ? artifacts.postDeploy.join(' && ') : undefined,
          }),
    }))
    if ('error' in created) {
      await fail(deploymentId, `Préparation de l'hébergement impossible : ${created.error}`)
      return
    }
    appId = created.id
    const persisted = await persistCreatedAppId({
      appId,
      write: saveCoolifyAppId,
      rollback: (id) => inOrganizationNetwork(project.organizationId, () => deleteApplication(id)),
    })
    if (!persisted.ok) {
      await fail(
        deploymentId,
        `Enregistrement de l'application impossible (${persisted.error}). ` +
          (persisted.rolledBack ? 'Elle a été retirée de l\'hébergement ; relancez le déploiement.' : 'Vérifiez qu\'aucune application orpheline ne subsiste dans l\'hébergement.'),
      )
      return
    }
  }


  // Le plan stocké peut évoluer (détection, correction de commande) alors que
  // l'application Coolify existe déjà : on réapplique les réglages à chaque
  // déploiement, sinon Coolify garde les anciens. Le dossier de travail est
  // toujours renvoyé : un plan revenu à la racine réinitialise `/`.
  let updated = composeSource
    ? await updateApplication(appId, {
        buildPack: 'dockercompose',
        baseDirectory: plan.root !== '' ? settings.baseDirectory : '/',
        dockerComposeLocation: settings.dockerComposeLocation,
        dockerComposeDomains: attachedDomains.length > 0 ? attachedDomains : undefined,
      })
    : await updateApplication(appId, {
        buildPack: repoHasDockerfile ? 'dockerfile' : resolveDefaultBuildPack(),
        baseDirectory: plan.root !== '' ? settings.baseDirectory : '/',
        dockerfileLocation: repoHasDockerfile
          ? (settings.dockerfileLocation ?? '/Dockerfile')
          : undefined,
        installCommand: repoHasDockerfile ? undefined : (settings.installCommand ?? null),
        buildCommand: repoHasDockerfile ? undefined : (settings.buildCommand ?? null),
        startCommand: repoHasDockerfile ? undefined : (settings.startCommand ?? null),
        publishDirectory: repoHasDockerfile ? undefined : (settings.publishDirectory ?? null),
        portsExposes: String(artifacts.portsExposes),
      })
  // Application compose créée avant ce correctif (sans `docker_compose_raw`) :
  // Coolify refuse encore le mapping de domaines. On réapplique le reste et on
  // s'appuie sur les labels Traefik du compose, plutôt que de bloquer le client.
  if (
    'error' in updated &&
    composeSource &&
    /docker_compose_(domains|raw)/i.test(updated.error)
  ) {
    await appendLogs(
      deploymentId,
      '[compose] mapping de domaine de l’hébergement indisponible pour cette application existante ; ' +
        'le routage repose sur les labels Traefik déclarés dans le compose.',
    )
    updated = await updateApplication(appId, {
      buildPack: 'dockercompose',
      baseDirectory: plan.root !== '' ? settings.baseDirectory : '/',
      dockerComposeLocation: settings.dockerComposeLocation,
    })
  }
  if ('error' in updated) {
    await fail(deploymentId, `Commandes de déploiement non appliquées : ${updated.error}`)
    return
  }

  // Limites CPU/RAM par défaut (issue #346) : on n'écrase jamais une valeur déjà définie.
  // Désactivé par défaut ; activer avec EFLEX_ENFORCE_PLAN_LIMITS=1 après validation Coolify.
  if (!composeSource && process.env.EFLEX_ENFORCE_PLAN_LIMITS === '1') {
    const limits = await ensureDefaultResourceLimits(appId, project.organizationId)
    if (limits.error) {
      await appendLogs(deploymentId, `[limites] application des limites par défaut impossible : ${limits.error}`)
    } else if (limits.applied.length > 0) {
      await appendLogs(deploymentId, `[limites] limites par défaut appliquées (${limits.applied.join(', ')}) selon le forfait.`)
    }
  }

  // Volumes persistants : désactivés par défaut, car tous les jetons Coolify ne
  // disposent pas des droits de stockage. Activés, un échec est explicite et
  // bloque le déploiement plutôt que de laisser croire à une persistance.
  if (composeSource) {
    await appendLogs(
      deploymentId,
      '[volumes] les volumes sont déclarés dans le compose du dépôt : aucun stockage d’hébergement n’est créé.',
    )
    if (artifacts.postDeploy.length > 0) {
      await appendLogs(
        deploymentId,
        '[post-deploy] commandes non exécutées automatiquement pour un compose : utilisez un service one-shot (`restart: no`) dans le fichier.',
      )
    }
  } else if (artifacts.persistentVolumes.length > 0) {
    if (!persistentVolumesEnabled()) {
      await appendLogs(
        deploymentId,
        `[volumes] ${artifacts.persistentVolumes.map((volume) => volume.mountPath).join(', ')} non montés : EFLEX_PERSISTENT_VOLUMES n’est pas activé.`,
      )
    } else {
      const { safe: safeVolumes, rejected: rejectedVolumes } = safePersistentVolumes(artifacts.persistentVolumes)
      if (rejectedVolumes.length > 0) {
        await appendLogs(
          deploymentId,
          `[volumes] chemins rejetés (non sûrs) : ${rejectedVolumes.join(', ')}.`,
        )
      }
      const access = await checkStorageAccess(appId)
      if ('error' in access) {
        await fail(deploymentId, `Accès aux stockages Coolify insuffisant : ${access.error}`)
        return
      }
      const ensured = await ensureApplicationStorages(appId, safeVolumes)
      if ('error' in ensured) {
        await fail(
          deploymentId,
          `Volumes persistants non configurés (EFLEX_PERSISTENT_VOLUMES actif) : ${ensured.error}`,
        )
        return
      }
      if (ensured.created > 0) {
        await appendLogs(
          deploymentId,
          `[volumes] ${ensured.created} stockage(s) persistant(s) créé(s) : ${safeVolumes.map((volume) => volume.mountPath).join(', ')}.`,
        )
      } else if (ensured.existing > 0) {
        await appendLogs(
          deploymentId,
          `[volumes] stockages persistants déjà présents (${ensured.existing}), aucun changement : ${safeVolumes.map((volume) => volume.mountPath).join(', ')}.`,
        )
      }
    }
  }

  // Nixpacks : force les versions connues du plan (runtime, Bun, etc.).
  if (!repoHasDockerfile && !composeSource) {
    const runtimeEntries = nixpacksRuntimeVariables(plan).map((runtimeVariable) => ({
      key: runtimeVariable.key,
      value: runtimeVariable.value,
      buildtime: true,
    }))
    const runtimePushed = await pushEnvironmentVariables(appId, runtimeEntries)
    if ('error' in runtimePushed) {
      await fail(deploymentId, `Version du runtime/outillage non transmise au constructeur (${runtimePushed.error.key}) : ${runtimePushed.error.message}`)
      return
    }
  }

  // Les labels sont réappliqués à chaque déploiement, y compris pour une
  // application existante : ils contiennent tous les domaines vérifiés.
  // Pour un compose, ils appartiennent au fichier du dépôt : envoyer `domains`
  // ou `custom_labels` serait refusé (422) ou ignoré par Coolify.
  if (composeSource) {
    if (attachedDomains.length > 0) {
      await appendLogs(
        deploymentId,
        `[réseau] domaines ${hosts.join(', ')} attachés au service compose « ${composeService} ».`,
      )
    }
    if (composeInspection?.warnings.some((warning) => warning.includes('websecure'))) {
      // Déjà journalisé avant `provisioning`; on garde une trace au build.
      await appendLogs(
        deploymentId,
        '[compose] les labels Traefik du domaine doivent être déclarés dans le fichier compose (entrypoint `websecure`).',
      )
    }
  } else if (hosts.length > 0) {
    const labels = buildApplicationLabels(context.deployKey, hosts, artifacts.portsExposes)
    const labeled = await setApplicationLabels(appId, labels, hosts)
    if ('error' in labeled) {
      await fail(deploymentId, `Configuration réseau non appliquée : ${labeled.error}`)
      return
    }
  }

  // Variables d'environnement : déchiffrées juste avant l'envoi, jamais en clair
  // dans un fichier ou un log. Chaque erreur est vérifiée. Les variables de
  // portée projet sont diffusées à toutes les applications (lot C).
  const envVars = await prisma.envVar.findMany({
    where: {
      projectId: project.id,
      ...(app ? { OR: [{ appId: null }, { appId: app.id }] } : {}),
    },
  })
  const envEntries: Array<{ key: string; value: string }> = []
  for (const variable of envVars) {
    try {
      envEntries.push({ key: variable.key, value: decrypt(variable.value, `${project.id}:${variable.key}`) })
    } catch (error) {
      await fail(deploymentId, `Variable « ${variable.key} » illisible : ${error instanceof Error ? error.message : 'erreur inconnue'}`)
      return
    }
  }
  const envPushed = await pushEnvironmentVariables(appId, envEntries)
  if ('error' in envPushed) {
    await fail(deploymentId, `Variable « ${envPushed.error.key} » non transmise : ${envPushed.error.message}`)
    return
  }
  if (composeSource && envVars.length > 0) {
    await appendLogs(
      deploymentId,
      `[env] ${envVars.length} variable(s) injectée(s) via le fichier .env commun : tous les services du compose les voient.`,
    )
  }

  if (!(await setStatus(deploymentId, 'building'))) return
  // Garde-fou : nettoyer les doublons de variables d'environnement avant déploiement.
  const envCleanup2 = await ensureNoDuplicateEnvVars(appId)
  if (envCleanup2.removed > 0) {
    await appendLogs(deploymentId, `[env] ${envCleanup2.removed} doublon(s) de variable supprimé(s) avant déploiement.`)
  }
  if (envCleanup2.errors.length > 0) {
    await appendLogs(deploymentId, `[env] avertissement : ${envCleanup2.errors.join('; ')}`)
  }
  // Retour arrière : Coolify reconstruit exactement le commit cible via
  // `POST /applications/{uuid}/rollback` (endpoint non destructif : la branche
  // suivie n'est pas modifiée). Les déploiements normaux (webhook,
  // redéploiement) gardent `POST /deploy`, c'est-à-dire la tête de branche.
  const started = rollbackCommit
    ? await deployApplicationCommit(appId, rollbackCommit)
    : await deployApplication(appId)
  if ('error' in started) {
    await fail(
      deploymentId,
      rollbackCommit
        ? `Retour arrière impossible : ${started.error}`
        : `Déclenchement du déploiement impossible : ${started.error}`,
    )
    return
  }
  await prisma.deployment.update({
    where: { id: deploymentId },
    data: { coolifyBuildId: started.deploymentId, commitSha: deployment.commitSha },
  })

  // L'utilisateur a pu annuler pendant l'appel à Coolify : l'identifiant de
  // build n'existait pas encore côté route d'annulation, on l'annule ici.
  await monitorDeployment(deploymentId, started.deploymentId, {
    hosts,
    domain,
    app,
    projectId: project.id,
    primary: context.primary,
  })
}

async function monitorDeployment(
  deploymentId: string,
  buildId: string,
  context: {
    hosts: string[]
    domain: string | null
    app: { id: string } | null
    projectId: string
    primary: boolean
  },
): Promise<void> {
  if (!(await setStatus(deploymentId, 'deploying'))) {
    if ((await currentStatus(deploymentId)) === 'cancelled') {
      const cancelled = await cancelCoolifyDeployment(buildId)
      if ('error' in cancelled) {
        console.warn(`[eflex/worker] annulation distante impossible : ${cancelled.error}`)
      }
    }
    return
  }

  let outcome: 'live' | 'failed' | 'cancelled' | null = null
  for (let attempt = 0; attempt < POLL_ATTEMPTS; attempt += 1) {
    await delay(POLL_DELAY_MS)
    // Annulation demandée : on arrête immédiatement le suivi et on ne touche
    // plus au statut (la route a déjà écrit `cancelled`).
    if ((await currentStatus(deploymentId)) === 'cancelled') {
      outcome = 'cancelled'
      break
    }
    const status = await getDeploymentStatus(buildId)
    if ('error' in status) continue
    const value = status.status.trim().toLowerCase()
    if (COOLIFY_LIVE.has(value)) { outcome = 'live'; break }
    if (COOLIFY_FAILED.has(value)) { outcome = 'failed'; break }
    // Logs visibles pendant le build, pas seulement à la fin.
    if (attempt % 5 === 0) await storeLogs(deploymentId, 'deploying')
  }

  // Dernière vérification : le sondage a pu s'épuiser alors que Coolify a
  // terminé entre-temps (build rapide, worker retardé, erreur réseau). On ne
  // laisse pas un déploiement « deploying » indéfiniment si l'hébergement a
  // déjà rendu son verdict.
  if (outcome === null) {
    const finalStatus = await getDeploymentStatus(buildId)
    if (!('error' in finalStatus)) {
      const value = finalStatus.status.trim().toLowerCase()
      if (COOLIFY_LIVE.has(value)) outcome = 'live'
      else if (COOLIFY_FAILED.has(value)) outcome = 'failed'
    }
  }
  // Repli ultime : si Coolify a renseigné `finished_at`, le build est terminé
  // même si le statut textuel n'est pas reconnu. On ne rétrograde jamais.
  if (outcome === null) {
    const finalStatus2 = await getDeploymentStatus(buildId)
    if (!('error' in finalStatus2) && finalStatus2.finishedAt) outcome = 'live'
  }

  if (outcome === 'cancelled') {
    return
  } else if (outcome === 'failed') {
    await storeLogs(deploymentId, 'deploying')
    await fail(
      deploymentId,
      'La construction a échoué côté hébergement. Consultez les journaux du déploiement pour la cause exacte.',
    )
  } else if (outcome === 'live') {
    await storeLogs(deploymentId, 'live')

    // Vérification réelle du certificat : un déploiement « live » côté Coolify
    // ne garantit pas que Let's Encrypt a émis le certificat ni que le DNS
    // pointe encore vers le serveur. On l'ajoute au journal, sans rétrograder
    // un déploiement qui fonctionne déjà.
    let primaryTlsOk: boolean | null = null
    if (context.hosts.length > 0) {
      // Premier passage au valide par domaine (#337, essai E1) : une seule
      // lecture groupée, puis horodatage à la première validation réussie.
      const stampRows = await prisma.projectDomain.findMany({
        where: { projectId: context.projectId, hostname: { in: context.hosts } },
        select: { hostname: true, tlsValidAt: true },
      })
      const stamped = new Set(
        stampRows.filter((row) => row.tlsValidAt !== null).map((row) => row.hostname),
      )
      const checks = await Promise.all(
        context.hosts.map((host) =>
          waitForTls(host, { attempts: host === context.domain ? 12 : 6 }),
        ),
      )
      for (let index = 0; index < context.hosts.length; index += 1) {
        const host = context.hosts[index]!
        const tls = checks[index]!
        const line = tls.ok
          ? `[SSL] Certificat valide pour ${host}${tls.expiresAt ? ` (expire le ${new Date(tls.expiresAt).toLocaleDateString('fr-FR')})` : ''}.`
          : `[SSL] Certificat non valide pour ${host} : ${tls.reason ?? 'cause inconnue'}. Vérifiez le DNS (A/AAAA) et les logs Traefik.`
        await appendLogs(deploymentId, line)
        const data = {
          tlsValid: tls.ok,
          tlsExpiresAt: tls.expiresAt ? new Date(tls.expiresAt) : null,
          tlsCheckedAt: new Date(),
        }
        // Domaine principal de l'application : `ProjectApp` (lot C) et miroir
        // `Project.*` pour l'application principale. Les alias restent des
        // `ProjectDomain`, rattachés à l'application quand `appId` est renseigné.
        if (host === context.domain) {
          primaryTlsOk = tls.ok
          if (context.app) {
            await prisma.projectApp.update({ where: { id: context.app.id }, data })
          } else {
            await prisma.project.update({ where: { id: context.projectId }, data })
          }
        } else {
          // Premier passage au valide (#337, essai E1) : horodaté une seule
          // fois, jamais écrasé (`ProjectDomain.tlsValidAt`, pas de champ
          // équivalent sur `Project`/`ProjectApp`).
          const firstValid = tls.ok && !stamped.has(host)
          if (firstValid) stamped.add(host)
          await prisma.projectDomain.updateMany({
            where: {
              projectId: context.projectId,
              hostname: host,
              ...(context.app
                ? { OR: [{ appId: context.app.id }, ...(context.primary ? [{ appId: null }] : [])] }
                : {}),
            },
            data: firstValid ? { ...data, tlsValidAt: new Date() } : data,
          })
        }
        if (!tls.ok) console.warn(`[eflex/worker] ${line}`)
      }
    }

    // EPRO-06 : sonde HTTP post-déploiement (non bloquante). On ne rétrograde
    // pas un déploiement déjà live côté Coolify, on consigne le résultat.
    // Quelques tentatives pour absorber un démarrage à froid.
    if (context.domain) {
      const probe = await waitForProjectHealth(context.domain, { attempts: 3, delayMs: 5_000 })
      const probeLine = probe.ok
        ? `[HTTP] Sonde OK sur https://${context.domain}/ (${probe.status ?? '2xx/3xx'}).`
        : `[HTTP] Sonde en échec sur https://${context.domain}/ après 3 tentatives : ${probe.reason ?? 'cause inconnue'}. Déploiement live côté hébergement mais endpoint non confirmé (degraded).`
      await appendLogs(deploymentId, probeLine)
      if (!probe.ok) console.warn(`[eflex/worker] ${probeLine}`)

      const tlsState = primaryTlsOk === null ? 'inconnu' : primaryTlsOk ? 'ok' : 'invalide'
      const httpState = probe.ok ? 'ok' : 'degraded'
      await appendLogs(
        deploymentId,
        `[RAPPORT] domaine=${context.domain} tls=${tlsState} http=${httpState}${probe.status ? ` http_status=${probe.status}` : ''}`,
      )
    }
  } else {
    // Toujours en cours : on garde `deploying`, l'interface interroge l'API.
    await storeLogs(deploymentId, 'deploying')
  }
}

/**
 * Chien de garde : expire les déploiements bloqués (issue 05). Exécuté au
 * démarrage du worker, à chaque job et toutes les minutes. `cancelled` et les
 * autres états terminaux ne sont jamais touchés.
 */
let watchdogRunning = false

export async function runDeploymentWatchdog(): Promise<void> {
  if (watchdogRunning) return
  watchdogRunning = true
  try {
    const result = await expireStaleDeployments({
      findExpired: (createdBefore) =>
        prisma.deployment.findMany({
          where: { createdAt: { lte: createdBefore }, status: { notIn: [...TERMINAL_STATUSES] } },
          select: { id: true, status: true, createdAt: true, coolifyBuildId: true },
        }),
      fail: async (id, message) => {
        const current = await prisma.deployment.findUnique({
          where: { id },
          select: { status: true, logsSummary: true },
        })
        if (!current || isTerminal(current.status)) return false
        const updated = await prisma.deployment.updateMany({
          where: { id, status: { notIn: [...TERMINAL_STATUSES] } },
          data: {
            status: 'failed',
            logsSummary: sanitizeStoredSummary(
              [current.logsSummary, maskAndRedactSecrets(message, [])]
                .filter((line): line is string => Boolean(line))
                .join('\n'),
              [],
            ),
          },
        })
        if (updated.count !== 1) return false
        await announce(id, 'failed', current.status)
        console.error(`[eflex/worker] déploiement ${id} expiré : ${maskAndRedactSecrets(message, []).slice(0, 200)}`)
        return true
      },
      cancelRemote: async (coolifyBuildId) => {
        const cancelled = await cancelCoolifyDeployment(coolifyBuildId)
        if ('error' in cancelled) {
          console.warn(`[eflex/worker] annulation distante du build expiré impossible : ${cancelled.error}`)
        }
      },
    })
    if (result.expired > 0) {
      console.warn(`[eflex/worker] ${result.expired} déploiement(s) expiré(s) et passé(s) en échec.`)
    }
  } catch (error) {
    console.error(
      '[eflex/worker] chien de garde impossible :',
      error instanceof Error ? error.message : String(error),
    )
  } finally {
    watchdogRunning = false
  }
}

/**
 * Réconciliation base → file (audit M4) : Redis n'est pas persistant, un
 * redémarrage efface les jobs alors que les déploiements restent en base.
 */
let reconcileRunning = false

export async function runQueueReconciliation(): Promise<void> {
  if (reconcileRunning) return
  reconcileRunning = true
  try {
    const result = await reconcileDeploymentQueue({
      findPending: (limit) =>
        prisma.deployment.findMany({
          where: { status: { notIn: [...TERMINAL_STATUSES] } },
          select: { id: true, rollback: true },
          orderBy: { createdAt: 'asc' },
          take: limit,
        }),
      hasJob: async (id) => (await deploymentsQueue().getJob(id)) != null,
      enqueue: (id, options) => enqueueDeployment(id, options),
      log: (message) => console.warn(`[eflex/worker] ${message}`),
    })
    if (result.reenqueued.length > 0) {
      console.warn(`[eflex/worker] ${result.reenqueued.length} déploiement(s) ré-enfilé(s) après perte de la file.`)
    }
  } catch (error) {
    console.error(
      '[eflex/worker] réconciliation de la file impossible :',
      error instanceof Error ? error.message : String(error),
    )
  } finally {
    reconcileRunning = false
  }
}

export function startDeploymentWorker(): Worker {
  const worker = new Worker(
    DEPLOYMENT_QUEUE,
    async (job: Job) => {
      // Un redémarrage peut avoir laissé des déploiements bloqués : on les
      // expire avant de traiter le job courant.
      await runDeploymentWatchdog()
      await processDeployment(String(job.data.deploymentId), {
        rollback: job.data.rollback === true,
        attemptsMade: job.attemptsMade,
      })
    },
    { connection: redisConnection(), concurrency: 2 },
  )

  // Filet de sécurité indépendant de l'arrivée de nouveaux jobs (le cas typique
  // est un déploiement bloqué sans aucun job en attente).
  const timer = setInterval(() => {
    void runDeploymentWatchdog()
  }, WATCHDOG_INTERVAL_MS)
  timer.unref()
  // Après un redémarrage, les déploiements bloqués doivent expirer sans attendre
  // la première minute ni l'arrivée d'un job.
  void runDeploymentWatchdog()

  // Redis peut avoir perdu la file (pas de persistance) : on ré-enfile ce qui manque.
  const reconcileTimer = setInterval(() => {
    void runQueueReconciliation()
  }, RECONCILE_INTERVAL_MS)
  reconcileTimer.unref()
  void runQueueReconciliation()

  // Maintenance des abonnements (relance de #18) : passe immédiate puis toutes
  // les 6 h. Aucun paiement n'est déclenché, seules les échéances sont
  // constatées. Voir `docs/operations/billing.md`.
  startBillingMaintenance()
  startAccompanimentMaintenance()
  startAnalyticsAlertsMaintenance()
  startDatabaseBackupMaintenance()
  // Rétention des journaux de build (30 jours, #348).
  startBuildLogRetentionMaintenance()
  // Purge données éphémères + alerte capacité (disque/inodes/DB) (#353).
  startRetentionMaintenance()
  startTraefikAbuseAlertMaintenance()
  // Surveillance continue des sites clients (#177) : sondes HTTP/DNS/TLS,
  // incidents avec confirmation/dédoublonnage et rétablissement.
  startSiteMonitoringMaintenance()

  worker.on('completed', (job) => {
    console.info(`[eflex/worker] déploiement ${job.id} traité`)
  })
  worker.on('failed', (job, error) => {
    console.error(`[eflex/worker] déploiement ${job?.id} en erreur : ${error.message}`)
  })
  worker.on('error', (error) => {
    console.error(`[eflex/worker] Redis indisponible : ${error.message}`)
  })
  return worker
}
