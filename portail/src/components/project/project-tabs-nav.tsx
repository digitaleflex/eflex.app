import Link from 'next/link'
import {
  PROJECT_ADVANCED_TABS,
  PROJECT_MAIN_TABS,
  projectTabHref,
  type ProjectTab,
} from '@/lib/project-tabs'
import { cn } from '@/lib/utils'
import { MoreMenu } from '@/components/more-menu'

export function ProjectTabsNav({
  projectId,
  activeTab,
  deploymentCount,
  variableCount,
  previewCount = 0,
}: {
  projectId: string
  activeTab: ProjectTab
  deploymentCount: number
  variableCount: number
  previewCount?: number
}) {
  const activeAdvanced = PROJECT_ADVANCED_TABS.find((item) => item.id === activeTab)

  const countFor = (id: ProjectTab) => {
    if (id === 'deployments') return deploymentCount
    if (id === 'variables') return variableCount
    if (id === 'previews') return previewCount
    return null
  }

  const renderTab = (item: { id: ProjectTab; label: string; short: string }) => {
    const active = activeTab === item.id
    const count = countFor(item.id)
    return (
      <Link
        key={item.id}
        href={projectTabHref(projectId, item.id)}
        aria-current={active ? 'page' : undefined}
        className={cn(
          'inline-flex min-h-11 shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-lg px-3 text-sm font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:-mb-px sm:shrink sm:justify-start sm:rounded-none sm:border-b-2',
          active
            ? 'bg-muted text-foreground sm:bg-transparent sm:border-foreground'
            : 'text-muted-foreground hover:text-foreground sm:border-transparent',
        )}
      >
        <span className="sm:hidden">{item.short}</span>
        <span className="hidden sm:inline">{item.label}</span>
        {count !== null && count > 0 && (
          <span className="rounded-full bg-muted px-1.5 text-xs font-normal tabular-nums text-muted-foreground">
            {count}
          </span>
        )}
      </Link>
    )
  }

  return (
    // Retour à la ligne plutôt que défilement masqué : toutes les sections restent visibles,
    // et le menu « Plus » n'est pas rogné par un conteneur défilant.
    <nav
      aria-label="Sections du projet"
      className="flex flex-wrap gap-1 rounded-xl border border-border bg-card p-1 sm:items-end sm:gap-0 sm:rounded-none sm:border-0 sm:border-b sm:bg-transparent sm:p-0"
    >
      {PROJECT_MAIN_TABS.map((item) => renderTab(item))}
      <MoreMenu
        label={activeAdvanced?.label ?? 'Plus'}
        buttonClassName={cn(
          'rounded-lg sm:-mb-px sm:rounded-none sm:border-b-2',
          activeAdvanced
            ? 'bg-muted text-foreground sm:bg-transparent sm:border-foreground'
            : 'text-muted-foreground hover:text-foreground sm:border-transparent',
        )}
        items={PROJECT_ADVANCED_TABS.map((item) => ({
          href: projectTabHref(projectId, item.id),
          label: item.label,
          count: countFor(item.id) ?? undefined,
          active: item.id === activeTab,
        }))}
      />
    </nav>
  )
}
