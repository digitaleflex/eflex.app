'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Globe, Lock } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'

/**
 * Contrôle d'exposition publique (DBaaS) d'une base managée.
 * L'URL externe n'est affichée qu'une fois, juste après l'activation.
 */
export function DatabaseExposureControl({
  projectId,
  databaseId,
  label,
  exposed,
  host,
  port,
  canManage,
}: {
  projectId: string
  databaseId: string
  label: string
  exposed: boolean
  host: string | null
  port: number | null
  canManage: boolean
}) {
  const router = useRouter()
  const [working, setWorking] = useState(false)
  const [confirm, setConfirm] = useState<'enable' | null>(null)
  const [connectionUrl, setConnectionUrl] = useState<string | null>(null)
  const [feedback, setFeedback] = useState<{ tone: 'success' | 'error'; message: string } | null>(null)
  const [copied, setCopied] = useState(false)

  async function run(action: 'enable' | 'disable') {
    setWorking(true)
    setFeedback(null)
    setConnectionUrl(null)
    setCopied(false)
    try {
      const response = await fetch(`/api/projects/${projectId}/databases/${databaseId}/public`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action }),
      })
      const body = await response.json().catch(() => ({}))
      if (!response.ok) {
        setFeedback({ tone: 'error', message: body.error ?? 'Action impossible.' })
        return
      }
      setFeedback({ tone: 'success', message: body.message ?? 'Action effectuée.' })
      if (typeof body.connectionUrl === 'string') setConnectionUrl(body.connectionUrl)
      router.refresh()
    } catch {
      setFeedback({ tone: 'error', message: 'Impossible de contacter le serveur.' })
    } finally {
      setWorking(false)
      setConfirm(null)
    }
  }

  async function copy() {
    if (!connectionUrl) return
    try {
      await navigator.clipboard.writeText(connectionUrl)
      setCopied(true)
    } catch {
      setCopied(false)
    }
  }

  return (
    <div className="mt-3 border-t border-border pt-3">
      <div className="flex flex-wrap items-center gap-2">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-muted px-2 py-0.5 text-xs text-muted-foreground">
          {exposed ? <Globe className="h-3.5 w-3.5" aria-hidden="true" /> : <Lock className="h-3.5 w-3.5" aria-hidden="true" />}
          {exposed ? `Accès public${host ? ` · ${host}${port ? `:${port}` : ''}` : ''}` : 'Accès privé'}
        </span>
        {canManage ? (
          exposed ? (
            <Button type="button" variant="outline" size="sm" loading={working} onClick={() => void run('disable')}>
              Couper l’accès public
            </Button>
          ) : (
            <Button type="button" variant="outline" size="sm" onClick={() => setConfirm('enable')}>
              Exposer publiquement…
            </Button>
          )
        ) : null}
      </div>

      {feedback ? (
        <p
          role={feedback.tone === 'error' ? 'alert' : 'status'}
          className={
            feedback.tone === 'error'
              ? 'mt-2 rounded-lg border border-destructive/20 bg-destructive/10 p-2 text-xs text-destructive'
              : 'mt-2 rounded-lg border border-success/20 bg-success/10 p-2 text-xs text-foreground'
          }
        >
          {feedback.message}
        </p>
      ) : null}

      {connectionUrl ? (
        <div className="mt-2 rounded-lg border border-warning/30 bg-background p-3">
          <p className="text-xs font-medium">
            Chaîne de connexion publique ({label}) : copiez-la maintenant, elle ne sera plus affichée.
          </p>
          <div className="mt-2 flex flex-col gap-2 sm:flex-row sm:items-center">
            <code className="min-w-0 flex-1 break-all rounded-md bg-muted px-2 py-2 font-mono text-xs">
              {connectionUrl}
            </code>
            <Button type="button" variant="outline" size="sm" onClick={() => void copy()}>
              {copied ? 'Copié !' : 'Copier'}
            </Button>
          </div>
        </div>
      ) : null}

      <ConfirmDialog
        open={confirm === 'enable'}
        title={`Exposer publiquement ${label} ?`}
        description="Un port sera ouvert sur Internet, sans TLS (connexions non chiffrées) et sans filtrage d’adresse IP. Seul un mot de passe fort protège l’accès : gardez la chaîne de connexion secrète. L’accès peut être coupé à tout moment."
        confirmLabel="Exposer publiquement"
        destructive
        onConfirm={() => void run('enable')}
        onCancel={() => setConfirm(null)}
      />
    </div>
  )
}
