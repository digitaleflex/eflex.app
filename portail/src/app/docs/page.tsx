import type { Metadata } from 'next'
import Link from 'next/link'
import {
  ArrowRight,
  BookOpen,
  Code2,
  Database,
  Globe,
  LifeBuoy,
  Rocket,
  ServerCog,
  Settings2,
  ShieldCheck,
  Users,
} from 'lucide-react'

import { docsNav } from '@/lib/docs-nav'
import { DocsSearch } from '@/components/docs/docs-search'
import { Callout, DocSection } from '@/components/docs/doc-blocks'

export const metadata: Metadata = {
  title: 'Documentation',
  description:
    'Guides EFLEX pour déployer, configurer, sécuriser et dépanner vos applications hébergées.',
}

const quickStarts = [
  {
    icon: Rocket,
    title: 'Déployer ma première application',
    description: 'Du dépôt Git à une URL en ligne, étape par étape.',
    href: '/docs/demarrage',
  },
  {
    icon: Globe,
    title: 'Connecter un domaine',
    description: 'DNS, vérification du domaine et certificat HTTPS.',
    href: '/docs/configuration',
  },
  {
    icon: Database,
    title: 'Configurer une base de données',
    description: 'PostgreSQL ou Redis managés, variables injectées.',
    href: '/docs/configuration',
  },
  {
    icon: LifeBuoy,
    title: 'Résoudre un échec de déploiement',
    description: 'Partir du symptôme et trouver la cause probable.',
    href: '/docs/depannage',
  },
]

const popularGuides = [
  { href: '/docs/demarrage', label: 'Premiers pas' },
  { href: '/docs/deploiement', label: 'Déployer une application' },
  { href: '/docs/configuration', label: 'Variables, domaines et bases de données' },
  { href: '/docs/frameworks', label: 'Dépôts et frameworks supportés' },
  { href: '/docs/depannage', label: 'Dépannage' },
  { href: '/docs/limites', label: 'Limites connues' },
]

const personas = [
  {
    icon: Code2,
    title: 'Je déploie un projet',
    description: 'Analyse du dépôt, build, déploiement, journaux et redéploiement.',
    href: '/docs/deploiement',
    linkLabel: 'Voir le guide de déploiement',
  },
  {
    icon: Settings2,
    title: 'Je configure une application',
    description: 'Variables d’environnement, domaines, bases de données et accès GitHub.',
    href: '/docs/configuration',
    linkLabel: 'Configurer un projet',
  },
  {
    icon: Users,
    title: 'Je gère une équipe',
    description: 'Organisation, rôles, quotas, plans et facturation.',
    href: '/docs/equipe-facturation',
    linkLabel: 'Organiser mon équipe',
  },
  {
    icon: ServerCog,
    title: 'J’exploite en production',
    description: 'Sauvegardes, restauration, supervision et incidents.',
    href: '/docs/exploitation',
    linkLabel: 'Voir l’exploitation',
  },
  {
    icon: ShieldCheck,
    title: 'Je vérifie la sécurité',
    description: 'Comptes, secrets chiffrés, isolation et responsabilités partagées.',
    href: '/docs/securite',
    linkLabel: 'Lire la sécurité',
  },
  {
    icon: BookOpen,
    title: 'Je cherche un terme',
    description: 'Définitions des notions utilisées dans le portail et les guides.',
    href: '/docs/glossaire',
    linkLabel: 'Ouvrir le glossaire',
  },
]

