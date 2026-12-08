import Link from 'next/link'
import { Activity, CircleAlert, Database, Globe, Plus, UserPlus, type LucideIcon } from 'lucide-react'
import { LinkButton } from '@/components/link-button'
import { cn } from '@/lib/utils'

export interface TaskShortcut {
  id: string
  label: string
  hint: string
  href: string
  icon: LucideIcon
  primary?: boolean
}

export interface TaskShortcutsInput {
  canManage: boolean
  canInvite: boolean
}

/**
 * Raccourcis par tâche de l'accueil (UI-5, #340), dans l'ordre des six
 * gestes : mettre en ligne, savoir si ça fonctionne, corriger un échec,
 * brancher un domaine, retrouver une sauvegarde, inviter quelqu'un.
 * Un seul bouton principal (« Nouveau projet »), réservé aux rôles qui
 * peuvent créer ; le reste est secondaire.
 */
export function taskShortcuts({ canManage, canInvite }: TaskShortcutsInput): TaskShortcut[] {
  const shortcuts: TaskShortcut[] = []
  if (canManage) {
    shortcuts.push({
      id: 'new',
      label: 'Nouveau projet',
      hint: 'Mettre un dépôt en ligne',
      href: '/dashboard/new',
      icon: Plus,
      primary: true,
    })
  }
  shortcuts.push(
    {
      id: 'status',
      label: 'Voir l’état des projets',
      hint: 'Savoir si ça fonctionne',
      href: '/dashboard/deployments',
      icon: Activity,
    },
    {
      id: 'failed',
      label: 'Corriger un échec',
      hint: 'Reprendre le premier déploiement en échec',
      href: '/dashboard/activity?status=failed',
      icon: CircleAlert,
    },
    {
      id: 'domains',
      label: 'Brancher un domaine',
      hint: 'État DNS et certificats',
      href: '/dashboard/domains',
      icon: Globe,
    },
    {
      id: 'backups',
      label: 'Retrouver une sauvegarde',
      hint: 'Bases et sauvegardes',
      href: '/dashboard/donnees',
      icon: Database,
    },
  )
  if (canInvite) {
    shortcuts.push({
      id: 'invite',
      label: 'Inviter quelqu’un',
      hint: 'Ajouter un membre à l’organisation',
      href: '/dashboard/organization',
      icon: UserPlus,
    })
  }
  return shortcuts
}

export function TaskShortcuts({ canManage, canInvite }: TaskShortcutsInput) {
  const shortcuts = taskShortcuts({ canManage, canInvite })
  if (shortcuts.length === 0) return null
  return (
    <section aria-labelledby="task-shortcuts-title" className="rounded-xl border border-border bg-card p-4">
      <h2 id="task-shortcuts-title" className="text-sm font-semibold">
        Que voulez-vous faire ?
      </h2>
      <ul className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
        {shortcuts.map((shortcut) => {
          const Icon = shortcut.icon
          if (shortcut.primary) {
            return (
              <li key={shortcut.id}>
                <LinkButton href={shortcut.href} className="w-full gap-2 text-sm font-semibold">
                  <Icon className="h-4 w-4" aria-hidden="true" />
                  {shortcut.label}
                </LinkButton>
                <p className="mt-1 px-1 text-xs text-muted-foreground">{shortcut.hint}</p>
              </li>
            )
          }
          return (
            <li key={shortcut.id}>
              <Link
                href={shortcut.href}
                className={cn(
                  'flex min-h-11 items-center gap-3 rounded-lg border border-border bg-background px-3 py-2',
                  'text-sm transition-colors hover:bg-muted/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                )}
              >
                <Icon className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                <span className="min-w-0">
                  <span className="block truncate font-medium">{shortcut.label}</span>
                  <span className="block truncate text-xs text-muted-foreground">{shortcut.hint}</span>
                </span>
              </Link>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
