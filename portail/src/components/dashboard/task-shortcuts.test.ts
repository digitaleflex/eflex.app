import { describe, expect, it } from 'vitest'
import { taskShortcuts } from '@/components/dashboard/task-shortcuts'

describe('taskShortcuts', () => {
  it('couvre les six tâches dans l’ordre, avec un seul bouton principal', () => {
    const shortcuts = taskShortcuts({ canManage: true, canInvite: true })
    expect(shortcuts.map((s) => s.id)).toEqual(['new', 'status', 'failed', 'domains', 'backups', 'invite'])
    expect(shortcuts.filter((s) => s.primary)).toHaveLength(1)
    expect(shortcuts[0]).toMatchObject({ id: 'new', label: 'Nouveau projet', href: '/dashboard/new', primary: true })
  })

  it('ne propose ni création ni invitation sans les droits', () => {
    const shortcuts = taskShortcuts({ canManage: false, canInvite: false })
    expect(shortcuts.map((s) => s.id)).toEqual(['status', 'failed', 'domains', 'backups'])
    expect(shortcuts.some((s) => s.primary)).toBe(false)
  })

  it('garde l’invitation aux gestionnaires d’équipe même sans gestion de projets', () => {
    const shortcuts = taskShortcuts({ canManage: false, canInvite: true })
    expect(shortcuts.map((s) => s.id)).toContain('invite')
  })

  it('pointe chaque tâche vers une page existante, sans agréger les secrets', () => {
    const hrefs = taskShortcuts({ canManage: true, canInvite: true }).map((s) => s.href)
    expect(hrefs).toEqual([
      '/dashboard/new',
      '/dashboard/deployments',
      '/dashboard/activity?status=failed',
      '/dashboard/domains',
      '/dashboard/donnees',
      '/dashboard/organization',
    ])
    expect(hrefs.join(' ')).not.toMatch(/variable|secret|env/i)
  })
})
