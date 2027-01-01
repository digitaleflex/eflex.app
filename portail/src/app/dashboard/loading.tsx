import { PageSkeleton } from '@/components/page-skeleton'

/** Affiché dès le clic, pour toutes les pages du tableau de bord sans squelette propre. Le menu reste en place. */
export default function LoadingDashboard() {
  return <PageSkeleton cards={0} />
}
