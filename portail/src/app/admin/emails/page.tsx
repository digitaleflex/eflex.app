import { Mail, MailCheck, MailWarning, MailX } from 'lucide-react'
import { prisma } from '@/lib/prisma'
import { PageHeader } from '@/components/page-header'
import { Card } from '@/components/ui/card'
import { EmptyState } from '@/components/ui/empty-state'
import { StatCard } from '@/components/ui/stat-card'
import { StatusBadge, type StatusTone } from '@/components/ui/status-badge'
import { formatInteger } from '@/lib/table'
import { requireAdminPage } from '@/lib/admin'

export const metadata = { title: 'Délivrabilité e-mails — Administration' }
export const dynamic = 'force-dynamic'

const dateFormat = new Intl.DateTimeFormat('fr-FR', { dateStyle: 'medium', timeStyle: 'short' })

const LABELS: Record<string, string> = {
  'email.sent': 'Envoyé',
  'email.delivered': 'Délivré',
  'email.delivery_delayed': 'Retardé',
  'email.bounced': 'Rebond',
  'email.complained': 'Plainte',
}

function tone(type: string): StatusTone {
  if (type === 'email.delivered' || type === 'email.sent') return 'success'
  if (type === 'email.delivery_delayed') return 'warning'
  if (type === 'email.bounced' || type === 'email.complained') return 'destructive'
  return 'neutral'
}

export default async function AdminEmailsPage() {
  await requireAdminPage('admin.overview.read')

  const [events, counts] = await Promise.all([
    prisma.emailDeliveryEvent.findMany({ orderBy: { createdAt: 'desc' }, take: 100 }),
    prisma.emailDeliveryEvent.groupBy({ by: ['eventType'], _count: { _all: true } }),
  ])

  const countOf = (type: string) => counts.find((c) => c.eventType === type)?._count._all ?? 0
  const delivered = countOf('email.delivered')
  const bounced = countOf('email.bounced')
  const complained = countOf('email.complained')
  const delayed = countOf('email.delivery_delayed')

  return (
    <div className="space-y-6">
      <PageHeader
        title="Délivrabilité e-mails"
        description="Événements Resend reçus par webhook (signature vérifiée). Utilisez cette vue pour repérer rebonds et plaintes."
      />

      <section aria-label="Indicateurs de délivrabilité" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Délivrés" value={formatInteger(delivered)} hint="Total enregistré" icon={MailCheck} tone="positive" />
        <StatCard label="Retardés" value={formatInteger(delayed)} hint="Delivery delayed" icon={Mail} tone={delayed > 0 ? 'warning' : 'neutral'} />
        <StatCard label="Rebonds" value={formatInteger(bounced)} hint="Adresses à corriger" icon={MailX} tone={bounced > 0 ? 'critical' : 'neutral'} />
        <StatCard label="Plaintes" value={formatInteger(complained)} hint="Spam/complaint" icon={MailWarning} tone={complained > 0 ? 'critical' : 'neutral'} />
      </section>

      <Card className="p-0">
        {events.length === 0 ? (
          <EmptyState
            className="rounded-none border-0"
            icon={Mail}
            title="Aucun événement reçu"
            description="Les événements Resend apparaîtront ici après réception du webhook (envoyé, délivré, rebond, plainte, retard)."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full text-sm">
              <thead className="bg-muted/50 text-left text-muted-foreground">
                <tr>
                  <th className="px-4 py-3 font-medium">Date</th>
                  <th className="px-4 py-3 font-medium">Événement</th>
                  <th className="px-4 py-3 font-medium">Destinataire</th>
                  <th className="px-4 py-3 font-medium">Sujet</th>
                  <th className="px-4 py-3 font-medium">ID e-mail</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {events.map((event) => (
                  <tr key={event.id}>
                    <td className="whitespace-nowrap px-4 py-3 text-muted-foreground">{dateFormat.format(event.createdAt)}</td>
                    <td className="px-4 py-3">
                      <StatusBadge status={LABELS[event.eventType] ?? event.eventType} tone={tone(event.eventType)} />
                    </td>
                    <td className="px-4 py-3 font-mono text-xs">{event.recipient ?? '—'}</td>
                    <td className="max-w-[24rem] truncate px-4 py-3 text-muted-foreground" title={event.subject ?? undefined}>
                      {event.subject ?? '—'}
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-muted-foreground">{event.emailId ?? '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <p className="text-xs text-muted-foreground">
        Les webhooks Resend sont vérifiés (signature Svix). Les rebonds/plaintes doivent être traités (adresse invalide retirée du circuit). Voir <code className="font-mono">docs/operations/email-deliverabilite.md</code>.
      </p>
    </div>
  )
}
