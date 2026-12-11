import type { Metadata } from 'next'
import type { ReactNode } from 'react'

import {
  DocPageHeader,
  DocSection,
  InlineLink,
} from '@/components/docs/doc-blocks'

export const metadata: Metadata = {
  title: 'Glossaire',
  description:
    'Définitions des termes EFLEX : organisation, projet, application, déploiement, plan de build, domaine, base managée, rollback.',
}

type Term = { term: string; definition: ReactNode }

const terms: Term[] = [
  {
    term: 'Organisation',
    definition:
      'Conteneur des membres, projets, bases et abonnement. Chaque compte a une organisation personnelle ; une agence peut partager la sienne.',
  },
  {
    term: 'Projet',
    definition:
      'Application déployée depuis un dépôt Git, avec sa branche de production, ses variables, ses domaines et ses déploiements.',
  },
  {
    term: 'Application (ProjectApp)',
    definition:
      'Dossier déployable d’un projet. Toujours au moins une par projet ; plusieurs en configuration multi-applications.',
  },
  {
    term: 'Déploiement',
    definition:
      'Une exécution du pipeline pour une application, à un commit donné, avec un statut et des journaux.',
  },
  {
    term: 'Plan de build (BuildPlan)',
    definition:
      'Résultat déterministe de l’analyse : framework, runtime, commandes, port, services éventuels. Il ne contient aucun secret.',
  },
  {
    term: 'Branche de production',
    definition:
      'Branche dont les push déclenchent les redéploiements automatiques via le webhook GitHub.',
  },
  {
    term: 'Sous-domaine EFLEX',
    definition:
      'Adresse fournie automatiquement sous le domaine de la plateforme, par exemple <slug>.<domaine>.',
  },
  {
    term: 'Domaine personnalisé',
    definition:
      'Votre propre nom de domaine, rattaché à un projet après vérification DNS. Limité par le plan.',
  },
  {
    term: 'Base managée',
    definition:
      'Instance PostgreSQL ou Redis provisionnée pour un projet, dont les identifiants sont injectés en variables.',
  },
  {
    term: 'Rollback',
    definition:
      'Nouveau déploiement du commit d’une version précédente. Il ne restaure pas les données.',
  },
  {
    term: 'Sauvegarde / restauration',
    definition:
      'Copie des données d’une base, puis remplacement de la base actuelle par cette copie. Les deux étapes sont distinctes et la seconde doit être testée.',
  },
  {
    term: 'Watchdog',
    definition:
      'Processus qui marque en échec un déploiement bloqué trop longtemps, afin de ne pas verrouiller l’application indéfiniment.',
  },
  {
    term: 'Past due',
    definition:
      'Statut d’un abonnement échu, pendant puis après les 7 jours de grâce. Les applications restent, les nouvelles opérations sont bloquées.',
  },
  {
    term: 'Webhook',
    definition:
      'Requête envoyée par GitHub (ou un fournisseur de paiement) à EFLEX. Sa signature est vérifiée et les doublons sont ignorés.',
  },
]

export default function GlossairePage() {
  return (
    <>
      <DocPageHeader
        badge="Référence"
        title="Glossaire"
        description="Les termes employés dans le portail, les journaux et cette documentation, avec leur sens exact chez EFLEX."
      />

      <DocSection
        id="termes"
        title="Termes"
        lead="Une définition courte, orientée usage."
      >
        <dl className="space-y-5">
          {terms.map((item) => (
            <div key={item.term} className="border-b border-border pb-4 last:border-0 last:pb-0">
              <dt className="font-semibold text-foreground">{item.term}</dt>
              <dd className="mt-1 text-sm leading-relaxed text-muted-foreground sm:text-base">
                {item.definition}
              </dd>
            </div>
          ))}
        </dl>
      </DocSection>

      <DocSection
        id="voir-aussi"
        title="Voir aussi"
        lead="Les concepts sont développés dans ces pages."
      >
        <ul className="list-disc space-y-2 pl-5">
          <li><InlineLink href="/docs/concepts">Concepts clés</InlineLink></li>
          <li><InlineLink href="/docs/deploiement">Déployer une application</InlineLink></li>
          <li><InlineLink href="/docs/limites">Limites connues</InlineLink></li>
        </ul>
      </DocSection>
    </>
  )
}
