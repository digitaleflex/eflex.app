import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'

type AlertVariant = 'error' | 'warning' | 'success' | 'info'

const VARIANT_STYLES: Record<AlertVariant, string> = {
  error: 'border-destructive/25 bg-destructive/10 text-destructive',
  warning: 'border-warning/25 bg-warning/10 text-warning',
  success: 'border-success/25 bg-success/10 text-success',
  info: 'border-info/25 bg-info/10 text-info',
}

/**
 * Retour d'action / alerte en ligne : source unique des boîtes de feedback
 * (erreur, avertissement, succès, information) qui remplace les `role="alert"`
 * dispersés. `role="alert"` pour l'erreur (assertif), `role="status"` sinon.
 */
export function Alert({
  variant = 'error',
  children,
  className,
  id,
}: {
  variant?: AlertVariant
  children: ReactNode
  className?: string
  id?: string
}) {
  return (
    <div
      id={id}
      role={variant === 'error' ? 'alert' : 'status'}
      className={cn('rounded-lg border p-3 text-sm', VARIANT_STYLES[variant], className)}
    >
      {children}
    </div>
  )
}
