'use client'

import { useId, useState } from 'react'
import { useRouter } from 'next/navigation'
import { Button } from '@/components/ui/button'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'

type Props = {
  id: string
  name: string
  email: string
}

/**
 * Retrait d'accès administrateur en une action (issue #354). La confirmation
 * exige la saisie de l'adresse e-mail du compte et un motif.
 */
export function UserOffboard({ id, name, email }: Props) {
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [reason, setReason] = useState('')
  const [error, setError] = useState('')
  const reasonId = useId()

  const offboard = async () => {
    setError('')
    const res = await fetch(`/api/admin/users/${id}/offboard`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ reason: reason.trim() }),
    })
    if (!res.ok) {
      const data = (await res.json().catch(() => ({}))) as { error?: string }
      setError(data.error ?? 'Impossible de désactiver cet accès pour le moment.')
      return
    }
    setOpen(false)
    setReason('')
    router.refresh()
  }

  return (
    <>
      <Button
        variant="ghost"
        size="sm"
        onClick={() => {
          setError('')
          setOpen(true)
        }}
      >
        Désactiver l’accès admin<span className="sr-only"> de {name}</span>
      </Button>

      <ConfirmDialog
        open={open}
        destructive
        title={`Désactiver l’accès administrateur de ${name} ?`}
        description="Le rôle administrateur est retiré, le compte est suspendu et toutes ses sessions sont fermées immédiatement. Le compte et ses données sont conservés."
        confirmLabel="Désactiver l’accès admin"
        requireText={email}
        confirmDisabled={reason.trim().length < 5}
        onCancel={() => setOpen(false)}
        onConfirm={offboard}
      >
        <div className="space-y-1.5">
          <label htmlFor={reasonId} className="text-sm font-medium">
            Motif (enregistré dans le journal d’audit)
          </label>
          <textarea
            id={reasonId}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            rows={3}
            maxLength={300}
            required
            className="flex w-full rounded-lg border border-input bg-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          />
        </div>
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
      </ConfirmDialog>
    </>
  )
}
