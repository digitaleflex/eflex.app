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
  title: 'Concepts clés',
  description:
    'Vocabulaire EFLEX : organisation, projet, application, déploiement, domaine, base managée, plan et quotas.',
}

export default function ConceptsPage() {
  return (
    <>
      <DocPageHeader
        badge="Démarrage"
        title="Concepts clés"
        description="EFLEX utilise quelques termes partout dans le portail. Les comprendre évite la plupart des confusions lors d’un premier déploiement."
      />

      <DocSection
        id="hierarchie"
        title="La hiérarchie des objets"
        lead="Chaque niveau a une responsabilité distincte. Un problème se diagnostique souvent en identifiant le bon niveau."
      >
        <DocTable
          head={['Niveau', 'Ce que c’est', 'À savoir']}
          rows={[
            [
              'Organisation',
              'Le conteneur de facturation et d’accès. Chaque projet, base et abonnement y appartient.',
              'Une organisation personnelle est créée à l’inscription. Une agence peut en avoir une seule avec plusieurs membres.',
            ],
            [
              'Projet',
              'Une application déployée depuis un dépôt Git, avec sa branche de production, ses variables et ses paramètres.',
              'C’est l’unité que vous ouvrez depuis le tableau de bord. Supprimer un projet supprime d’abord son application Coolify.',
            ],
            [
              'Application (ProjectApp)',
              'Un dossier déployable à l’intérieur d’un projet, utile pour les monorepos multi-applications.',
              'Chaque projet a toujours au moins une application, même en mono-application.',
            ],
            [
              'Déploiement',
              'Une exécution du pipeline pour une application, à un commit donné.',
              'Un seul déploiement actif par application. Il a un statut, des journaux et un identifiant.',
            ],
            [
              'Domaine',
              'Un nom d’hôte (sous-domaine EFLEX ou domaine personnalisé) rattaché à un projet.',
              'Un domaine personnalisé doit être vérifié côté DNS avant d’être servi.',
            ],
            [
              'Base managée',
              'Une instance PostgreSQL ou Redis provisionnée pour un projet.',
              'Les identifiants sont injectés en variables, jamais affichés en clair.',
            ],
          ]}
        />
      </DocSection>

      <DocSection
        id="utilisateur-role"
        title="Utilisateur, membre et rôle"
        lead="Un utilisateur peut appartenir à plusieurs organisations, avec un rôle différent dans chacune."
      >
        <DocTable
          head={['Rôle', 'Libellé', 'Ce qu’il peut faire']}
          rows={[
            ['owner', 'Propriétaire', 'Tout gérer : projets, membres, facturation et actions sensibles.'],
            ['admin', 'Administrateur', 'Gérer les membres et les projets, accéder à la facturation.'],
            ['billing', 'Facturation', 'Gérer l’abonnement et les paiements, sans accès aux projets ni aux journaux.'],
            ['member', 'Membre', 'Consulter les projets de l’organisation, sans les gérer ni accéder à l’équipe ou à la facturation.'],
          ]}
        />
        <Callout variant="info" title="Pourquoi ça compte">
          Les actions sur les projets (créer, relancer, gérer les bases) exigent un rôle propriétaire ou
          administrateur. Un membre qui ne voit pas un bouton n’a souvent pas le rôle requis, plutôt
          qu’un problème d’interface.
        </Callout>
      </DocSection>

      <DocSection
        id="deploiement"
        title="Le cycle de vie d’un déploiement"
        lead="Un déploiement suit une machine à états stricte. Les états terminaux ne repartent jamais en arrière."
      >
        <DocTable
          head={['État', 'Signification', 'Suite possible']}
          rows={[
            ['queued', 'En file d’attente (BullMQ/Redis).', 'analyzing, failed, cancelled'],
            ['analyzing', 'Lecture du dépôt et résolution du plan de build.', 'provisioning, failed, cancelled'],
            ['provisioning', 'Préparation de l’application et des ressources nécessaires.', 'building, failed, cancelled'],
            ['building', 'Construction de l’image.', 'deploying, failed, cancelled'],
            ['deploying', 'Déploiement de l’image et démarrage du service.', 'live, failed, cancelled'],
            ['live', 'Application en ligne. État terminal.', '—'],
            ['failed', 'Échec. État terminal.', 'nouveau déploiement requis'],
            ['cancelled', 'Annulé par un utilisateur ou le système. État terminal.', 'nouveau déploiement requis'],
          ]}
        />
        <p>
          Un déploiement échoué ou annulé ne remplace pas la version déjà en ligne : le remplacement
          n’a lieu qu’après un déploiement réussi. Un watchdog peut marquer un déploiement en
          <Code>failed</Code> après un délai d’inactivité, même si le worker ne répond plus.
        </p>
      </DocSection>

      <DocSection
        id="notions"
        title="Notions transverses"
        lead="Ces éléments reviennent dans les guides de configuration et d’exploitation."
      >
        <dl className="space-y-5">
          <div>
            <dt className="font-semibold text-foreground">Branche de production</dt>
            <dd className="mt-1 text-muted-foreground">
              La branche dont les push déclenchent les redéploiements automatiques via le webhook
              GitHub. Elle se règle dans les paramètres du projet.
            </dd>
          </div>
          <div>
            <dt className="font-semibold text-foreground">Plan de build (BuildPlan)</dt>
            <dd className="mt-1 text-muted-foreground">
              Le résultat de l’analyse : framework, runtime, commandes, port, services éventuels.
              C’est un objet déterministe, validable et sans secrets.
            </dd>
          </div>
          <div>
            <dt className="font-semibold text-foreground">Abonnement et plan</dt>
            <dd className="mt-1 text-muted-foreground">
              L’abonnement est par organisation. Le plan effectif détermine les limites de membres et
              de domaines. Les détails sont dans{" "}
              <InlineLink href="/docs/equipe-facturation">Équipe et facturation</InlineLink>.
            </dd>
          </div>
          <div>
            <dt className="font-semibold text-foreground">Sauvegarde</dt>
            <dd className="mt-1 text-muted-foreground">
              Une copie des données d’une base managée PostgreSQL. Une sauvegarde qui existe n’est pas
              une restauration testée : cette distinction est reprise dans{" "}
              <InlineLink href="/docs/limites">Limites connues</InlineLink>.
            </dd>
          </div>
        </dl>
      </DocSection>

      <DocSection
        id="ce-que-eflex-fait"
        title="Ce qu’EFLEX fait, et ce qu’il ne fait pas"
        lead="Le périmètre est aussi important que les fonctionnalités."
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="rounded-xl border border-success/30 bg-success/10 p-4">
            <p className="font-semibold text-foreground">EFLEX prend en charge</p>
            <ul className="mt-2 list-disc space-y-1 pl-5 text-sm">
              <li>Le parcours Git → analyse → build → déploiement → HTTPS.</li>
              <li>L’hébergement et l’exploitation du runtime des applications.</li>
              <li>Les variables chiffrées, les domaines et les bases managées.</li>
              <li>Le suivi des déploiements, les journaux et les notifications.</li>
              <li>L’assistance humaine selon le contrat.</li>
            </ul>
          </div>
          <div className="rounded-xl border border-border bg-muted/30 p-4">
            <p className="font-semibold text-foreground">EFLEX ne garantit pas</p>
            <ul className="mt-2 list-disc space-y-1 pl-5 text-sm">
              <li>Une restauration automatique de vos données métier.</li>
              <li>Un support illimité ou un SLA d’entreprise non contractualisé.</li>
              <li>Que toute stack détectée soit certifiée en production.</li>
              <li>Que vos sauvegardes soient testées sans votre propre procédure.</li>
            </ul>
          </div>
        </div>
      </DocSection>
    </>
  )
}
