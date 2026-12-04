'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { Cpu, Gauge, MemoryStick, RefreshCw, Users } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

export type UsageProject = {
  id: string
  name: string
  apps: Array<{ id: string; name: string; deployed: boolean }>
}

export type ExecutionResourceProfileView = {
  id: string
  label: string
  cpuLimit: string | null
  memoryLimit: string | null
  diskLimit: string | null
  enforcement: 'not_enforced' | 'configured' | 'unknown'
  summary: string
  details: string[]
  overageBehavior: string[]
  remainingWork: string[]
}

export type UsageQuotaSummary = {
  planLabel: string
  phase: string
  apps: { used: number; limit: number }
  members: { used: number; limit: number }
  customDomains: { used: number; maxPerProject: number; limitPerProject: number }
  executionResources?: ExecutionResourceProfileView
  perPlanExecutionEnforced?: boolean
}

type MetricsPayload = {
  available: boolean
  cpuPercent: number | null
  memoryUsedMb: number | null
  memoryLimitMb: number | null
  memoryPercent: number | null
  sampledAt: string | null
  message?: string
}

type Sample = {
  key: string
  projectId: string
  projectName: string
  appId: string
  appName: string
  loading: boolean
  error: string | null
  metrics: MetricsPayload | null
}

function formatPercent(value: number | null): string {
  if (value === null || !Number.isFinite(value)) return '—'
  return `${value.toLocaleString('fr-FR', { maximumFractionDigits: 1 })} %`
}

function formatMemory(usedMb: number | null, limitMb: number | null): string {
  if (usedMb === null || !Number.isFinite(usedMb)) return '—'
  const fmt = (mb: number) =>
    mb >= 1024
      ? `${(mb / 1024).toLocaleString('fr-FR', { maximumFractionDigits: 2 })} Go`
      : `${mb.toLocaleString('fr-FR', { maximumFractionDigits: 0 })} Mo`
  if (limitMb !== null && Number.isFinite(limitMb)) {
    return `${fmt(usedMb)} / ${fmt(limitMb)}`
  }
  return fmt(usedMb)
}

function Meter({ value, label, className }: { value: number | null; label: string; className?: string }) {
  const known = value !== null && Number.isFinite(value)
  const pct = known ? Math.max(0, Math.min(100, value)) : 0
  return (
    <div
      className={cn('mt-2 h-1.5 w-full overflow-hidden rounded-full bg-muted', className)}
      role="meter"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={known ? Math.round(pct) : undefined}
      aria-valuetext={known ? formatPercent(value) : 'Indisponible'}
    >
      <div
        className={cn('h-full rounded-full transition-[width] duration-300', known ? 'bg-primary' : 'bg-muted-foreground/20')}
        style={{ width: known ? `${pct}%` : '100%' }}
      />
    </div>
  )
}


function phaseLabel(phase: string): string {
  switch (phase) {
    case 'trialing':
      return 'Essai'
    case 'active':
      return 'Actif'
    case 'past_due':
      return 'Paiement en retard'
    case 'expired':
      return 'Expiré'
    case 'pending':
      return 'En attente'
    case 'cancelled':
      return 'Résilié'
    case 'free':
    default:
      return 'Gratuit'
  }
}

function QuotaBar({ used, limit, label }: { used: number; limit: number; label: string }) {
  const unlimited = !Number.isFinite(limit)
  const ratio = unlimited ? 0 : limit > 0 ? Math.max(0, Math.min(1, used / limit)) : 0
  return (
    <div
      className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-muted"
      role="meter"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={unlimited ? undefined : limit}
      aria-valuenow={used}
      aria-valuetext={unlimited ? `${used} sur illimité` : `${used} sur ${limit}`}
    >
      <div
        className={cn(
          'h-full rounded-full transition-[width] duration-300',
          !unlimited && ratio >= 1 ? 'bg-destructive' : !unlimited && ratio >= 0.8 ? 'bg-warning' : 'bg-primary',
        )}
        style={{ width: `${unlimited ? 0 : Math.min(100, ratio * 100)}%` }}
      />
    </div>
  )
}

