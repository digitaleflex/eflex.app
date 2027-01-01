import { deploymentLine, SEGMENT_LABELS, type LineSegment } from '@/lib/deployment-line'
import { cn } from '@/lib/utils'

/** Ruban en trois segments, d'après le logo EFLEX : bas (dépôt), montée (build), haut (en ligne). */
const FULL = {
  viewBox: '0 0 640 100',
  paths: [
    'M16 74H212L196 88H0Z',
    'M220 74H262Q270 74 276 68.7L333 18.9Q341 12 350 12H436L420 26H355Q347 26 341 31.3L284 81Q276 88 267 88H204Z',
    'M444 12H640L624 26H428Z',
  ],
}
/** Version épaissie pour rester lisible à 56 px de large. */
const MINI = {
  viewBox: '0 0 200 46',
  paths: ['M14 32H62L48 44H0Z', 'M70 32H78L112 2H134L120 14H116L82 44H56Z', 'M142 2H200L186 14H128Z'],
}

type Surface = 'light' | 'navy'

const FILL: Record<Surface, Record<LineSegment, string>> = {
  light: {
    todo: 'fill-border',
    active: 'fill-primary/40',
    done: 'fill-primary',
    failed: 'fill-destructive',
  },
  navy: {
    todo: 'fill-white/15',
    active: 'fill-eflexblue/40',
    done: 'fill-eflexblue',
    failed: 'fill-destructive',
  },
}

export function Ribbon({
  segments,
  mini = false,
  draw = false,
  surface = 'light',
  className,
}: {
  segments: readonly LineSegment[]
  mini?: boolean
  /** Trace le ruban une seule fois au chargement, du dépôt vers « En ligne » (accueil). */
  draw?: boolean
  surface?: Surface
  className?: string
}) {
  const shape = mini ? MINI : FULL
  return (
    <svg viewBox={shape.viewBox} aria-hidden="true" className={cn('block h-auto', className)}>
      {shape.paths.map((d, index) => {
        const segment = segments[index] ?? 'todo'
        return (
          <g key={d}>
            {draw && <path d={d} className={FILL[surface].todo} />}
            <path
              d={d}
              className={cn(FILL[surface][segment], draw && 'deployment-line-draw')}
              style={draw ? { animationDelay: `${400 + index * 450}ms` } : undefined}
            />
            {segment === 'active' && !mini && (
              <path d={d} className={cn('deployment-line-sweep motion-reduce:hidden', FILL[surface].done)} />
            )}
          </g>
        )
      })}
    </svg>
  )
}

/** Ligne complète avec ses trois étapes écrites : la couleur n'est jamais seule à porter l'état. */
export function DeploymentLine({
  status,
  buildStarted,
  sourceLabel = 'Dépôt',
  surface = 'light',
  className,
}: {
  status: string
  buildStarted: boolean
  /** « Image » quand le projet vient d'une image Docker. */
  sourceLabel?: string
  surface?: Surface
  className?: string
}) {
  const segments = deploymentLine(status, buildStarted)
  return (
    <div className={className}>
      <Ribbon segments={segments} surface={surface} className="w-full" />
      <ol aria-label="Étapes du déploiement" className="mt-3 grid grid-cols-3 gap-2">
        {[sourceLabel, 'Build', 'En ligne'].map((label, index) => {
          const segment = segments[index] ?? 'todo'
          return (
            <li key={label} aria-current={segment === 'active' ? 'step' : undefined} className="min-w-0">
              <span className="block text-sm font-semibold">{label}</span>
              <span className={cn('block text-xs', surface === 'navy' ? 'text-white/75' : 'text-foreground/80')}>
                {segment === 'todo' && segments.includes('failed') ? 'Non atteint' : SEGMENT_LABELS[segment]}
              </span>
            </li>
          )
        })}
      </ol>
    </div>
  )
}

/** Mini-ligne d'une rangée d'historique. Décorative : le statut est écrit à côté. */
export function DeploymentLineMini({ status, buildStarted }: { status: string; buildStarted: boolean }) {
  return <Ribbon segments={deploymentLine(status, buildStarted)} mini className="w-14 shrink-0" />
}
