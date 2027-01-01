import { CircleAlert, Rocket, TerminalSquare } from 'lucide-react'
import { Notice } from '@/components/dashboard/notice'
import { DeploymentEta } from '@/components/project/deployment-stages'
import { DeploymentLine } from '@/components/project/deployment-line'
import { RedeployButton } from '@/components/redeploy-button'
import { LinkButton } from '@/components/link-button'
import { projectTabHref } from '@/lib/project-tabs'
import { statusInfo } from '@/lib/project-status'
import type { ProjectSituation } from '@/lib/project-actions'

const dateFormat = new Intl.DateTimeFormat('fr-FR', { dateStyle: 'medium', timeStyle: 'short' })

export function ProjectSituationBanners({
  projectId,
  situation,
  last,
  sourceLabel,
  productionCreatedAt,
  canManage,
  multiApp,
}: {
  projectId: string
  situation: ProjectSituation
  /** Dernier déploiement ; `buildStarted` : l'hébergement a accepté le build. */
  last?: { status: string; createdAt: Date; buildStarted: boolean; appName: string | null } | null
  sourceLabel?: string
  productionCreatedAt?: Date | null
  canManage: boolean
  multiApp: boolean
}) {
  const deploymentsHref = projectTabHref(projectId, 'deployments')

  return (
    <>
      {situation === 'failed' && (
        <Notice
          tone="danger"
          icon={CircleAlert}
          title="Le dernier déploiement a échoué"
          actions={
            <>
              <LinkButton href={deploymentsHref} variant="primary" size="sm">
                <TerminalSquare className="h-4 w-4" aria-hidden="true" />
                Voir les journaux
              </LinkButton>
              {canManage && <RedeployButton projectId={projectId} label={multiApp ? 'Tout redéployer' : 'Redéployer'} />}
            </>
          }
        >
          {productionCreatedAt
            ? `La version du ${dateFormat.format(productionCreatedAt)} reste en ligne. Consultez le journal du dernier déploiement pour identifier la cause, puis relancez.`
            : 'Aucune version n’est en ligne pour l’instant. Consultez le journal du dernier déploiement, corrigez le dépôt, puis relancez.'}
          {last && (
            <DeploymentLine
              status={last.status}
              buildStarted={last.buildStarted}
              sourceLabel={sourceLabel}
              className="mt-4 max-w-md"
            />
          )}
        </Notice>
      )}

      {situation === 'in-progress' && last && (
        // Pas de bouton ici : « Suivre le déploiement » et « Annuler » sont déjà dans l'en-tête.
        <section aria-labelledby="deployment-line-title" className="rounded-xl bg-eflexnavy p-5 text-white sm:p-6">
          <h2 id="deployment-line-title" className="font-display text-xl font-bold">
            {/* `deploying` couvre aussi la construction : voir lib/deployment-line.ts. */}
            {last.status === 'deploying' ? 'Construction et mise en ligne' : statusInfo(last.status).label}
          </h2>
          <p className="mt-1 text-sm text-white/75">
            {multiApp && last.appName ? `${last.appName} · ` : ''}
            <DeploymentEta start={last.createdAt.toISOString()} averageMs={null} />
          </p>
          <DeploymentLine
            status={last.status}
            buildStarted={last.buildStarted}
            sourceLabel={sourceLabel}
            surface="navy"
            className="mt-5"
          />
        </section>
      )}

      {situation === 'never' && (
        <Notice tone="info" icon={Rocket} title="Ce projet n’a pas encore été déployé">
          Le premier déploiement crée l’application, attribue un domaine et prépare le certificat HTTPS.
          {canManage
            ? ' Lancez-le depuis l’action principale en haut de page.'
            : ' Un propriétaire ou un administrateur peut lancer ce premier déploiement.'}
        </Notice>
      )}

      {situation === 'idle' && (
        <Notice tone="info" icon={Rocket} title="Dernier déploiement annulé">
          {productionCreatedAt
            ? `La version du ${dateFormat.format(productionCreatedAt)} reste en ligne. Vous pouvez relancer un déploiement quand vous le souhaitez.`
            : 'Le dernier déploiement a été annulé. Vous pouvez le relancer quand vous le souhaitez.'}
        </Notice>
      )}
    </>
  )
}
