'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { ArrowLeft, ArrowRight } from 'lucide-react'

import { docsNavFlat } from '@/lib/docs-nav'

export function DocsPager() {
  const pathname = usePathname()
  const index = docsNavFlat.findIndex((item) => item.href === pathname)
  if (index === -1) return null

  const previous = docsNavFlat[index - 1]
  const next = docsNavFlat[index + 1]
  if (!previous && !next) return null

  return (
    <nav aria-label="Pages de documentation" className="mt-10 grid gap-3 border-t border-border pt-6 sm:grid-cols-2">
      {previous ? (
        <Link
          href={previous.href}
          className="group flex min-h-11 flex-col justify-center rounded-xl border border-border bg-card px-4 py-3 transition-colors duration-200 ease-out-expo hover:border-primary/30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <span className="flex items-center gap-1 text-xs text-muted-foreground">
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            Précédent
          </span>
          <span className="mt-0.5 text-sm font-semibold text-foreground">{previous.title}</span>
        </Link>
      ) : (
        <span aria-hidden="true" />
      )}
      {next ? (
        <Link
          href={next.href}
          className="group flex min-h-11 flex-col justify-center rounded-xl border border-border bg-card px-4 py-3 text-right transition-colors duration-200 ease-out-expo hover:border-primary/30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:col-start-2"
        >
          <span className="flex items-center justify-end gap-1 text-xs text-muted-foreground">
            Suivant
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </span>
          <span className="mt-0.5 text-sm font-semibold text-foreground">{next.title}</span>
        </Link>
      ) : null}
    </nav>
  )
}
