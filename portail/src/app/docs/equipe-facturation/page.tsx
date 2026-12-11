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
  title: 'Équipe et facturation',
  description:
    'Organisations, rôles, invitations, plans EFLEX, quotas, périodes de grâce, paiements et factures.',
}

export default function EquipeFacturationPage() {
  return (
    <>
      <DocPageHeader
        badge="Guide"
        title="Équipe et facturation"
        description="EFLEX fonctionne par organisation : c’est elle qui porte les membres, les projets et l’abonnement. Voici comment la gérer sans mauvaise surprise."
      />

      <DocSection
        id="organisation"
        title="Organisation et membres"
        lead="Chaque compte possède une organisation personnelle créée à l’inscription. Une agence peut travailler dans une organisation partagée."
      >
        <ul className="list-disc space-y-2 pl-5">
          <li>Un utilisateur peut appartenir à plusieurs organisations et basculer de l’une à l’autre.</li>
          <li>Les invitations se font par e-mail ; l’invité accepte depuis le lien reçu.</li>
          <li>Le nombre de membres est limité par le plan.</li>
          <li>Les projets, bases de données et abonnements appartiennent à l’organisation, pas à la personne.</li>
        </ul>
        <Callout variant="info" title="Quitter une organisation">
          Si vous quittez une organisation, vous perdez l’accès à ses projets. Un propriétaire ou un
          administrateur devra vous réinviter.
        </Callout>
      </DocSection>

      <DocSection
        id="roles"
        title="Rôles et permissions"
        lead="Les boutons visibles dépendent de votre rôle. Les actions sensibles sont aussi vérifiées côté serveur."
      >
        <DocTable
          head={['Rôle', 'Projets', 'Membres', 'Facturation']}
          rows={[
            ['Propriétaire (owner)', 'Oui', 'Oui', 'Oui'],
            ['Administrateur (admin)', 'Oui', 'Oui', 'Oui'],
            ['Facturation (billing)', 'Non', 'Non', 'Oui'],
            ['Membre (member)', 'Lecture seule', 'Non', 'Non'],
          ]}
        />
        <p>
          Créer ou relancer un déploiement exige un rôle propriétaire ou administrateur. Un membre qui
          ne voit pas une action n’a probablement pas le rôle requis.
        </p>
      </DocSection>

      <DocSection
        id="plans"
        title="Plans et limites"
        lead="Le plan effectif dépend de l’abonnement actif de l’organisation. Les prix sont en FCFA."
      >
        <DocTable
          head={['Plan', 'Prix', 'Membres', 'Domaines personnalisés']}
          rows={[
            ['Découverte', 'Gratuit', '5', '5'],
            ['Starter', '12 000 FCFA / mois', '10', '10'],
            ['Pro', '29 000 FCFA / mois', '25', '25'],
            ['Agence', '59 000 FCFA / mois', '50', '50'],
          ]}
          caption="Les limites de projets sont aujourd’hui gérées par l’exploitant et peuvent être ajustées par organisation. Les prix et limites affichés ici doivent rester alignés sur la page Tarifs."
        />
        <p>
          Les limites s’appliquent à la création : un projet ou un domaine au-delà du quota est refusé
          avec un message explicite. Un abonnement inactif n’accorde pas les limites d’un plan payant.
        </p>
      </DocSection>

      <DocSection
        id="cycle"
        title="Cycle de vie de l’abonnement"
        lead="Un impayé ne détruit pas vos applications, mais il bloque les nouvelles opérations payantes."
      >
        <ol className="list-decimal space-y-2 pl-5">
          <li>
            Un abonnement <Code>active</Code> ou <Code>trialing</Code> accorde les limites de son plan.
          </li>
          <li>
            À l’échéance, un abonnement non renouvelé passe en <Code>past_due</Code> et bénéficie de 7 jours de grâce.
          </li>
          <li>
            Pendant la grâce, les applications continuent de tourner. À la fin, le statut reste{" "}
            <Code>past_due</Code> : les créations et les nouveaux déploiements sont bloqués, mais les
            applications et les données restent intactes.
          </li>
          <li>
            Un paiement valide réactive l’abonnement et prolonge la période de 30 jours.
          </li>
        </ol>
        <Callout variant="warning" title="Ce qui est bloqué, ce qui ne l’est pas">
          Fin de grâce : pas de nouveau projet ni de nouveau déploiement. Les sites déjà en ligne
          continuent de répondre et aucune donnée n’est supprimée. Les propriétaires et administrateurs
          reçoivent une notification avec un lien vers la facturation.
        </Callout>
      </DocSection>

      <DocSection
        id="paiements"
        title="Paiements et factures"
        lead="La facturation est gérée depuis la page organisation du tableau de bord."
      >
        <ul className="list-disc space-y-2 pl-5">
          <li>Les paiements en ligne passent par Kkiapay ou FedaPay, selon la configuration du service.</li>
          <li>L’activation n’a lieu qu’après confirmation du paiement (vérification serveur ou webhook signé).</li>
          <li>Un paiement en attente non confirmé expire ; il ne faut pas le considérer comme payé.</li>
          <li>Les factures sont téléchargeables en PDF depuis l’historique des paiements.</li>
          <li>Un changement de plan peut faire l’objet d’une demande en attente traitée par l’exploitant.</li>
        </ul>
        <p>
          Pour un problème de facturation, contactez le support en indiquant l’organisation, la
          référence de paiement et la date. Ne partagez jamais une clé de paiement complète.
        </p>
      </DocSection>

      <DocSection
        id="agences"
        title="Travailler avec des clients finaux"
        lead="EFLEX est pensé d’abord pour l’agence ou le développeur ; la relation commerciale avec le client final reste la vôtre."
      >
        <p>
          Une agence peut regrouper plusieurs projets clients dans une ou plusieurs organisations,
          inviter un client avec un rôle limité, et conserver la propriété des accès. La facturation
          EFLEX s’adresse à l’organisation qui porte l’abonnement, pas automatiquement au client final.
        </p>
        <p>
          Pour une migration de comptes ou de projets entre organisations, documentez la source, la
          cible, les accès à retirer et les données à sauvegarder. La{" "}
          <InlineLink href="/docs/exploitation">page exploitation</InlineLink> détaille les sauvegardes.
        </p>
      </DocSection>
    </>
  )
}
