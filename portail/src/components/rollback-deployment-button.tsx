'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { History } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import { useToast } from '@/components/ui/toast'

/**
 * Redéploie la version d'un déploiement réussi déjà en ligne (route POST …/rollback).
 * Les variables actuelles sont réutilisées ; les migrations de base de données ne sont pas annulées.
 */
export function RollbackDeploymentButton({
  projectId,
  deploymentId,
  commitSha,
  createdAtLabel,
  className,
}: {
  projectId: string
  deploymentId: string
  /** Commit complet (40 caractères) : affiché en version courte. */
  commitSha: string
  /** Date déjà formatée côté serveur : évite tout décalage d'hydratation. */
  createdAtLabel: string
  className?: string
}) {
  const router = useRouter()
  const { toast } = useToast()
  const [open, setOpen] = useState(false)
  const shortSha = commitSha.slice(0, 7)

  const rollback = async () => {
    try {
      const response = await fetch(
        `/api/projects/${projectId}/deployments/${deploymentId}/rollback`,
        { method: 'POST' },
      )
      const data = (await response.json().catch(() => ({}))) as { error?: string }
      if (!response.ok) {
        toast({
          title: 'Redéploiement impossible',
          description: data.error ?? 'Réessayez dans un instant.',
          variant: 'error',
        })
        return
      }
      toast({
        title: 'Redéploiement lancé',
        description: `La version ${shortSha} est en cours de reconstruction. Suivez sa progression dans les journaux du déploiement.`,
        variant: 'success',
      })
      router.refresh()
    } catch {
      toast({
        title: 'Serveur injoignable',
        description: 'Vérifiez votre connexion puis réessayez.',
        variant: 'error',
      })
    } finally {
      setOpen(false)
    }
  }

  return (
    <>
      <Button
        type="button"
        variant="outline"
        size="sm"
        className={className}
        onClick={() => setOpen(true)}
        aria-haspopup="dialog"
      >
        <History className="h-4 w-4" aria-hidden="true" />
        Redéployer cette version
        <span className="sr-only"> du commit {shortSha}</span>
      </Button>
      <ConfirmDialog
        open={open}
        title="Redéployer cette version ?"
        description={
          <div className="space-y-2">
            <p>
              La version <code className="font-mono">{shortSha}</code> du {createdAtLabel} sera
              reconstruite et remise en ligne.
            </p>
            <ul className="list-disc space-y-1 pl-5">
              <li>Les variables d’environnement <strong>actuelles</strong> seront utilisées.</li>
              <li>La base de données <strong>ne sera pas restaurée</strong> (migrations non annulées).</li>
              <li>Les volumes et le compose/réseau <strong>restent inchangés</strong>.</li>
            </ul>
          </div>
        }
        confirmLabel="Redéployer cette version"
        cancelLabel="Annuler"
        onConfirm={rollback}
        onCancel={() => setOpen(false)}
      />
    </>
  )
}
