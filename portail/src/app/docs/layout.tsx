import type { ReactNode } from 'react'

import { SiteFooter } from '@/components/marketing/site-footer'
import { SiteHeader } from '@/components/marketing/site-header'
import { DocsBreadcrumbs } from '@/components/docs/docs-breadcrumbs'
import { DocsPager } from '@/components/docs/docs-pager'
import { DocsSidebar } from '@/components/docs/docs-sidebar'
import { DocsToc } from '@/components/docs/docs-toc'

export default function DocsLayout({ children }: { children: ReactNode }) {
  return (
    <div className="homepage-light flex min-h-screen flex-col bg-background text-foreground">
      <a
        href="#contenu"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[60] focus:rounded-lg focus:bg-card focus:px-4 focus:py-2 focus:text-foreground focus:shadow-lg focus:ring-2 focus:ring-ring"
      >
        Aller au contenu
      </a>
      <SiteHeader />
      <div className="container flex-1 py-8 md:py-10">
        <div className="grid gap-8 lg:grid-cols-[15rem_minmax(0,1fr)] lg:gap-10 xl:grid-cols-[15rem_minmax(0,1fr)_13rem]">
          <aside className="lg:sticky lg:top-24 lg:self-start">
            <DocsSidebar />
          </aside>
          <main id="contenu" tabIndex={-1} className="min-w-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-ring">
            <article className="mx-auto max-w-3xl">
              <DocsBreadcrumbs />
              {children}
              <DocsPager />
            </article>
          </main>
          <div className="hidden xl:block">
            <DocsToc />
          </div>
        </div>
      </div>
      <SiteFooter />
    </div>
  )
}
