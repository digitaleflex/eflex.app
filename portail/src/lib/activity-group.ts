/**
 * Regroupe les déploiements répétés dans le flux d'activité : six mises en ligne du même projet le même jour
 * deviennent une ligne « 6 mises en ligne ». Fonction pure, sans effet de bord.
 */
import type { DashboardActivity } from '@/lib/dashboard-data'

type DeploymentItem = Extract<DashboardActivity, { kind: 'deployment' }>

export type GroupedActivity =
  | Exclude<DashboardActivity, { kind: 'deployment' }>
  | (DeploymentItem & { count: number })

const utcDay = (iso: string) => iso.slice(0, 10)

/** Les éléments consécutifs (même projet, même statut, même jour UTC) sont fusionnés ; le plus récent est conservé. */
export function groupActivity(items: readonly DashboardActivity[]): GroupedActivity[] {
  const out: GroupedActivity[] = []
  for (const item of items) {
    const last = out[out.length - 1]
    if (
      item.kind === 'deployment' &&
      last &&
      last.kind === 'deployment' &&
      last.projectId === item.projectId &&
      last.status === item.status &&
      utcDay(last.createdAt) === utcDay(item.createdAt)
    ) {
      last.count += 1
      continue
    }
    out.push(item.kind === 'deployment' ? { ...item, count: 1 } : item)
  }
  return out
}

/** Libellé court d'un groupe : « 6 mises en ligne », « 2 échecs », sinon le libellé de statut au pluriel neutre. */
export function groupLabel(status: string, count: number, statusLabel: string): string {
  if (count <= 1) return statusLabel
  if (status === 'live') return `${count} mises en ligne`
  if (status === 'failed') return `${count} échecs`
  return `${count} × ${statusLabel.toLowerCase()}`
}
