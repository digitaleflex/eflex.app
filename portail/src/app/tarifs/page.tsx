import type { Metadata } from 'next'
import Link from 'next/link'
import { ArrowRight, Check } from 'lucide-react'

import { SiteHeader } from '@/components/marketing/site-header'
import { SiteFooter } from '@/components/marketing/site-footer'
import { PLAN_IDS, PLANS, formatPrice } from '@/lib/plans'

export const metadata: Metadata = {
  title: 'Tarifs',
  description: 'Offres EFLEX : limites réelles par forfait (projets, membres, domaines, ressources par application).',
}

function formatCpu(value: number): string {
  return Number.isInteger(value) ? `${value} vCPU` : `${value} vCPU`
}

function formatMemory(mb: number): string {
  return mb >= 1024 && mb % 1024 === 0 ? `${mb / 1024} Go RAM` : `${mb} Mo RAM`
}

export default function TarifsPage() {
  return (
    <div className="homepage-light flex min-h-screen flex-col bg-background text-foreground">
      <SiteHeader />
      <main id="contenu" tabIndex={-1} className="flex-1">
        <section className="container py-16 md:py-24">
          <div className="mx-auto max-w-2xl text-center">
            <p className="text-sm font-semibold uppercase tracking-wide text-primary">Tarifs</p>
            <h1 className="mt-3 text-display-sm font-extrabold tracking-tight text-balance text-foreground sm:text-display">
              Des offres claires, des limites réelles
            </h1>
            <p className="mx-auto mt-4 max-w-xl text-lead-lg text-muted-foreground text-pretty">
              Chaque forfait indique les limites effectivement appliquées par la plateforme. Les applications déjà
              en ligne ne sont jamais coupées silencieusement.
            </p>
          </div>

          <div className="mx-auto mt-12 grid max-w-6xl gap-6 lg:grid-cols-4">
            {PLAN_IDS.map((id) => {
              const plan = PLANS[id]
              const features = [
                `${formatMemory(plan.maxMemoryMb)} / ${formatCpu(plan.maxCpus)} par application`,
                `${plan.maxBuildsPerMonth} déploiements / mois`,
                `${plan.memberLimit} membres maximum`,
                `${plan.customDomainLimit} domaines personnalisés`,
                'Déploiements depuis GitHub',
                'HTTPS automatique',
              ]
              return (
                <article
                  key={plan.id}
                  className={`flex flex-col rounded-2xl border bg-card p-6 shadow-sm ${
                    plan.highlighted ? 'border-primary ring-1 ring-primary/20' : 'border-border'
                  }`}
                >
                  {plan.highlighted ? (
                    <p className="mb-3 text-xs font-semibold uppercase tracking-wide text-primary">Recommandé</p>
                  ) : (
                    <div className="mb-3 h-4" aria-hidden="true" />
                  )}
                  <h2 className="text-xl font-bold text-foreground">{plan.label}</h2>
                  <p className="mt-2 text-sm text-muted-foreground">{plan.tagline}</p>
                  <p className="mt-5 text-2xl font-extrabold tracking-tight text-foreground">{formatPrice(plan.priceFcfa)}</p>
                  <ul className="mt-6 flex-1 space-y-3 text-sm text-foreground">
                    {features.map((feature) => (
                      <li key={feature} className="flex items-start gap-2">
                        <Check className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
                        <span>{feature}</span>
                      </li>
                    ))}
                  </ul>
                  <Link
                    href="/register"
                    className={`mt-8 inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-5 text-sm font-semibold transition-[background-color,border-color,color,transform] duration-200 ease-out-expo active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background ${
                      plan.highlighted
                        ? 'bg-primary text-primary-foreground shadow-primary hover:bg-primary/90'
                        : 'border border-input bg-background text-foreground hover:bg-muted'
                    }`}
                  >
                    Commencer
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </Link>
                </article>
              )
            })}
          </div>

          <p className="mx-auto mt-8 max-w-3xl text-center text-sm text-muted-foreground">
            Les limites de ressources sont appliquées par défaut à chaque application. Besoin d’un plafond différent
            ou d’un accompagnement ? <Link href="/contact" className="font-medium text-foreground underline underline-offset-4">Contactez-nous</Link>.
          </p>
        </section>
      </main>
      <SiteFooter />
    </div>
  )
}
