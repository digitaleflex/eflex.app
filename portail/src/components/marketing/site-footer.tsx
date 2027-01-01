import Link from 'next/link'
import { getLegalCompanyInfo } from '@/lib/legal-info'
import { BrandLogo } from '@/components/brand-logo'

const productLinks = [
  { href: '/#fonctionnement', label: 'Fonctionnement' },
  { href: '/#fiabilite', label: 'Fiabilité' },
  { href: '/#diagnostic', label: 'Diagnostic' },
  { href: '/#technologies', label: 'Technologies compatibles' },
  { href: '/#questions', label: 'FAQ' },
  { href: '/tarifs', label: 'Tarification' },
]

const resourceLinks = [
  { href: '/docs', label: 'Documentation' },
  { href: '/status', label: 'Statut des services' },
  { href: '/contact', label: 'Contact' },
  { href: '/securite', label: 'Sécurité' },
]

const legalLinks = [
  { href: '/conditions', label: 'Conditions d’utilisation' },
  { href: '/confidentialite', label: 'Politique de confidentialité' },
  { href: '/mentions-legales', label: 'Mentions légales' },
  { href: '/cookies', label: 'Cookies' },
  { href: '/sous-traitants', label: 'Sous-traitants' },
]

function FooterColumn({ title, links }: { title: string; links: { href: string; label: string }[] }) {
  return (
    <div>
      <h2 className="text-sm font-semibold text-foreground">{title}</h2>
      <ul className="mt-3 space-y-1">
        {links.map((link) => (
          <li key={link.href}>
            <Link
              href={link.href}
              className="inline-flex min-h-11 items-center rounded-lg text-sm text-muted-foreground transition-colors duration-200 ease-out-expo hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              {link.label}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  )
}

export function SiteFooter() {
  const company = getLegalCompanyInfo()

  return (
    <footer className="border-t border-border bg-background">
      <div className="container grid grid-cols-2 gap-x-4 gap-y-10 py-12 lg:grid-cols-5">
        <div className="col-span-2 space-y-4 lg:col-span-2">
          <BrandLogo className="h-7 w-auto" />
          <p className="max-w-sm text-sm leading-relaxed text-muted-foreground">
            EFLEX aide les développeurs à mettre leurs applications en ligne depuis GitHub, sans gérer toute l’infrastructure
            serveur.
          </p>
          <div className="text-sm text-muted-foreground">
            <p className="font-medium text-foreground">Contact / support</p>
            <a
              href={`mailto:${company.email}`}
              className="inline-flex min-h-11 items-center rounded-lg text-primary transition-colors hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              {company.email}
            </a>
          </div>
        </div>

        <nav aria-label="Produit">
          <FooterColumn title="Produit" links={productLinks} />
        </nav>
        <nav aria-label="Ressources">
          <FooterColumn title="Ressources" links={resourceLinks} />
        </nav>
        <nav aria-label="Légal">
          <FooterColumn title="Légal" links={legalLinks} />
        </nav>
      </div>
      <div className="container border-t border-border py-6 text-xs text-muted-foreground">
        © 2026 {company.name} · {company.legalForm} · RCCM {company.rccm.split(' (')[0]} · IFU {company.ifu}
      </div>
    </footer>
  )
}
