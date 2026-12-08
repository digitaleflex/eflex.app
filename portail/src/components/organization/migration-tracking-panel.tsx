'use client'

import { useMemo, useState } from 'react'
import Link from 'next/link'
import { ArrowRight, Check, CircleAlert, CircleDashed, Loader2 } from 'lucide-react'
import { cn } from '@/lib/utils'
import {
  filterMigrationStates,
  type MigrationFilter,
  type MigrationOverall,
  type ProjectMigrationState,
} from '@/lib/migration-tracking'

const FILTERS: Array<{ id: MigrationFilter; label: string }> = [
  { id: 'all', label: 'Tous' },
  { id: 'todo', label: 'À migrer' },
  { id: 'doing', label: 'En cours' },
  { id: 'done', label: 'Terminés' },
]

const OVERALL: Record<MigrationOverall, { label: string; className: string }> = {
  todo: { label: 'À migrer', className: 'border-warning/30 bg-warning/10 text-warning' },
  doing: { label: 'En cours', className: 'border-info/30 bg-info/10 text-info' },
  done: { label: 'Terminé', className: 'border-success/30 bg-success/10 text-success' },
}

/**
 * Tableau de suivi de migration par projet (MIG-4, #335) : une ligne par
 * projet, filtre « à migrer / en cours / terminé », prochaine action unique
 * et détail des étapes avec leurs preuves. Étapes jamais « faites » sans
 * preuve (voir `lib/migration-tracking.ts`).
 */
export function MigrationTrackingPanel({ states }: { states: ProjectMigrationState[] }) {
  const [filter, setFilter] = useState<MigrationFilter>('all')
  const visible = useMemo(() => filterMigrationStates(states, filter), [states, filter])

  return (
    <section aria-labelledby="migration-tracking-title" id="suivi-migration" className="scroll-mt-28 space-y-3">
      <div>
        <h2 id="migration-tracking-title" className="font-display text-lg font-bold tracking-tight">
          Suivi de migration
        </h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Où en est chaque projet et ce qu’il reste à faire. Une étape n’est cochée que sur preuve.
        </p>
      </div>

      <div className="flex flex-wrap gap-2" role="group" aria-label="Filtrer par état de migration">
        {FILTERS.map((entry) => {
          const active = filter === entry.id
          const count =
            entry.id === 'all' ? states.length : states.filter((state) => state.overall === entry.id).length
          return (
            <button
              key={entry.id}
              type="button"
              onClick={() => setFilter(entry.id)}
              aria-pressed={active}
              className={cn(
                'inline-flex min-h-11 items-center gap-1.5 rounded-lg border px-3 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                active
                  ? 'border-primary bg-primary text-primary-foreground'
                  : 'border-border bg-card text-foreground hover:bg-muted',
              )}
            >
              {entry.label}
              <span className="rounded-full bg-muted px-1.5 text-xs tabular-nums text-muted-foreground">{count}</span>
            </button>
          )
        })}
      </div>

      {visible.length === 0 ? (
        <p className="rounded-xl border border-border bg-card p-4 text-sm text-muted-foreground">
          {states.length === 0
            ? 'Aucun projet dans cette organisation pour l’instant.'
            : 'Aucun projet dans cet état.'}
        </p>
      ) : (
        <ul className="space-y-3">
          {visible.map((state) => {
            const overall = OVERALL[state.overall]
            return (
              <li key={state.projectId} className="rounded-xl border border-border bg-card p-4">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
                  <Link
                    href={`/dashboard/projects/${state.projectId}`}
                    className="min-w-0 flex-1 truncate font-display text-base font-bold hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    {state.name}
                  </Link>
                  <span
                    className={cn(
                      'inline-flex shrink-0 items-center gap-1 rounded-full border px-2 py-0.5 text-xs font-medium',
                      overall.className,
                    )}
                  >
                    {state.overall === 'done' ? (
                      <Check className="h-3.5 w-3.5" aria-hidden="true" />
                    ) : state.overall === 'doing' ? (
                      <Loader2 className="h-3.5 w-3.5" aria-hidden="true" />
                    ) : (
                      <CircleDashed className="h-3.5 w-3.5" aria-hidden="true" />
                    )}
                    {overall.label}
                  </span>
                </div>

                {state.nextAction ? (
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    <CircleAlert className="h-4 w-4 shrink-0 text-warning" aria-hidden="true" />
                    <p className="min-w-0 flex-1 text-sm">
                      Prochaine étape : <span className="font-medium">{state.nextAction.label}</span>
                    </p>
                    <Link
                      href={state.nextAction.href}
                      className="inline-flex min-h-11 shrink-0 items-center gap-1 text-sm font-medium text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      Y aller <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                      <span className="sr-only"> pour {state.name}</span>
                    </Link>
                  </div>
                ) : (
                  <p className="mt-2 text-sm text-muted-foreground">Migration terminée, rien à faire.</p>
                )}

                <details className="mt-2">
                  <summary className="cursor-pointer list-none text-sm font-medium text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring [&::-webkit-details-marker]:hidden">
                    Voir les 6 étapes
                  </summary>
                  <ol className="mt-2 space-y-1.5">
                    {state.steps.map((step) => (
                      <li key={step.id} className="flex items-start gap-2 text-sm">
                        {step.status === 'done' ? (
                          <Check className="mt-0.5 h-4 w-4 shrink-0 text-success" aria-hidden="true" />
                        ) : (
                          <CircleDashed className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                        )}
                        <div className="min-w-0">
                          <p className="font-medium text-foreground">
                            {step.label}
                            <span className="sr-only"> : {step.status === 'done' ? 'fait' : 'à faire'}</span>
                          </p>
                          <p className="text-xs text-muted-foreground">{step.detail}</p>
                        </div>
                      </li>
                    ))}
                  </ol>
                </details>
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}
