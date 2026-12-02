'use client'

import { useEffect } from 'react'
import Link from 'next/link'
import { AlertTriangle } from 'lucide-react'
import { SystemLink, SystemScreen, systemActionClass } from '@/components/system-screen'

export default function ProjectError({
  error,
  reset,
}: {
  error: Error & { digest?: string }
  reset: () => void
}) {
  useEffect(() => {
    console.error('[eflex] Erreur page projet', error)
  }, [error])

  return (
    <SystemScreen
      icon={AlertTriangle}
      tone="destructive"
      title="Le projet n’a pas pu s’afficher"
      description={
        <>
          <p>
            Une erreur inattendue a interrompu le chargement de cette page. « Réessayer » relance le
            chargement sans modifier le projet ni ses déploiements.
          </p>
          <p>
            Si vous veniez de lancer une action, vérifiez son résultat dans l’onglet Déploiements avant de
            la relancer.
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
      <SystemLink href="/dashboard">Retour aux projets</SystemLink>
    </SystemScreen>
  )
}
