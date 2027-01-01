import { describe, expect, it } from 'vitest'
import {
  activeDashboardTab,
  DASHBOARD_TABS,
  splitMobileTabs,
  visibleDashboardTabs,
} from '@/lib/dashboard-nav'

describe('activeDashboardTab', () => {
  it('reconnaît chaque destination principale', () => {
    expect(activeDashboardTab('/dashboard')).toBe('projects')
    expect(activeDashboardTab('/dashboard/donnees')).toBe('data')
    expect(activeDashboardTab('/dashboard/domains')).toBe('domains')
    expect(activeDashboardTab('/dashboard/deployments')).toBe('deployments')
    expect(activeDashboardTab('/dashboard/activity')).toBe('activity')
    expect(activeDashboardTab('/dashboard/usage')).toBe('usage')
    expect(activeDashboardTab('/dashboard/organization')).toBe('team')
    expect(activeDashboardTab('/dashboard/notifications')).toBe('notifications')
    expect(activeDashboardTab('/dashboard/settings')).toBe('settings')
  })

  it('garde « Projets » actif pour la création et le détail d’un projet', () => {
    expect(activeDashboardTab('/dashboard/new')).toBe('projects')
    expect(activeDashboardTab('/dashboard/projects')).toBe('projects')
    expect(activeDashboardTab('/dashboard/projects/abc-123')).toBe('projects')
    expect(activeDashboardTab('/dashboard/projects/abc-123/settings')).toBe('projects')
  })

  it('accepte une barre oblique finale, une requête ou une ancre', () => {
    expect(activeDashboardTab('/dashboard/activity/')).toBe('activity')
    expect(activeDashboardTab('/dashboard/settings/?onglet=securite')).toBe('settings')
    expect(activeDashboardTab('/dashboard/notifications#preferences')).toBe('notifications')
  })

  it('ne confond pas un préfixe voisin avec une section', () => {
    expect(activeDashboardTab('/dashboard/activity-old')).toBeNull()
    expect(activeDashboardTab('/dashboard/settingsfoo')).toBeNull()
    expect(activeDashboardTab('/dashboard/projects-archive')).toBeNull()
  })

  it('ne renvoie rien hors de la console', () => {
    expect(activeDashboardTab('/')).toBeNull()
    expect(activeDashboardTab('/status')).toBeNull()
    expect(activeDashboardTab('/dashboard/inconnu')).toBeNull()
    expect(activeDashboardTab('')).toBeNull()
  })
})

describe('DASHBOARD_TABS', () => {
  it('conserve une destination unique par section, dans l’ordre attendu', () => {
    expect(DASHBOARD_TABS.map((tab) => tab.key)).toEqual([
      'projects',
      'data',
      'domains',
      'deployments',
      'activity',
      'usage',
      'team',
      'settings',
    ])
    expect(new Set(DASHBOARD_TABS.map((tab) => tab.href)).size).toBe(DASHBOARD_TABS.length)
  })

  it('range les pages agrégées dans l’ordre Données > Domaines > Déploiements', () => {
    const keys = DASHBOARD_TABS.map((tab) => tab.key)
    expect(keys.indexOf('data')).toBeLessThan(keys.indexOf('domains'))
    expect(keys.indexOf('domains')).toBeLessThan(keys.indexOf('deployments'))
  })
})

describe('visibleDashboardTabs', () => {
  it('donne à un compte solo Données et Domaines, sans la vue flotte', () => {
    expect(visibleDashboardTabs({ projectCount: 1, planId: 'free' }).map((t) => t.key)).toEqual([
      'projects',
      'data',
      'domains',
      'activity',
      'usage',
      'team',
      'settings',
    ])
  })

  it('reste courte sans projet aux plans de base', () => {
    expect(visibleDashboardTabs({ projectCount: 0, planId: 'starter' }).map((t) => t.key)).toHaveLength(5)
  })

  it('affiche la flotte dès 2 projets, même au plan gratuit', () => {
    const keys = visibleDashboardTabs({ projectCount: 2, planId: 'free' }).map((t) => t.key)
    expect(keys).toEqual(['projects', 'data', 'domains', 'deployments', 'activity', 'usage', 'team', 'settings'])
  })

  it('affiche la flotte aux plans pro et agency même avec un seul projet', () => {
    for (const planId of ['pro', 'agency'] as const) {
      const keys = visibleDashboardTabs({ projectCount: 1, planId }).map((t) => t.key)
      expect(keys).toContain('data')
      expect(keys).toContain('domains')
      expect(keys).toContain('deployments')
    }
  })

  it('ne change rien au rôle : l’abonnement reste masqué par canManageBilling, pas par la navigation', () => {
    // Même liste quel que soit le rôle : les pastilles de plan et la carte de
    // facturation sont conditionnées par canManageBilling, pas par ces entrées.
    expect(visibleDashboardTabs({ projectCount: 3, planId: 'free' })).toHaveLength(8)
  })
})

describe('splitMobileTabs', () => {
  it('affiche tout sans « Plus » quand tout tient dans la barre', () => {
    const tabs = visibleDashboardTabs({ projectCount: 0, planId: 'free' })
    const { primary, overflow } = splitMobileTabs(tabs)
    expect(primary.map((t) => t.key)).toEqual(['projects', 'activity', 'usage', 'team', 'settings'])
    expect(overflow).toEqual([])
  })

  it('limite la barre à 4 entrées + « Plus » en cas de trop-plein', () => {
    const tabs = visibleDashboardTabs({ projectCount: 3, planId: 'free' })
    const { primary, overflow } = splitMobileTabs(tabs)
    expect(primary.map((t) => t.key)).toEqual(['projects', 'data', 'domains', 'deployments'])
    expect(overflow.map((t) => t.key)).toEqual(['activity', 'usage', 'team', 'settings'])
    expect(primary).toHaveLength(4)
    expect(overflow).toHaveLength(4)
  })
})