export function UsageView({ projects, quota }: { projects: UsageProject[]; quota?: UsageQuotaSummary }) {
  const targets = useMemo(
    () =>
      projects.flatMap((project) =>
        project.apps
          .filter((app) => app.deployed)
          .map((app) => ({
            key: `${project.id}:${app.id || 'primary'}`,
            projectId: project.id,
            projectName: project.name,
            appId: app.id,
            appName: app.name,
          })),
      ),
    [projects],
  )

  const [samples, setSamples] = useState<Sample[]>(() =>
    targets.map((t) => ({ ...t, loading: true, error: null, metrics: null })),
  )

  useEffect(() => {
    setSamples(targets.map((t) => ({ ...t, loading: true, error: null, metrics: null })))
  }, [targets])

  const fetchOne = useCallback(async (target: (typeof targets)[number]): Promise<Partial<Sample>> => {
    try {
      const query = target.appId ? `?appId=${encodeURIComponent(target.appId)}` : ''
      const response = await fetch(`/api/projects/${target.projectId}/metrics${query}`, { cache: 'no-store' })
      const data = await response.json().catch(() => ({}))
      if (!response.ok) {
        return { loading: false, error: data.error ?? 'Métriques indisponibles.', metrics: null }
      }
      return { loading: false, error: null, metrics: (data.metrics ?? null) as MetricsPayload | null }
    } catch {
      return { loading: false, error: 'Impossible de contacter le serveur.', metrics: null }
    }
  }, [])

  const refresh = useCallback(async () => {
    setSamples(targets.map((t) => ({ ...t, loading: true, error: null, metrics: null })))
    const queue = [...targets]
    const run = async () => {
      for (;;) {
        const next = queue.shift()
        if (!next) return
        const patch = await fetchOne(next)
        setSamples((prev) => prev.map((s) => (s.key === next.key ? { ...s, ...patch } : s)))
      }
    }
    await Promise.all(Array.from({ length: Math.min(4, targets.length || 1) }, () => run()))
  }, [targets, fetchOne])

  useEffect(() => {
    void refresh()
  }, [refresh])

  const loading = samples.some((s) => s.loading)
  const sampledAt = samples.map((s) => s.metrics?.sampledAt).find((v): v is string => Boolean(v)) ?? null

  return (
    <div className="space-y-6">
      <header className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="space-y-1">
          <h1 className="font-display text-2xl font-bold tracking-tight text-balance">Utilisation</h1>
          <p className="max-w-2xl text-sm text-muted-foreground">
            Quotas de votre organisation et mesures CPU/mémoire en direct quand l’hébergement les expose.
          </p>
        </div>
        <Button type="button" variant="outline" size="sm" onClick={() => void refresh()} loading={loading}>
          <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
          Actualiser
        </Button>
      </header>

      {quota && (
        <section aria-labelledby="usage-quota-title" className="rounded-xl border border-border bg-card p-4 sm:p-5">
          <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
            <h2 id="usage-quota-title" className="flex items-center gap-2 text-sm font-semibold">
              <Gauge className="h-4 w-4 text-primary" aria-hidden="true" />
              Quotas du plan
            </h2>
            <p className="text-xs text-muted-foreground">
              <span className="font-medium text-foreground">{quota.planLabel}</span> · {phaseLabel(quota.phase)}
            </p>
          </div>
          <dl className="mt-4 grid gap-3 sm:grid-cols-3">
            <div className="rounded-lg border border-border bg-background p-3">
              <dt className="text-xs font-medium text-muted-foreground">Applications</dt>
              <dd className="mt-1">
                <p className="font-mono text-base font-semibold tabular-nums">
                  {quota.apps.used.toLocaleString('fr-FR')} / {Number.isFinite(quota.apps.limit) ? quota.apps.limit.toLocaleString('fr-FR') : 'Illimité'}
                </p>
                <QuotaBar used={quota.apps.used} limit={quota.apps.limit} label="Quota d’applications" />
              </dd>
            </div>
            <div className="rounded-lg border border-border bg-background p-3">
              <dt className="flex items-center gap-2 text-xs font-medium text-muted-foreground">
                <Users className="h-4 w-4 shrink-0" aria-hidden="true" />
                Membres
              </dt>
              <dd className="mt-1">
                <p className="font-mono text-base font-semibold tabular-nums">
                  {quota.members.used.toLocaleString('fr-FR')} / {quota.members.limit.toLocaleString('fr-FR')}
                </p>
                <QuotaBar used={quota.members.used} limit={quota.members.limit} label="Quota de membres" />
              </dd>
            </div>
            <div className="rounded-lg border border-border bg-background p-3">
              <dt className="text-xs font-medium text-muted-foreground">Domaines personnalisés</dt>
              <dd className="mt-1">
                <p className="font-mono text-base font-semibold tabular-nums">
                  {quota.customDomains.used.toLocaleString('fr-FR')}
                  <span className="ml-1 text-xs font-normal text-muted-foreground">au total</span>
                </p>
                <p className="mt-1 text-xs text-muted-foreground tabular-nums">
                  Max par projet : {quota.customDomains.maxPerProject.toLocaleString('fr-FR')} / {quota.customDomains.limitPerProject.toLocaleString('fr-FR')}
                </p>
                <QuotaBar
                  used={quota.customDomains.maxPerProject}
                  limit={quota.customDomains.limitPerProject}
                  label="Utilisation maximale de domaines par projet"
                />
              </dd>
            </div>
          </dl>
        </section>
      )}

      <section aria-labelledby="usage-apps-title" className="rounded-xl border border-border bg-card">
        <div className="flex flex-wrap items-end justify-between gap-2 border-b border-border px-4 py-4 sm:px-5">
          <div>
            <h2 id="usage-apps-title" className="text-sm font-semibold">Applications</h2>
            <p className="mt-1 text-xs text-muted-foreground">
              Mesure instantanée CPU / mémoire
              {sampledAt ? ` · ${new Date(sampledAt).toLocaleString('fr-FR')}` : ''}
            </p>
          </div>
          <p className="text-xs text-muted-foreground tabular-nums">{targets.length} déployée{targets.length > 1 ? 's' : ''}</p>
        </div>

        {targets.length === 0 ? (
          <div className="px-4 py-8 text-center sm:px-5">
            <p className="text-sm font-medium">Aucune application déployée</p>
            <p className="mt-1 text-sm text-muted-foreground">Les mesures apparaîtront après un premier déploiement.</p>
            <div className="mt-4">
              <Link
                href="/dashboard"
                className="inline-flex h-9 items-center justify-center gap-1.5 whitespace-nowrap rounded-md border border-input bg-background px-3 text-xs font-medium transition-[background-color,color,box-shadow,border-color,transform] duration-200 ease-out-expo hover:bg-secondary hover:text-secondary-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background [@media(pointer:coarse)]:h-11"
              >
                Voir les projets
              </Link>
            </div>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-sm">
              <thead>
                <tr className="border-b border-border text-left text-xs text-muted-foreground">
                  <th className="px-4 py-3 font-medium sm:px-5">Projet</th>
                  <th className="px-4 py-3 font-medium">CPU</th>
                  <th className="px-4 py-3 font-medium">Mémoire</th>
                  <th className="px-4 py-3 font-medium sm:px-5">Statut</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {samples.map((sample) => {
                  const m = sample.metrics
                  const unavailable = !sample.loading && !sample.error && m && !m.available
                  return (
                    <tr key={sample.key} className="align-middle">
                      <td className="px-4 py-3 sm:px-5">
                        <Link
                          href={`/dashboard/projects/${sample.projectId}`}
                          className="block rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                        >
                          <span className="block truncate font-medium text-foreground hover:underline">{sample.projectName}</span>
                          <span className="block truncate text-xs text-muted-foreground">{sample.appName}</span>
                        </Link>
                      </td>
                      <td className="px-4 py-3">
                        {sample.loading ? (
                          <span className="text-muted-foreground">…</span>
                        ) : sample.error ? (
                          <span className="text-destructive">Erreur</span>
                        ) : unavailable ? (
                          <span className="text-muted-foreground">—</span>
                        ) : (
                          <div className="max-w-[180px]">
                            <span className="font-mono tabular-nums">{formatPercent(m?.cpuPercent ?? null)}</span>
                            <Meter value={m?.cpuPercent ?? null} label={`CPU ${sample.projectName}`} className="mt-1.5" />
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        {sample.loading ? (
                          <span className="text-muted-foreground">…</span>
                        ) : sample.error ? (
                          <span className="text-destructive">—</span>
                        ) : unavailable ? (
                          <span className="text-muted-foreground">—</span>
                        ) : (
                          <div className="max-w-[220px]">
                            <span className="font-mono tabular-nums">{formatMemory(m?.memoryUsedMb ?? null, m?.memoryLimitMb ?? null)}</span>
                            <Meter value={m?.memoryPercent ?? null} label={`Mémoire ${sample.projectName}`} className="mt-1.5" />
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3 text-xs text-muted-foreground sm:px-5">
                        {sample.loading ? 'Chargement…' : sample.error ? <span className="text-destructive">{sample.error}</span> : unavailable ? 'Non exposé par l’hébergement' : m ? 'Disponible' : 'Indisponible'}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <details className="rounded-xl border border-border bg-card p-4 text-sm">
        <summary className="cursor-pointer font-medium text-foreground">À propos des mesures</summary>
        <div className="mt-3 space-y-3 text-muted-foreground">
          <p>Les valeurs CPU/mémoire sont des échantillons instantanés fournis par l’hébergement (pas un cumul). Le stockage et la bande passante ne sont pas mesurés pour l’instant.</p>
          {quota?.executionResources && (
            <p>
              Ressources d’exécution (plan {quota.planLabel}) : {quota.perPlanExecutionEnforced ? 'limites appliquées par plan' : 'profil commun, non imposé par le plan'}.
              {' '}CPU {quota.executionResources.cpuLimit ?? 'non imposé'} · Mémoire {quota.executionResources.memoryLimit ?? 'non imposée'} · Disque {quota.executionResources.diskLimit ?? 'non imposé'}.
            </p>
          )}
          {sampledAt && <p className="tabular-nums">Dernier échantillon reçu : {new Date(sampledAt).toLocaleString('fr-FR')}.</p>}
        </div>
      </details>
    </div>
  )
}
