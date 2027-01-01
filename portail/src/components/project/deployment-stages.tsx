'use client'

import { useEffect, useState } from 'react'
import { StatusDot } from '@/components/dashboard/status-pill'
import { statusInfo } from '@/lib/project-status'
import type { DeploymentStage } from '@/lib/deployment-item-data'
import { cn } from '@/lib/utils'

const timeFormat = new Intl.DateTimeFormat('fr-FR', {
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
})

/** Durée lisible courte : `12 s`, `3 min 20 s`, `1 h 05 min`. */
export function formatDuration(ms: number): string {
  const total = Math.max(0, Math.round(ms / 1000))
  if (total < 60) return `${total} s`
  const minutes = Math.floor(total / 60)
  if (minutes < 60) return `${minutes} min ${String(total % 60).padStart(2, '0')} s`
  return `${Math.floor(minutes / 60)} h ${String(minutes % 60).padStart(2, '0')} min`
}

/**
 * Compteur de durée : défile chaque seconde tant que le déploiement est en
 * cours, figé sur la durée totale une fois terminé.
 */
export function ElapsedCounter({ start, end, live }: { start: string; end?: string | null; live: boolean }) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    if (!live) return
    const timer = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(timer)
  }, [live])
  const from = new Date(start).getTime()
  const to = live ? now : end ? new Date(end).getTime() : now
  if (!Number.isFinite(from)) return null
  return (
    <span className="inline-flex items-center gap-1 tabular-nums" title={live ? 'Durée écoulée' : 'Durée totale'}>
      <span aria-hidden="true" className={cn('h-1.5 w-1.5 rounded-full', live && 'animate-pulse bg-warning')} />
      {formatDuration(to - from)}
      <span className="sr-only">{live ? 'écoulées, déploiement en cours' : 'au total'}</span>
    </span>
  )
}

/**
 * Estimation fondée sur les derniers déploiements réussis + compteur en
 * direct : l'attente devient lisible au lieu d'être subie.
 */
export function DeploymentEta({ start, averageMs }: { start: string; averageMs: number | null }) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(timer)
  }, [])
  const from = new Date(start).getTime()
  if (!Number.isFinite(from)) return null
  return (
    // L'heure du serveur et celle du navigateur diffèrent toujours un peu : écart attendu.
    <span className="tabular-nums" suppressHydrationWarning>
      En cours depuis {formatDuration(now - from)}
      {averageMs !== null && averageMs > 0 ? ` · ≈ ${formatDuration(averageMs)} d’habitude` : ''}
    </span>
  )
}

/** Durée moyenne des derniers déploiements réussis (ms), ou `null`. */
export function averageLiveDurationMs(
  deployments: readonly { status: string; stages: readonly DeploymentStage[] }[],
  limit = 5,
): number | null {
  const done = deployments
    .filter((deployment) => deployment.status === 'live' && deployment.stages.length > 1)
    .slice(0, limit)
    .map((deployment) => {
      const first = new Date(deployment.stages[0]!.at).getTime()
      const last = new Date(deployment.stages[deployment.stages.length - 1]!.at).getTime()
      return last - first
    })
    .filter((ms) => Number.isFinite(ms) && ms > 0)
  if (done.length === 0) return null
  return done.reduce((sum, ms) => sum + ms, 0) / done.length
}

/**
 * Étapes franchies : frise verticale colorée (vert/bleu/jaune/rouge selon
 * l'état), heure et durée de chaque étape. L'étape en cours pulse.
 */
export function DeploymentStages({ stages }: { stages: readonly DeploymentStage[] }) {
  if (stages.length === 0) return null
  return (
    <ol aria-label="Étapes du déploiement" className="relative space-y-0 border-l-2 border-border pl-0">
      {stages.map((stage, index) => {
        const info = statusInfo(stage.status)
        const previous = index > 0 ? stages[index - 1] : null
        const duration =
          previous != null
            ? new Date(stage.at).getTime() - new Date(previous.at).getTime()
            : null
        const isLast = index === stages.length - 1
        const time = new Date(stage.at)
        return (
          <li key={`${stage.status}-${stage.at}-${index}`} className="relative flex items-start gap-2.5 py-1 pl-4">
            <span aria-hidden="true" className="absolute -left-[7px] top-1.5 bg-card">
              <StatusDot status={stage.status} />
            </span>
            <div className="flex min-w-0 flex-1 flex-wrap items-baseline gap-x-2 gap-y-0.5">
              <span className="text-sm font-medium text-foreground">{info.label}</span>
              <time dateTime={stage.at} className="font-mono text-xs tabular-nums text-muted-foreground">
                {Number.isNaN(time.getTime()) ? stage.at : timeFormat.format(time)}
              </time>
              {duration !== null && Number.isFinite(duration) && duration >= 0 && (
                <span className="rounded-full bg-muted px-1.5 py-0.5 font-mono text-xs tabular-nums text-muted-foreground">
                  +{formatDuration(duration)}
                </span>
              )}
              {isLast && info.inProgress && (
                <span className="text-xs font-medium text-warning">en cours…</span>
              )}
            </div>
          </li>
        )
      })}
    </ol>
  )
}
