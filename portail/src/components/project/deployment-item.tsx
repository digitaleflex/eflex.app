'use client'

import { useId, useState } from 'react'
import Link from 'next/link'
import { ChevronDown, ChevronRight, GitBranch } from 'lucide-react'
import { StatusPill } from '@/components/dashboard/status-pill'
import { DeploymentLogs } from '@/components/deployment-logs'
import { MissingEnvVarsForm } from '@/components/project/missing-env-vars-form'
import { CancelDeploymentButton } from '@/components/cancel-deployment-button'
import { RollbackDeploymentButton } from '@/components/rollback-deployment-button'
import type { DeploymentItemData } from '@/lib/deployment-item-data'
import { isCommitSha } from '@/lib/deployment-rollback'
import { statusInfo } from '@/lib/project-status'

const dateFormat = new Intl.DateTimeFormat('fr-FR', { dateStyle: 'medium', timeStyle: 'short' })

function healthLabel(value: 'ok' | 'degraded' | 'invalide' | 'inconnu' | null, kind: 'http' | 'tls'): string {
  if (value === 'ok') return 'OK'
  if (value === 'degraded') return 'Dégradé'
  if (value === 'invalide') return 'Invalide'
  if (value === 'inconnu') return 'Inconnu'
  return kind === 'http' ? 'Non vérifié' : 'Non vérifié'
}

// Le diagnostic est calculé côté serveur : ce composant client ne reçoit jamais le journal brut.
export type { DeploymentItemData }

