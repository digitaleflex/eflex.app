import { CircleAlert, Loader2, Rocket, TerminalSquare } from 'lucide-react'
import { Notice } from '@/components/dashboard/notice'
import { RedeployButton } from '@/components/redeploy-button'
import { LinkButton } from '@/components/link-button'
import { MissingEnvForm } from '@/components/project/missing-env-form'
import { projectTabHref } from '@/lib/project-tabs'
import { statusInfo } from '@/lib/project-status'
import type { ProjectSituation } from '@/lib/project-actions'

const dateFormat = new Intl.DateTimeFormat('fr-FR', { dateStyle: 'medium', timeStyle: 'short' })

export function ProjectSituationBanners({
  projectId,
  situation,
  lastStatus,
  productionCreatedAt,
  canManage,
  multiApp,
  missingEnvVars,
  savedEnvVars,
  appId,
}: {
  projectId: string
  situation: ProjectSituation
  lastStatus?: string | null
  productionCreatedAt?: Date | null
  canManage: boolean
  multiApp: boolean
  /** Noms des variables manquantes connus avec certitude (diagnostic du dernier échec). */
  missingEnvVars?: readonly string[]
  /** Variables de l'échec déjà enregistrées : il ne reste qu'à relancer le déploiement. */
  savedEnvVars?: readonly string[]
  /** Application ciblée en mode multi-applications. */
  appId?: string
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
        </Notice>
      )}

      {situation === 'failed' && canManage && missingEnvVars && missingEnvVars.length > 0 && (
        <MissingEnvForm projectId={projectId} names={missingEnvVars} appId={appId} />
      )}

      {situation === 'failed' && canManage && (!missingEnvVars || missingEnvVars.length === 0) && savedEnvVars && savedEnvVars.length > 0 && (
        <Notice tone="info" icon={Rocket} title="Variables enregistrées">
          {savedEnvVars.join(', ')} {savedEnvVars.length > 1 ? 'sont enregistrées' : 'est enregistrée'}. Relancez le déploiement pour les appliquer.
        </Notice>
      )}

      {situation === 'in-progress' && lastStatus && (
        <Notice
          tone="warning"
          icon={Loader2}
          title="Déploiement en cours"
          actions={
            <LinkButton href={deploymentsHref} variant="primary" size="sm">
              <TerminalSquare className="h-4 w-4" aria-hidden="true" />
              Suivre les journaux
            </LinkButton>
          }
        >
          {statusInfo(lastStatus).label}. La page se met à jour automatiquement ; le journal est
          disponible sans attendre la fin.
        </Notice>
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
