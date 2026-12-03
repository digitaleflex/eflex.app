import type { ReactNode } from 'react'

/**
 * Enveloppe de champ de formulaire : label associé, aide et message d'erreur
 * reliés par `aria-describedby`/`aria-invalid` (porté par le contrôle enfant).
 * Source unique du rendu label + aide + erreur ; `Input` et `Select` l'utilisent.
 *
 * Le contrôle enfant doit :
 * - porter l'`id` passé ici (`htmlFor` du label) ;
 * - référencer `{id}-hint` et `{id}-error` dans son `aria-describedby`.
 */
export function Field({
  id,
  label,
  hint,
  error,
  children,
}: {
  id: string
  label?: string
  hint?: string
  error?: string
  children: ReactNode
}) {
  const hintId = `${id}-hint`
  const errorId = `${id}-error`

  return (
    <div className="space-y-1.5">
      {label && (
        <label htmlFor={id} className="block text-sm font-medium text-foreground">
          {label}
        </label>
      )}
      {children}
      {hint && !error && (
        <p id={hintId} className="text-xs text-muted-foreground">
          {hint}
        </p>
      )}
      {error && (
        <p id={errorId} role="alert" className="text-xs font-medium text-destructive">
          {error}
        </p>
      )}
    </div>
  )
}