export function DeploymentItem({
  projectId,
  deployment,
  branch,
  canManage,
  inProgress,
  isLast,
  isProduction,
  hasLiveProduction,
  defaultOpen,
}: {
  projectId: string
  deployment: DeploymentItemData
  branch: string
  canManage: boolean
  /** Un déploiement est en cours sur le projet (bloque le rollback). */
  inProgress: boolean
  isLast: boolean
  isProduction: boolean
  /** Une version en ligne existe (sert à expliquer l’impact d’un échec). */
  hasLiveProduction: boolean
  multiApp: boolean
  defaultOpen: boolean
}) {
  const [open, setOpen] = useState(defaultOpen)
  const detailsId = useId()
  const diagnosis = deployment.diagnosis
  const showRollback = canManage && !inProgress && deployment.status === 'live' && isCommitSha(deployment.commitSha)
  const showCancel = canManage && statusInfo(deployment.status).inProgress
  const commitLabel = deployment.commitSha === 'pending' ? 'commit en attente' : deployment.commitSha.slice(0, 7)

  return (
    <li className="px-4 py-4 sm:px-5">
      <div className="flex flex-wrap items-start gap-x-4 gap-y-2">
        <button
          type="button"
          aria-expanded={open}
          aria-controls={open ? detailsId : undefined}
          onClick={() => setOpen((value) => !value)}
          className="mt-0.5 inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:h-8 sm:w-8"
        >
          {open ? <ChevronDown className="h-4 w-4" aria-hidden="true" /> : <ChevronRight className="h-4 w-4" aria-hidden="true" />}
          <span className="sr-only">
            {open ? 'Replier' : 'Déplier'} le déploiement {commitLabel}
            {deployment.app ? ` (${deployment.app.name})` : ''}
          </span>
        </button>

        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
            <StatusPill status={deployment.status} />
            <div className="min-w-0">
              <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm font-medium">
                <span className="font-mono">{commitLabel}</span>
                {deployment.app && (
                  <span className="rounded-full border border-border px-1.5 text-xs font-normal text-muted-foreground">
                    {deployment.app.name}
                  </span>
                )}
                <span className="flex items-center gap-1 text-xs font-normal text-muted-foreground">
                  <GitBranch className="h-3.5 w-3.5" aria-hidden="true" />
                  {branch}
                </span>
                {isLast && (
                  <span className="rounded-full border border-border px-1.5 text-xs font-medium text-muted-foreground">
                    Dernier
                  </span>
                )}
                {isProduction && (
                  <span className="rounded-full bg-primary/10 px-1.5 text-xs font-semibold text-primary">
                    Production
                  </span>
                )}
              </p>
            </div>
            <time dateTime={deployment.createdAt.toISOString()} className="ml-auto text-xs text-muted-foreground">
              {dateFormat.format(deployment.createdAt)}
            </time>
          </div>

          {open && (
            <div id={detailsId} className="mt-3 space-y-3">
              {deployment.status === 'failed' && (
                <div className="rounded-lg border border-destructive/20 bg-destructive/5 p-3 text-sm">
                  <p className="text-xs font-semibold uppercase tracking-wide text-destructive">Diagnostic</p>
                  <p className="mt-1.5 font-medium text-foreground">
                    {diagnosis?.cause ?? 'Le déploiement a échoué.'}
                  </p>
                  <p className="mt-1 text-muted-foreground">
                    {hasLiveProduction && !isProduction
                      ? 'La version en ligne n’a pas été modifiée.'
                      : !hasLiveProduction
                        ? 'Aucune version en ligne n’est disponible tant que ce déploiement n’a pas réussi.'
                        : 'Ce déploiement n’a pas abouti. Vérifiez la version actuellement servie avant toute nouvelle action.'}
                  </p>
                  {diagnosis?.missingVars?.length && canManage ? (
                    <MissingEnvVarsForm
                      projectId={projectId}
                      appId={deployment.app?.id ?? null}
                      varNames={diagnosis.missingVars}
                      hasLiveProduction={hasLiveProduction}
                    />
                  ) : null}
                  {diagnosis ? (
                    <Link
                      href={diagnosis.action.href}
                      className="mt-2 inline-flex min-h-9 items-center rounded-md border border-border bg-background px-3 text-sm font-medium text-foreground hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      {diagnosis.action.label}
                    </Link>
                  ) : (
                    <p className="mt-2 text-muted-foreground">
                      Ouvrez les détails techniques ci-dessous pour identifier la cause. Les secrets connus sont masqués.
                    </p>
                  )}
                </div>
              )}

              {deployment.healthReport && (
                <div
                  className={`rounded-lg border p-3 text-sm ${
                    deployment.healthReport.http === 'degraded' || deployment.healthReport.tls === 'invalide'
                      ? 'border-warning/30 bg-warning/10'
                      : 'border-border bg-muted/20'
                  }`}
                >
                  <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                    Vérification post-déploiement
                  </p>
                  <dl className="mt-2 grid gap-x-4 gap-y-1 text-sm sm:grid-cols-3">
                    <div>
                      <dt className="text-muted-foreground">Sonde HTTP</dt>
                      <dd className="font-medium text-foreground">
                        {healthLabel(deployment.healthReport.http, 'http')}
                        {deployment.healthReport.httpStatus ? ` (${deployment.healthReport.httpStatus})` : ''}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-muted-foreground">Certificat TLS</dt>
                      <dd className="font-medium text-foreground">{healthLabel(deployment.healthReport.tls, 'tls')}</dd>
                    </div>
                    <div className="sm:col-span-1">
                      <dt className="text-muted-foreground">Domaine</dt>
                      <dd className="font-medium text-foreground break-all">{deployment.healthReport.domain ?? '—'}</dd>
                    </div>
                  </dl>
                  {deployment.healthReport.warnings.length > 0 && (
                    <ul className="mt-2 list-disc space-y-1 pl-5 text-muted-foreground">
                      {deployment.healthReport.warnings.map((warning) => (
                        <li key={warning}>{warning}</li>
                      ))}
                    </ul>
                  )}
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="min-w-0 flex-1">
                  {deployment.status === 'failed' && (
                    <p className="mb-1 text-xs font-medium text-muted-foreground">Détails techniques</p>
                  )}
                  <DeploymentLogs
                    projectId={projectId}
                    deploymentId={deployment.id}
                    status={deployment.status}
                    defaultOpen={deployment.id ? statusInfo(deployment.status).inProgress && isLast : false}
                  />
                </div>
                {(showRollback || showCancel) && (
                  <div className="flex flex-wrap items-center gap-2">
                    {showRollback && (
                      <RollbackDeploymentButton
                        projectId={projectId}
                        deploymentId={deployment.id}
                        commitSha={deployment.commitSha}
                        createdAtLabel={dateFormat.format(deployment.createdAt)}
                      />
                    )}
                    {showCancel && <CancelDeploymentButton projectId={projectId} deploymentId={deployment.id} />}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </li>
  )
}
