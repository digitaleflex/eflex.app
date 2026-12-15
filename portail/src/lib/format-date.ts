/**
 * Formats de date partagés du portail.
 *
 * Un seul endroit définit les `Intl.DateTimeFormat` : `TimeFr` côté serveur et
 * les composants client (Coolify) consomment ces fonctions au lieu de créer
 * leur propre formateur.
 */

type DateValue = Date | string | null | undefined

const DATE_TIME = new Intl.DateTimeFormat('fr-FR', { dateStyle: 'medium', timeStyle: 'short' })
const DATE_TIME_LONG = new Intl.DateTimeFormat('fr-FR', { dateStyle: 'full', timeStyle: 'medium' })
const DATE_ONLY = new Intl.DateTimeFormat('fr-FR', { dateStyle: 'medium' })
const UTC_DATE_TIME = new Intl.DateTimeFormat('fr-FR', {
  dateStyle: 'medium',
  timeStyle: 'long',
  timeZone: 'UTC',
})

function parse(value: DateValue): Date | null {
  if (!value) return null
  const date = value instanceof Date ? value : new Date(value)
  return Number.isNaN(date.getTime()) ? null : date
}

/** Date et heure locales ; `null` si la valeur est absente ou invalide. */
export function formatDateTime(value: DateValue, variant: 'short' | 'long' = 'short'): string | null {
  const date = parse(value)
  if (!date) return null
  return (variant === 'long' ? DATE_TIME_LONG : DATE_TIME).format(date)
}

/** Date seule, sans heure. */
export function formatDateOnly(value: DateValue): string | null {
  const date = parse(value)
  return date ? DATE_ONLY.format(date) : null
}

/** Repère complet en UTC, destiné à l'attribut `title`. */
export function formatUtcTitle(value: DateValue): string | null {
  const date = parse(value)
  return date ? UTC_DATE_TIME.format(date) : null
}
