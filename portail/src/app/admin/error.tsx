'use client'

import { useEffect } from 'react'
import Link from 'next/link'
import { AlertTriangle } from 'lucide-react'
import { SystemLink, SystemScreen, systemActionClass } from '@/components/system-screen'

export default function AdminError({
  error,
  reset,
}: {
  error: Error & { digest?: string }
  reset: () => void
}) {
  useEffect(() => {
    console.error('[eflex] Erreur administration', error)
  }, [error])

  return (
    <SystemScreen
      icon={AlertTriangle}
      tone="destructive"
      title="La page d’administration n’a pas pu s’afficher"
      description={
        <>
          <p>
            Une erreur inattendue a interrompu le chargement. « Réessayer » relance la page sans modifier les données ni
            lancer d’action.
          </p>
          <p>
            Si une action venait d’être lancée, vérifiez son résultat dans le journal d’audit avant de la relancer.
          </p>
        </>
      }
      reference={error.digest ?? null}
      footer={
        <p>
          Si l’erreur se répète,{' '}
          <Link href="/status" className="font-medium text-foreground underline underline-offset-2 hover:no-underline">
            consultez le statut des services
          </Link>
          .
        </p>
      }
    >
      <button type="button" onClick={reset} className={systemActionClass('primary')}>
        Réessayer
      </button>
      <SystemLink href="/admin">Retour à l’administration</SystemLink>
    </SystemScreen>
  )
}