export default function DocsPage() {
  return (
    <div className="space-y-0">
      <header className="border-b border-border pb-10">
        <p className="text-sm font-medium text-muted-foreground">Centre de documentation EFLEX</p>
        <h1 className="mt-3 font-display text-display-sm font-extrabold tracking-tight text-balance text-foreground sm:text-4xl">
          Comment pouvons-nous vous aider&nbsp;?
        </h1>
        <p className="mt-4 max-w-2xl text-base leading-7 text-muted-foreground text-pretty sm:text-[1.0625rem]">
          Guides pratiques pour déployer, configurer, administrer et dépanner vos applications sur
          EFLEX. Chaque page décrit le comportement réel de la plateforme.
        </p>

        <div className="mt-6 max-w-xl">
          <DocsSearch variant="bar" />
        </div>

        <div className="mt-5 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-muted-foreground">
          <span className="text-muted-foreground">Guides populaires&nbsp;:</span>
          {popularGuides.map((guide, index) => (
            <span key={guide.href} className="inline-flex items-center gap-2">
              <Link
                href={guide.href}
                className="rounded-md text-foreground/80 underline decoration-border underline-offset-4 transition-colors duration-200 ease-out-expo hover:text-primary hover:decoration-primary/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                {guide.label}
              </Link>
              {index < popularGuides.length - 1 ? (
                <span aria-hidden="true" className="text-border">·</span>
              ) : null}
            </span>
          ))}
        </div>
      </header>

      <DocSection
        id="actions-rapides"
        title="Commencer par une action"
        lead="Choisissez ce que vous voulez faire. Chaque guide vous emmène directement au bon parcours."
      >
        <div className="grid gap-3 sm:grid-cols-2">
          {quickStarts.map((item) => (
            <Link
              key={item.href + item.title}
              href={item.href}
              className="group flex items-start gap-4 rounded-2xl border border-border bg-card p-4 transition-[border-color,box-shadow,background-color] duration-200 ease-out-expo hover:border-primary/30 hover:shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
                <item.icon className="h-5 w-5" aria-hidden="true" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="flex items-center gap-2 text-sm font-semibold text-foreground">
                  {item.title}
                  <ArrowRight
                    className="h-4 w-4 shrink-0 text-muted-foreground transition-transform duration-200 ease-out-expo group-hover:translate-x-0.5 group-hover:text-primary"
                    aria-hidden="true"
                  />
                </span>
                <span className="mt-1 block text-sm leading-relaxed text-muted-foreground">
                  {item.description}
                </span>
              </span>
            </Link>
          ))}
        </div>
      </DocSection>

      <DocSection
        id="parcours"
        title="Explorer par objectif"
        lead="Les guides sont organisés selon les tâches que vous avez réellement à accomplir."
      >
        <div className="grid gap-4 sm:grid-cols-2">
          {personas.map((persona) => (
            <Link
              key={persona.href}
              href={persona.href}
              className="group flex h-full flex-col gap-2 rounded-2xl border border-border bg-card p-5 transition-[border-color,box-shadow] duration-200 ease-out-expo hover:border-primary/30 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <span className="flex items-center gap-2 font-semibold text-foreground">
                <persona.icon className="h-4 w-4 text-primary" aria-hidden="true" />
                {persona.title}
              </span>
              <span className="text-sm leading-relaxed text-muted-foreground">
                {persona.description}
              </span>
              <span className="mt-auto inline-flex items-center gap-1 pt-2 text-sm font-medium text-primary">
                {persona.linkLabel}
                <ArrowRight
                  className="h-3.5 w-3.5 transition-transform duration-200 ease-out-expo group-hover:translate-x-0.5"
                  aria-hidden="true"
                />
              </span>
            </Link>
          ))}
        </div>
      </DocSection>

      <DocSection
        id="toutes-les-pages"
        title="Toute la documentation"
        lead="L’ensemble des guides, classés par thème. La même structure se retrouve dans la navigation latérale."
      >
        <div className="grid gap-6 sm:grid-cols-2">
          {docsNav.map((group) => (
            <div key={group.title} className="rounded-2xl border border-border bg-card p-5">
              <h3 className="text-sm font-semibold text-foreground">{group.title}</h3>
              <ul className="mt-3 space-y-2">
                {group.items.map((item) => (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      className="group flex items-start gap-2 rounded-md text-sm text-muted-foreground transition-colors duration-200 ease-out-expo hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      <ArrowRight
                        className="mt-0.5 h-3.5 w-3.5 shrink-0 text-muted-foreground/70 transition-transform duration-200 ease-out-expo group-hover:translate-x-0.5 group-hover:text-primary"
                        aria-hidden="true"
                      />
                      <span>
                        <span className="font-medium text-foreground/90 group-hover:text-foreground">
                          {item.title}
                        </span>
                        <span className="block text-xs leading-relaxed text-muted-foreground">
                          {item.description}
                        </span>
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </DocSection>

      <DocSection
        id="fiabilite"
        title="Des informations fiables"
        lead="La documentation décrit EFLEX tel qu’il fonctionne aujourd’hui."
      >
        <Callout variant="info" title="Comment lire cette documentation">
          <p>
            Une fonctionnalité est présentée comme disponible seulement si un parcours complet existe
            dans le produit. Les limites sont indiquées explicitement quand un comportement dépend de
            la configuration ou n’est pas garanti.
          </p>
        </Callout>
        <p className="text-sm leading-relaxed text-muted-foreground">
          En cas de divergence, le code et les tests du dépôt font foi. Le référentiel d’architecture
          se trouve dans <code className="rounded-md bg-muted px-1.5 py-0.5 font-mono text-xs text-foreground">docs/architecture/eflex/</code>.
        </p>
      </DocSection>

      <DocSection
        id="besoin-daide"
        title="Besoin d’aide ?"
        lead="Si un guide ne répond pas à votre cas, contactez le support avec le contexte utile."
      >
        <div className="grid gap-3 sm:grid-cols-3">
          <Link
            href="/contact"
            className="group rounded-2xl border border-border bg-card p-4 transition-[border-color,box-shadow] duration-200 ease-out-expo hover:border-primary/30 hover:shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <span className="flex items-center gap-2 text-sm font-semibold text-foreground">
              <LifeBuoy className="h-4 w-4 text-primary" aria-hidden="true" />
              Contacter le support
            </span>
            <span className="mt-1 block text-sm text-muted-foreground">Décrivez le symptôme, le projet et l’heure observée.</span>
          </Link>
          <Link
            href="/status"
            className="group rounded-2xl border border-border bg-card p-4 transition-[border-color,box-shadow] duration-200 ease-out-expo hover:border-primary/30 hover:shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <span className="flex items-center gap-2 text-sm font-semibold text-foreground">
              <ServerCog className="h-4 w-4 text-primary" aria-hidden="true" />
              Statut des services
            </span>
            <span className="mt-1 block text-sm text-muted-foreground">Vérifiez l’état de la plateforme avant d’investiguer.</span>
          </Link>
          <Link
            href="/securite"
            className="group rounded-2xl border border-border bg-card p-4 transition-[border-color,box-shadow] duration-200 ease-out-expo hover:border-primary/30 hover:shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <span className="flex items-center gap-2 text-sm font-semibold text-foreground">
              <ShieldCheck className="h-4 w-4 text-primary" aria-hidden="true" />
              Sécurité
            </span>
            <span className="mt-1 block text-sm text-muted-foreground">Bonnes pratiques, secrets et signalement responsable.</span>
          </Link>
        </div>
      </DocSection>
    </div>
  )
}
