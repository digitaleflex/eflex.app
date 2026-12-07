const rtf = new Intl.RelativeTimeFormat('fr', { numeric: 'auto' })

/** « il y a 5 minutes », « hier »… ; au-delà d'une semaine, la date. */
export function relativeTime(date: Date | string, now = new Date()): string {
  const d = typeof date === 'string' ? new Date(date) : date
  const seconds = Math.round((d.getTime() - now.getTime()) / 1000)
  const abs = Math.abs(seconds)
  if (abs < 45) return "à l'instant"
  if (abs < 3600) return rtf.format(Math.round(seconds / 60), 'minute')
  if (abs < 86_400) return rtf.format(Math.round(seconds / 3600), 'hour')
  if (abs < 7 * 86_400) return rtf.format(Math.round(seconds / 86_400), 'day')
  return new Intl.DateTimeFormat('fr-FR', { dateStyle: 'medium' }).format(d)
}

/** Durée écoulée en français compact : « 45 s », « 12 min », « 3 h », « 2 j ». */
export function formatDelayFr(milliseconds: number): string {
  const totalSeconds = Math.max(0, Math.round(milliseconds / 1000))
  if (totalSeconds < 60) return `${totalSeconds} s`
  const totalMinutes = Math.floor(totalSeconds / 60)
  if (totalMinutes < 60) return `${totalMinutes} min`
  const totalHours = Math.floor(totalMinutes / 60)
  if (totalHours < 48) return `${totalHours} h`
  return `${Math.floor(totalHours / 24)} j`
}
