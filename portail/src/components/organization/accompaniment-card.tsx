'use client'

import { useCallback, useEffect, useState } from 'react'
import { Handshake } from 'lucide-react'
import { ACCOMPANIMENT_DURATION_CHOICES } from '@/lib/accompaniment-policy'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import { useEvents } from '@/hooks/events-provider'

const accompanimentDate = new Intl.DateTimeFormat('fr-FR', { dateStyle: 'medium', timeZone: 'Europe/Paris' })

export type AccompanimentEntry = {
  memberId: string
  userId: string
  name: string
  email: string
  role: string
  expiresAt: string | null
  createdAt: string
}

/**
 * Carte « Accompagnement EFLEX » (#336, MIG-5) : un membre EFLEX rejoint
 * l'organisation de l'agence avec le rôle administrateur pour une durée
 * limitée, puis son accès est retiré automatiquement. Seul le propriétaire
 * accorde ou révoque ; aucune usurpation de session n'est utilisée.
 */
export function AccompanimentCard({
  isOwner,
  currentUserId,
}: {
  isOwner: boolean
  currentUserId: string
}) {
  const [entries, setEntries] = useState<AccompanimentEntry[] | null>(null)
  const [message, setMessage] = useState<{ kind: 'error' | 'ok'; text: string } | null>(null)
  const [email, setEmail] = useState('')
  const [days, setDays] = useState<number>(30)
  const [granting, setGranting] = useState(false)
  const [revoking, setRevoking] = useState<AccompanimentEntry | null>(null)

  const load = useCallback(async () => {
    try {
      const res = await fetch('/api/organization/accompaniment', { credentials: 'same-origin' })
      if (!res.ok) {
        setEntries([])
        return
      }
      const data = (await res.json()) as { accompaniments: AccompanimentEntry[] }
      setEntries(data.accompaniments)
    } catch {
      setEntries([])
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  // Temps réel : un autre onglet ou l'agence modifie les accès.
  useEvents(['member.added', 'member.removed', 'member.updated'], () => void load())

  const grant = async (e: React.FormEvent) => {
    e.preventDefault()
    setGranting(true)
    setMessage(null)
    try {
      const res = await fetch('/api/organization/accompaniment', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({ email: email.trim(), days }),
      })
      const data = (await res.json().catch(() => null)) as { error?: string } | null
      if (!res.ok) {
        setMessage({ kind: 'error', text: data?.error ?? 'Accès d’accompagnement impossible.' })
      } else {
        setMessage({ kind: 'ok', text: 'Accès d’accompagnement accordé. La personne est prévenue dans l’application.' })
        setEmail('')
        await load()
      }
    } catch {
      setMessage({ kind: 'error', text: 'Accès d’accompagnement impossible : vérifiez votre connexion.' })
    } finally {
      setGranting(false)
    }
  }

  const revoke = async (entry: AccompanimentEntry) => {
    try {
      const res = await fetch(`/api/organization/accompaniment/${entry.memberId}`, {
        method: 'DELETE',
        credentials: 'same-origin',
      })
      const data = (await res.json().catch(() => null)) as { error?: string } | null
      if (!res.ok) {
        setMessage({ kind: 'error', text: data?.error ?? 'Révocation impossible.' })
      } else {
        setMessage({ kind: 'ok', text: `L’accès de ${entry.name} a été révoqué.` })
        await load()
      }
    } catch {
      setMessage({ kind: 'error', text: 'Révocation impossible : vérifiez votre connexion.' })
    }
  }

  return (
    <Card>
      <CardHeader>
        <h2 className="flex items-center gap-2 font-semibold">
          <Handshake className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
          Accompagnement EFLEX
        </h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Pendant la migration, un membre EFLEX vous accompagne avec le rôle administrateur, pour une durée limitée.
          Son accès expire seul (retrait automatique, journalisé, notifié) et vous pouvez le révoquer à tout moment.
          L’accompagnement n’utilise jamais l’usurpation de session du support.
        </p>
      </CardHeader>
      <CardContent className="space-y-5">
        {message ? (
          <p
            role={message.kind === 'error' ? 'alert' : 'status'}
            className={
              message.kind === 'error'
                ? 'rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive'
                : 'rounded-lg border border-success/25 bg-success/10 p-3 text-sm text-foreground'
            }
          >
            {message.text}
          </p>
        ) : null}

        {entries === null ? (
          <div className="h-16 animate-pulse rounded-xl border border-border bg-card motion-reduce:animate-none" aria-hidden="true" />
        ) : entries.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            Aucun accompagnement en cours. Votre organisation vous appartient : vous seule décidez qui y entre.
          </p>
        ) : (
          <ul className="divide-y divide-border">
            {entries.map((entry) => (
              <li key={entry.memberId} className="flex flex-col gap-3 py-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium">
                    {entry.name}
                    {entry.userId === currentUserId ? ' (vous)' : ''}
                  </p>
                  <p className="truncate text-xs text-muted-foreground">{entry.email}</p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant="outline">
                    Accompagnement · expire le {entry.expiresAt ? accompanimentDate.format(new Date(entry.expiresAt)) : 'date inconnue'}
                  </Badge>
                  {isOwner && entry.userId !== currentUserId ? (
                    <Button
                      variant="ghost"
                      size="sm"
                      aria-label={`Révoquer l’accès de ${entry.name}`}
                      onClick={() => setRevoking(entry)}
                    >
                      Révoquer l’accès
                    </Button>
                  ) : null}
                </div>
              </li>
            ))}
          </ul>
        )}

        {isOwner ? (
          <form className="flex flex-col gap-3 border-t border-border pt-4 sm:flex-row sm:items-end" onSubmit={grant}>
            <div className="flex-1">
              <Input
                id="accompaniment-email"
                type="email"
                label="Adresse e-mail du membre EFLEX"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="accompagnant@eflex.app"
                autoComplete="email"
                required
              />
            </div>
            <div className="space-y-1.5 sm:max-w-[12rem]">
              <label htmlFor="accompaniment-days" className="text-sm font-medium">
                Durée
              </label>
              <select
                id="accompaniment-days"
                value={days}
                onChange={(e) => setDays(Number(e.target.value))}
                className="flex h-11 w-full rounded-lg border border-input bg-background px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                {ACCOMPANIMENT_DURATION_CHOICES.map((choice) => (
                  <option key={choice} value={choice}>
                    {choice} jours
                  </option>
                ))}
              </select>
            </div>
            <Button type="submit" loading={granting} disabled={!email.trim()} disabledReason="Saisissez l’adresse e-mail du membre EFLEX">
              Accorder l’accès
            </Button>
          </form>
        ) : (
          <p className="text-sm text-muted-foreground">
            Seul le propriétaire de l’organisation peut accorder ou révoquer un accompagnement.
          </p>
        )}

        {revoking ? (
          <ConfirmDialog
            open
            destructive
            title={`Révoquer l’accès de ${revoking.name} ?`}
            description={`${revoking.name} perdra immédiatement son accès d’accompagnant à votre organisation. Le retrait est journalisé et la personne est prévenue. Ses autres organisations ne sont pas touchées.`}
            confirmLabel="Révoquer l’accès"
            onCancel={() => setRevoking(null)}
            onConfirm={async () => {
              const target = revoking
              setRevoking(null)
              await revoke(target)
            }}
          />
        ) : null}
      </CardContent>
    </Card>
  )
}
