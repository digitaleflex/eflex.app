import type { Metadata } from 'next'

import {
  Callout,
  DocPageHeader,
  DocSection,
  InlineLink,
} from '@/components/docs/doc-blocks'

export const metadata: Metadata = {
  title: 'Limites connues',
  description:
    'Ce qu’EFLEX ne garantit pas encore : sauvegardes, restauration, rollback, compatibilité, disponibilité et support.',
}

export default function LimitesPage() {
  return (
    <>
      <DocPageHeader
        badge="Transparence"
        title="Limites connues"
        description="Une limite documentée vaut mieux qu’une promesse implicite. Cette page liste ce qu’EFLEX ne garantit pas, pour vous éviter de le supposer."
      />

      <DocSection
        id="donnees"
        title="Données et sauvegardes"
        lead="C’est le domaine où les hypothèses coûtent le plus cher."
      >
        <ul className="list-disc space-y-2 pl-5">
          <li>
            <strong className="text-foreground">Sauvegarde ≠ restauration testée :</strong> une sauvegarde
            existante ne prouve pas qu’une restauration a été validée.
          </li>
          <li>
            <strong className="text-foreground">Volume ≠ sauvegarde :</strong> un disque persistant
            conserve des données tant que le service existe, mais ne protège pas d’une suppression ou d’une corruption.
          </li>
          <li>
            <strong className="text-foreground">Rollback applicatif ≠ restauration complète :</strong> un
            retour de code ne restaure ni la base, ni les volumes, ni les variables.
          </li>
          <li>
            <strong className="text-foreground">Redis n’est pas sauvegardé :</strong> ne l’utilisez pas comme
            stockage durable de données irremplaçables.
          </li>
          <li>
            <strong className="text-foreground">La copie hors serveur dépend d’un stockage configuré :</strong> sans
            S3, la sauvegarde ne quitte pas l’infrastructure locale.
          </li>
          <li>
            <strong className="text-foreground">Pas de restauration à la seconde :</strong> aucun archivage WAL
            n’est garanti. La perte possible correspond aux écritures depuis la dernière sauvegarde réussie.
          </li>
          <li>
            <strong className="text-foreground">Les volumes applicatifs ne sont pas sauvegardés automatiquement :</strong> les
            fichiers écrits par l’application doivent avoir leur propre politique de sauvegarde.
          </li>
        </ul>
      </DocSection>

      <DocSection
        id="deploiement"
        title="Déploiement et compatibilité"
        lead="L’automatisation réduit la friction, elle ne certifie pas votre application."
      >
        <ul className="list-disc space-y-2 pl-5">
          <li>La détection d’un framework n’est pas une certification de production : certains projets nécessitent des ajustements.</li>
          <li>GitLab et Bitbucket ne sont pas encore supportés comme source de déploiement.</li>
          <li>Un seul déploiement actif par application : les demandes parallèles sont ignorées.</li>
          <li>Les plans multi-services sont refusés quand le dépôt ne fournit pas de compose adapté.</li>
          <li>Le multi-applications dépend de la configuration de la plateforme et est limité à 10 dossiers par projet.</li>
          <li>Un déploiement bloqué est interrompu par un watchdog, ce qui peut interrompre un build légitime trop long.</li>
        </ul>
      </DocSection>

      <DocSection
        id="service"
        title="Service et support"
        lead="Ne promettez pas à un client ce qui n’est pas contractualisé."
      >
        <ul className="list-disc space-y-2 pl-5">
          <li>Aucun SLA d’entreprise ni haute disponibilité multi-région n’est garanti par défaut.</li>
          <li>Le support humain est structuré, mais pas illimité dans un forfait d’hébergement.</li>
          <li>Les prix et limites des plans peuvent évoluer : la page Tarifs et la facturation font foi.</li>
          <li>Un abonnement en fin de grâce bloque les nouvelles opérations, sans supprimer vos applications.</li>
        </ul>
      </DocSection>

      <DocSection
        id="securite"
        title="Sécurité"
        lead="Les garde-fous de la plateforme ne remplacent pas la sécurité de votre application."
      >
        <ul className="list-disc space-y-2 pl-5">
          <li>Les configurations fournies sont validées, mais votre code et vos dépendances restent votre responsabilité.</li>
          <li>Les secrets chiffrés restent exposés si un compte autorisé est compromis : protégez les comptes.</li>
          <li>Une suppression de projet ou de base est réelle et peut être irréversible.</li>
          <li>
            <strong className="text-foreground">Protection anti-abus :</strong> un trafic anormalement élevé
            depuis une même source peut être temporairement limité pour protéger la plateforme et les autres
            applications. Si un usage légitime est bloqué, contactez{" "}
            <InlineLink href="/contact">le support</InlineLink>.
          </li>
        </ul>
      </DocSection>

      <DocSection
        id="comment-lire"
        title="Comment lire ces limites"
        lead="Une limite n’est pas un défaut caché : elle est un périmètre assumé."
      >
        <Callout variant="info" title="Statuts utilisés dans la documentation">
          <ul className="mt-1 list-disc space-y-1 pl-5">
            <li><strong>En place</strong> : le parcours existe et est vérifiable.</li>
            <li><strong>Partiel / conditionnel</strong> : fonctionne avec des limites ou selon un drapeau.</li>
            <li><strong>À construire</strong> : aucun parcours complet vérifié.</li>
            <li><strong>Différé</strong> : volontairement hors du périmètre immédiat.</li>
          </ul>
        </Callout>
        <p>
          Si une limite vous bloque pour un usage réel, contactez{" "}
          <InlineLink href="/contact">le support</InlineLink> en décrivant le besoin : c’est le retour
          qui permet de la prioriser, pas une supposition d’équipe.
        </p>
      </DocSection>
    </>
  )
}
