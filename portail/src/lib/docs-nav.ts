/**
 * Plan de la documentation publique (`/docs`).
 *
 * Source unique de la navigation latérale, du sommaire du hub et de la
 * pagination « précédent / suivant ». Ajouter une page ici la rend visible
 * partout : garder les `href` alignés sur les fichiers de `src/app/docs`.
 */

export interface DocsNavItem {
  title: string
  href: string
  description: string
}

export interface DocsNavGroup {
  title: string
  items: DocsNavItem[]
}

export const docsNav: DocsNavGroup[] = [
  {
    title: 'Démarrage',
    items: [
      {
        title: 'Vue d’ensemble',
        href: '/docs',
        description: 'Ce que fait EFLEX, à qui s’adresse cette documentation et par où commencer.',
      },
      {
        title: 'Premiers pas',
        href: '/docs/demarrage',
        description: 'Du dépôt Git à la première application en ligne, étape par étape.',
      },
      {
        title: 'Concepts clés',
        href: '/docs/concepts',
        description: 'Organisation, projet, application, déploiement : le vocabulaire commun.',
      },
    ],
  },
  {
    title: 'Guides',
    items: [
      {
        title: 'Déployer une application',
        href: '/docs/deploiement',
        description: 'Cycle de déploiement, états, journaux, annulation et redéploiement.',
      },
      {
        title: 'Configurer un projet',
        href: '/docs/configuration',
        description: 'Variables, domaines, bases de données, paramètres et accès GitHub.',
      },
      {
        title: 'Dépôts et frameworks',
        href: '/docs/frameworks',
        description: 'Ce qu’EFLEX détecte, comment fournir un Dockerfile ou un Compose.',
      },
      {
        title: 'Équipe et facturation',
        href: '/docs/equipe-facturation',
        description: 'Organisation, rôles, plans, quotas, paiements et factures.',
      },
    ],
  },
  {
    title: 'Exploitation',
    items: [
      {
        title: 'Exploitation et support',
        href: '/docs/exploitation',
        description: 'Sauvegardes, restauration, supervision, incidents et support.',
      },
      {
        title: 'Sécurité',
        href: '/docs/securite',
        description: 'Comptes, secrets, isolation et responsabilités partagées.',
      },
      {
        title: 'Dépannage',
        href: '/docs/depannage',
        description: 'Partir d’un symptôme, trouver la cause, appliquer l’action.',
      },
      {
        title: 'Limites connues',
        href: '/docs/limites',
        description: 'Ce qu’EFLEX ne garantit pas, pour éviter les fausses attentes.',
      },
    ],
  },
  {
    title: 'Référence',
    items: [
      {
        title: 'Codes d’état et erreurs',
        href: '/docs/codes-erreur',
        description: 'Statuts de déploiement, codes d’erreur et actions recommandées.',
      },
      {
        title: 'Glossaire',
        href: '/docs/glossaire',
        description: 'Les termes employés dans le portail et dans cette documentation.',
      },
    ],
  },
]

/** Toutes les pages, dans l’ordre de lecture (utilisé par la pagination). */
export const docsNavFlat: DocsNavItem[] = docsNav.flatMap((group) => group.items)

export function docsNavItem(href: string): DocsNavItem | undefined {
  return docsNavFlat.find((item) => item.href === href)
}
