'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { BookOpen, ChevronDown, LayoutDashboard } from 'lucide-react'

import { docsNav } from '@/lib/docs-nav'
import { cn } from '@/lib/utils'
import { DocsSearch } from '@/components/docs/docs-search'

function NavList({ onNavigate }: { onNavigate?: () => void }) {
  const pathname = usePathname()

  return (
    <div className="space-y-7">
      {docsNav.map((group) => (
        <div key={group.title}>
          <p className="flex items-center gap-2 px-3 text-[0.6875rem] font-semibold uppercase tracking-[0.08em] text-muted-foreground">
            <span className="h-px w-3 bg-border" aria-hidden="true" />
            {group.title}
          </p>
          <ul className="mt-2 space-y-0.5">
            {group.items.map((item) => {
              const active = pathname === item.href
              return (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    aria-current={active ? 'page' : undefined}
                    onClick={onNavigate}
                    className={cn(
                      'relative flex min-h-11 items-center rounded-lg px-3 text-sm transition-colors duration-200 ease-out-expo focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                      active
                        ? 'bg-primary/10 font-semibold text-primary'
                        : 'text-muted-foreground hover:bg-muted hover:text-foreground',
                    )}
                  >
                    {active ? (
                      <span
                        className="absolute inset-y-2 left-0 w-0.5 rounded-full bg-primary"
                        aria-hidden="true"
                      />
                    ) : null}
                    {item.title}
                  </Link>
                </li>
              )
            })}
          </ul>
        </div>
      ))}
    </div>
  )
}

function DashboardLink({ onNavigate }: { onNavigate?: () => void }) {
  return (
    <div className="mt-6 border-t border-border pt-4">
      <Link
        href="/dashboard"
        onClick={onNavigate}
        className="flex min-h-11 items-center gap-2 rounded-lg px-3 text-sm font-medium text-muted-foreground transition-colors duration-200 ease-out-expo hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <LayoutDashboard className="h-4 w-4" aria-hidden="true" />
        Tableau de bord
      </Link>
    </div>
  )
}

export function DocsSidebar() {
  // L'accueil de la documentation a déjà sa grande recherche : une seule par page (Ctrl K ouvrait les deux).
  const showSearch = usePathname() !== '/docs'

  return (
    <>
      <div className="space-y-3 lg:hidden">
        {showSearch ? <DocsSearch variant="sidebar" /> : null}
        <details className="group rounded-2xl border border-border bg-card p-4">
          <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 text-sm font-semibold text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring [&::-webkit-details-marker]:hidden">
            <BookOpen className="h-4 w-4 text-primary" aria-hidden="true" />
            Parcourir la documentation
            <ChevronDown
              className="ml-auto h-4 w-4 text-muted-foreground transition-transform duration-200 ease-out-expo group-open:rotate-180"
              aria-hidden="true"
            />
          </summary>
          <div className="mt-4 border-t border-border pt-4">
            <NavList />
            <DashboardLink />
          </div>
        </details>
      </div>

      <nav
        aria-label="Documentation"
        className="hidden lg:block lg:max-h-[calc(100vh-7.5rem)] lg:overflow-y-auto lg:overscroll-contain"
      >
        <div className="space-y-5">
          <div>
            <p className="px-1 text-sm font-semibold text-foreground">Documentation</p>
            <p className="mt-1 px-1 text-xs text-muted-foreground">Guides et référence EFLEX</p>
          </div>
          {showSearch ? <DocsSearch variant="sidebar" /> : null}
          <div className="border-t border-border pt-5">
            <NavList />
            <DashboardLink />
          </div>
        </div>
      </nav>
    </>
  )
}
