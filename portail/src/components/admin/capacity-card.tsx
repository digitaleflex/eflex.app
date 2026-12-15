import { Card, CardContent, CardHeader } from '@/components/ui/card'
import { LevelBadge } from '@/components/admin/infrastructure-level'
import {
  HEALTH_LABELS,
  formatBytes,
  type CapacityEvaluation,
  type CapacityMetric,
} from '@/lib/infrastructure-health'

const number = new Intl.NumberFormat('fr-FR')

function formatValue(metric: CapacityMetric): string {
  if (metric.value === null) return 'Non exposé'
  return metric.unit === 'percent' ? `${metric.value} %` : formatBytes(metric.value)
}

function formatThreshold(metric: CapacityMetric, value: number): string {
  return metric.unit === 'percent' ? `${value} %` : formatBytes(value)
}

function MetricRow({ metric }: { metric: CapacityMetric }) {
  return (
    <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 border-b border-border py-2 last:border-b-0">
      <dt className="text-sm text-muted-foreground">{metric.label}</dt>
      <dd className="flex flex-wrap items-center gap-2 text-sm font-medium tabular-nums">
        <span>{formatValue(metric)}</span>
        <LevelBadge level={metric.level} />
        <span className="text-xs font-normal text-muted-foreground">
          seuils {formatThreshold(metric, metric.warning)} / {formatThreshold(metric, metric.danger)}
        </span>
      </dd>
    </div>
  )
}

/**
 * Tuile « Capacité » de `/admin/infrastructure` (#353) : disque, inodes,
 * taille de la base et volume d'événements, avec les seuils visibles. Une
 * mesure absente de l'API est dite « non exposé » plutôt qu'estimée.
 */
export function CapacityCard({
  evaluation,
  path,
}: {
  evaluation: CapacityEvaluation
  path: string
}) {
  return (
    <Card>
      <CardHeader className="flex flex-wrap items-start justify-between gap-3 pb-2">
        <div>
          <h3 className="text-base font-semibold">Capacité</h3>
          <p className="text-sm text-muted-foreground">
            Occupation du disque et des inodes (<code className="font-mono text-xs">{path}</code>), taille de la base
            PostgreSQL et événements de temps réel conservés.
          </p>
        </div>
        <LevelBadge level={evaluation.level} />
      </CardHeader>
      <CardContent className="space-y-2">
        <dl>
          <MetricRow metric={evaluation.disk} />
          <MetricRow metric={evaluation.inodes} />
          <MetricRow metric={evaluation.database} />
          <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 py-2">
            <dt className="text-sm text-muted-foreground">Événements conservés</dt>
            <dd className="text-sm font-medium tabular-nums">
              {evaluation.events === null ? 'Non exposé' : number.format(evaluation.events)}
            </dd>
          </div>
        </dl>

        {evaluation.exceeded.length > 0 ? (
          <ul role="status" className="space-y-1 rounded-lg border border-warning/30 bg-warning/5 px-3 py-2 text-sm">
            {evaluation.exceeded.map((metric) => (
              <li key={metric.key}>
                <span className="font-medium">{metric.label}</span> : {HEALTH_LABELS[metric.level].toLowerCase()} (
                {formatValue(metric)}).
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-xs text-muted-foreground">
            Toutes les mesures exposées sont sous les seuils d’alerte. Les inodes et le disque proviennent de{' '}
            <code className="font-mono text-xs">statfs</code> : une valeur « non exposé » signale une mesure
            indisponible, pas une panne.
          </p>
        )}
        <p className="text-xs text-muted-foreground">
          Seuils configurables : <code className="font-mono text-xs">CAPACITY_DISK_*_PERCENT</code>,{' '}
          <code className="font-mono text-xs">CAPACITY_INODES_*_PERCENT</code>,{' '}
          <code className="font-mono text-xs">CAPACITY_DB_*_MB</code>. La rétention des événements suit{' '}
          <code className="font-mono text-xs">RETENTION_EVENT_DAYS</code>.
        </p>
      </CardContent>
    </Card>
  )
}
