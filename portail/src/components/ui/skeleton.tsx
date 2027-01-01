import type { HTMLAttributes } from 'react'
import { cn } from '@/lib/utils'

/**
 * Bloc de chargement purement décoratif : masqué aux lecteurs d'écran, l'état est annoncé
 * par le conteneur (`aria-busy`) ou un texte `sr-only`. Respecte `prefers-reduced-motion`.
 */
export function Skeleton({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      aria-hidden="true"
      className={cn('animate-pulse rounded-control bg-muted motion-reduce:animate-none', className)}
      {...props}
    />
  )
}

/** Paragraphe factice de `lines` lignes, la dernière plus courte. */
export function SkeletonText({ lines = 3, className }: { lines?: number; className?: string }) {
  return (
    <div aria-hidden="true" className={cn('space-y-2', className)}>
      {Array.from({ length: Math.max(1, lines) }, (_, index) => (
        <Skeleton key={index} className={cn('h-3', index === lines - 1 ? 'w-2/3' : 'w-full')} />
      ))}
    </div>
  )
}

/**
 * État de chargement d'un bloc : lignes grises à la place du contenu, texte réservé aux lecteurs d'écran.
 * Apparaît après un court délai (`animate-appear`) : une réponse rapide ne fait pas clignoter l'écran.
 */
export function LoadingLines({ label, lines = 3, className }: { label: string; lines?: number; className?: string }) {
  return (
    <div role="status" className={cn('animate-appear', className)}>
      <span className="sr-only">{label}</span>
      <SkeletonText lines={lines} className="max-w-md py-1" />
    </div>
  )
}
