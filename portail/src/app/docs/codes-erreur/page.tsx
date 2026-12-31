import type { Metadata } from 'next'

import {
  Callout,
  Code,
  DocPageHeader,
  DocSection,
  DocTable,
  InlineLink,
} from '@/components/docs/doc-blocks'

export const metadata: Metadata = {
  title: 'Codes d’état et erreurs',
  description:
    'Statuts de déploiement, codes d’erreur courants et actions recommandées pour diagnostiquer un problème EFLEX.',
}

export default function CodesErreurPage() {
  return (
    <>
      <DocPageHeader
        badge="Référence"
        title="Codes d’état et erreurs"
        description="Un état n’est pas une erreur : il indique où en est le déploiement. Une erreur indique ce qui a bloqué. Cette page fait le lien entre les deux."
      />

      <DocSection id="etats" title="États d’un déploiement" lead="Cycle normal : queued → analyzing → provisioning → building → deploying → live.">
        <DocTable
          head={['État', 'Signification', 'Action']}
          rows={[
            ['queued', 'En attente dans la file BullMQ.', 'Patienter ; vérifier que le worker tourne si ça dure.'],
            ['analyzing', 'Récupération du dépôt et détection du framework.', 'Vérifier l’accès GitHub et la branche.'],
            ['provisioning', 'Création/mise à jour de l’application dans Coolify.', 'Vérifier le jeton Coolify et les quotas.'],
            ['building', 'Construction de l’image (Nixpacks ou Dockerfile).', 'Lire la première erreur des journaux.'],
            ['deploying', 'Déploiement de l’image et mise en route.', 'Attendre la fin ; sinon annuler et relancer.'],
            ['live', 'Application en ligne.', 'Vérifier le domaine et le HTTPS.'],
            ['failed', 'Échec : la cause est dans les journaux.', 'Lire le motif, corriger, redéployer.'],
            ['cancelled', 'Annulé par l’utilisateur ou par le watchdog.', 'Relancer si besoin.'],
          ]}
        />
      </DocSection>

      <DocSection id="watchdog" title="Délai maximal (watchdog)">
        <p>
          Un déploiement non terminé est automatiquement marqué <Code>failed</Code> après le délai
          configuré (<Code>DEPLOYMENT_TIMEOUT_MINUTES</Code>, 90 min par défaut, 180 min sur le VPS de
          production). Les états terminaux ne sont jamais touchés par le watchdog.
        </p>
        <Callout variant="tip">
          Si un déploiement semble bloqué mais que Coolify a déjà terminé, le portail relit une
          dernière fois le statut et bascule en <Code>live</Code> automatiquement.
        </Callout>
      </DocSection>

      <DocSection id="erreurs" title="Erreurs fréquentes et leur sens">
        <DocTable
          head={['Message', 'Cause', 'Action']}
          rows={[
            ['Délai dépassé', 'Build trop long ou worker interrompu.', 'Optimiser l’image, vérifier les ressources, relancer.'],
            ['La construction a échoué côté hébergement', 'Erreur de build Coolify.', 'Lire les journaux de build.'],
            ['Configuration réseau non appliquée', 'Labels Traefik non appliqués.', 'Vérifier les domaines et relancer.'],
            ['Source image Docker invalide', 'Référence d’image manquante.', 'Corriger le plan ou le Dockerfile.'],
            ['Quota dépassé', 'Limite du plan atteinte.', 'Supprimer un élément ou changer de plan.'],
            ['Composition refusée', 'Clause de sécurité violée.', 'Simplifier le compose.'],
            ['multi_app_disabled', 'Multi-app désactivé (EFLEX_MULTI_APP=0).', 'Activer le drapeau ou réduire à une app.'],
          ]}
        />
      </DocSection>

      <DocSection id="statuts-coolify" title="Statuts Coolify reconnus">
        <p>
          Le portail traduit les statuts Coolify en statuts EFLEX. Statuts considérés comme réussis :
          <Code>finished</Code>, <Code>success</Code>, <Code>live</Code>, <Code>completed</Code>, <Code>running</Code>.
          Statuts d’échec : <Code>failed</Code>, <Code>error</Code>, <Code>cancelled</Code>, <Code>cancelled-by-user</Code>.
          Tout autre statut est traité comme « en cours ».
        </p>
      </DocSection>
    </>
  )
}
