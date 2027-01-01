/**
 * Navigation de la console : source unique des destinations et de l'état actif.
 * Module pur (aucun import React) pour rester testable sans DOM.
 *
 * Données et Domaines apparaissent dès le premier projet. Déploiements, vue
 * « flotte », seulement à partir de 2 projets ou aux plans `pro`/`agency`
 * (`visibleDashboardTabs`). Les pages restent accessibles par URL directe.
 */

export type DashboardTabKey =
  | 'projects'
  | 'data'
  | 'domains'
  | 'deployments'
  | 'activity'
  | 'usage'
  | 'team'
  | 'notifications'
  | 'settings'

export interface DashboardTab {
  key: DashboardTabKey
  label: string
  href: string
}

/**
 * Ordre de lecture commun au bureau et au téléphone. Les pages agrégées des
 * agences viennent DANS CET ORDRE : Données, puis Domaines, puis Déploiements.
 */
export const DASHBOARD_TABS: readonly DashboardTab[] = [
  { key: 'projects', label: 'Projets', href: '/dashboard' },
  { key: 'data', label: 'Données', href: '/dashboard/donnees' },
  { key: 'domains', label: 'Domaines', href: '/dashboard/domains' },
  { key: 'deployments', label: 'Déploiements', href: '/dashboard/deployments' },
  { key: 'activity', label: 'Activité', href: '/dashboard/activity' },
  { key: 'usage', label: 'Utilisation', href: '/dashboard/usage' },
  { key: 'team', label: 'Équipe', href: '/dashboard/organization' },
  { key: 'settings', label: 'Paramètres', href: '/dashboard/settings' },
]

/** Destinations qui n'ont d'intérêt qu'avec au moins un projet. */
export const PROJECT_TAB_KEYS: readonly DashboardTabKey[] = ['data', 'domains']
/** Destinations « flotte » : pertinentes quand l'organisation gère plusieurs projets. */
export const FLEET_TAB_KEYS: readonly DashboardTabKey[] = ['deployments']

export type FleetPlanId = 'free' | 'starter' | 'pro' | 'agency'

export interface VisibleTabsInput {
  /** Nombre de projets de l'organisation (tous états). */
  projectCount: number
  /** Plan effectif de l'organisation (`effectivePlan`). */
  planId: FleetPlanId
}

/**
 * Destinations affichées dans la barre latérale et la barre mobile.
 * Aucune entrée n'est liée au rôle ici : l'abonnement reste masqué aux
 * membres simples par `canManageBilling`, jamais par la navigation.
 */
export function visibleDashboardTabs({ projectCount, planId }: VisibleTabsInput): DashboardTab[] {
  const paidFleet = planId === 'pro' || planId === 'agency'
  return DASHBOARD_TABS.filter((tab) => {
    if (FLEET_TAB_KEYS.includes(tab.key)) return paidFleet || projectCount > 1
    if (PROJECT_TAB_KEYS.includes(tab.key)) return paidFleet || projectCount > 0
    return true
  })
}

export interface MobileTabs {
  /** Entrées affichées dans la barre inférieure (4 au maximum quand il y a un trop-plein). */
  primary: DashboardTab[]
  /** Entrées restantes, derrière « Plus ». Vide quand tout tient dans la barre. */
  overflow: DashboardTab[]
}

/**
 * Découpe téléphone : 5 entrées maximum dans la barre, « Plus » au-delà
 * (4 entrées + « Plus » = 5 emplacements). Sans trop-plein, tout s'affiche
 * et « Plus » n'existe pas.
 */
export function splitMobileTabs(tabs: readonly DashboardTab[]): MobileTabs {
  if (tabs.length <= 5) return { primary: [...tabs], overflow: [] }
  return { primary: tabs.slice(0, 4), overflow: tabs.slice(4) }
}

/** Retire l'éventuelle requête, l'ancre et la barre oblique finale. */
function normalizePath(pathname: string): string {
  const path = pathname.split(/[?#]/, 1)[0] ?? ''
  const trimmed = path.replace(/\/+$/, '')
  return trimmed === '' ? '/' : trimmed
}

/** Vrai pour la section elle-même et ses sous-pages, jamais pour un préfixe voisin. */
function inSection(path: string, base: string): boolean {
  return path === base || path.startsWith(`${base}/`)
}

/**
 * Section active de la console, ou `null` hors des destinations connues.
 * « Projets » couvre la liste, la création et le détail d'un projet.
 */
export function activeDashboardTab(pathname: string): DashboardTabKey | null {
  const path = normalizePath(pathname)

  if (path === '/dashboard' || path === '/dashboard/new') return 'projects'
  if (inSection(path, '/dashboard/projects')) return 'projects'
  if (inSection(path, '/dashboard/donnees')) return 'data'
  if (inSection(path, '/dashboard/domains')) return 'domains'
  if (inSection(path, '/dashboard/deployments')) return 'deployments'
  if (inSection(path, '/dashboard/activity')) return 'activity'
  if (inSection(path, '/dashboard/usage')) return 'usage'
  if (inSection(path, '/dashboard/organization')) return 'team'
  if (inSection(path, '/dashboard/notifications')) return 'notifications'
  if (inSection(path, '/dashboard/settings')) return 'settings'

  return null
}
