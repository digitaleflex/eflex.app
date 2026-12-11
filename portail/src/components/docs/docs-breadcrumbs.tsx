'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { ChevronRight } from 'lucide-react'

import { docsNav } from '@/lib/docs-nav'

export function DocsBreadcrumbs() {
  const pathname = usePathname()

  let groupTitle: string | undefined
  let pageTitle: string | undefined

  for (const group of docsNav) {
    const item = group.items.find((entry) => entry.href === pathname)
    if (item) {
      groupTitle = group.title
      pageTitle = item.title
      break
    }
  }

  if (!pageTitle) return null

  const isHome = pathname === '/docs'
  if (isHome) return null

  return (
    <nav aria-label="Fil d’Ariane" className="mb-6">
      <ol className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
        <li>
          <Link
            href="/docs"
            className="rounded-md transition-colors duration-200 ease-out-expo hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            Documentation
          </Link>
        </li>
        {!isHome && groupTitle ? (
          <li className="flex items-center gap-1.5">
            <ChevronRight className="h-3.5 w-3.5 text-muted-foreground/70" aria-hidden="true" />
            <span>{groupTitle}</span>
          </li>
        ) : null}
        {!isHome && pageTitle ? (
          <li className="flex items-center gap-1.5">
            <ChevronRight className="h-3.5 w-3.5 text-muted-foreground/70" aria-hidden="true" />
            <span className="font-medium text-foreground" aria-current="page">
              {pageTitle}
            </span>
          </li>
        ) : null}
      </ol>
    </nav>
  )
}
