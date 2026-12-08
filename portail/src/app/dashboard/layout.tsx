import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import { getSession } from '@/lib/session'
import { prisma } from '@/lib/prisma'
import { canManageBilling, resolveOrganization } from '@/lib/organizations'
import { EventsProvider } from '@/hooks/events-provider'
import { ToastProvider } from '@/components/ui/toast'
import { NotificationToaster } from '@/components/notification-toaster'
import { MembershipWatcher } from '@/components/membership-watcher'
import { DashboardShell } from '@/components/dashboard-shell'
import { billingSummary, loadBillingState } from '@/lib/billing'
import { DashboardBanner } from '@/components/dashboard/dashboard-banner'
import { visibleDashboardTabs } from '@/lib/dashboard-nav'

const SIDEBAR_COOKIE = 'eflex-sidebar'

// Protection côté serveur : aucune page du tableau de bord n'est rendue sans session.
export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const session = await getSession()
  if (!session?.user) redirect('/login')

  // À l'inscription, la session est ouverte avant la création de l'organisation personnelle :
  // on fixe l'organisation active ici, une fois pour toutes, pour que le sélecteur et l'API s'accordent.
  const org = await resolveOrganization(session)
  if (org && session.session.activeOrganizationId !== org.organizationId) {
    await prisma.session.update({ where: { id: session.session.id }, data: { activeOrganizationId: org.organizationId } })
  }

  let billing: Awaited<ReturnType<typeof billingSummary>> | null = null
  let billingBlock: { kind: 'suspension' | 'past_due'; message: string } | null = null
  let projectCount = 0
  let planId: 'free' | 'starter' | 'pro' | 'agency' = 'free'
  if (org) {
    const [billingResult, billingState, count] = await Promise.all([
      canManageBilling(org.role) ? billingSummary(org.organizationId).catch(() => null) : Promise.resolve(null),
      loadBillingState(org.organizationId).catch(() => null),
      prisma.project.count({ where: { organizationId: org.organizationId } }).catch(() => 0),
    ])
    billing = billingResult
    projectCount = count
    if (billingState) planId = billingState.plan.id
    if (billingState?.blocked && billingState.message) {
      billingBlock = {
        kind: billingState.blockCode === 'organization_suspended' ? 'suspension' : 'past_due',
        message: billingState.message,
      }
    }
  }

  const sidebarCookie = (await cookies()).get(SIDEBAR_COOKIE)?.value
  const initialSidebarCollapsed =
    sidebarCookie === 'collapsed' ? true : sidebarCookie === 'expanded' ? false : undefined

  return (
    // Le thème est porté par <html> (cookie ou système), commun à tout le site.
    <div className="min-h-screen bg-background text-foreground">
    <EventsProvider>
      <ToastProvider>
        <MembershipWatcher />
        <NotificationToaster />
        <DashboardShell
          user={{ name: session.user.name, email: session.user.email }}
          billing={billing}
          tabs={visibleDashboardTabs({ projectCount, planId })}
          banner={
            <DashboardBanner
              impersonatedUserName={session.session.impersonatedBy ? session.user.name : null}
              billingBlock={billingBlock}
            />
          }
          initialSidebarCollapsed={initialSidebarCollapsed}
        >
          {children}
        </DashboardShell>
      </ToastProvider>
    </EventsProvider>
    </div>
  )
}
