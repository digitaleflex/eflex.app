import type { CSSProperties } from 'react'
import { ShieldCheck } from 'lucide-react'
import { Ribbon } from '@/components/project/deployment-line'
import { deploymentLine } from '@/lib/deployment-line'
import { cn } from '@/lib/utils'

const STEPS = [
  { title: 'Dépôt', text: 'Relié depuis GitHub' },
  { title: 'Build', text: 'Suivi dans les journaux' },
  { title: 'En ligne', text: 'Sur votre domaine, en HTTPS' },
]

/** La ligne de déploiement de la console, présentée en haut de l'accueil. Aucune donnée de projet fictive. */
export function HeroLine({ className, style }: { className?: string; style?: CSSProperties }) {
  return (
    <div className={cn('rounded-3xl border border-border bg-card p-5 shadow-lg sm:p-8', className)} style={style}>
      <Ribbon segments={deploymentLine('live', true)} draw className="w-full" />
      <ol aria-label="Étapes d’un déploiement" className="mt-5 grid grid-cols-3 gap-3 sm:mt-6">
        {STEPS.map((step) => (
          <li key={step.title} className="min-w-0">
            <span className="block text-sm font-semibold text-foreground sm:text-lg">{step.title}</span>
            <span className="mt-1 block text-xs text-muted-foreground sm:text-sm">{step.text}</span>
          </li>
        ))}
      </ol>
      <p className="mt-5 flex items-start gap-2.5 border-t border-border pt-5 text-sm text-muted-foreground sm:mt-8">
        <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
        Si un déploiement échoue, la version déjà en ligne reste en place.
      </p>
    </div>
  )
}
