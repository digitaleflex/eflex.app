'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Alert } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'

/**
 * Formulaire sur place des variables manquantes (#330) : affiché quand le
 * diagnostic connaît les noms avec certitude (`diagnosis.missingVars`).
 * Enregistre en lot (`POST bulk`) puis relance (`POST /redeploy`) en un seul
 * geste. Les valeurs ne sont jamais relues ni pré-remplies.
 */
export function MissingEnvVarsForm({
  projectId,
  appId,
  varNames,
  hasLiveProduction,
}: {
  projectId: string
  appId?: string | null
  varNames: string[]
  hasLiveProduction: boolean
}) {
  const router = useRouter()
  const [values, setValues] = useState<Record<string, string>>(() =>
    Object.fromEntries(varNames.map((name) => [name, ''])),
  )
  const [showValues, setShowValues] = useState(false)
  const [phase, setPhase] = useState<'editing' | 'saving' | 'done'>('editing')
  const [error, setError] = useState<string | null>(null)
  const busy = phase === 'saving'

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy) return
    const empty = varNames.filter((name) => !values[name]?.trim())
    if (empty.length > 0) {
      setError(`Renseignez ${empty.length === 1 ? 'la valeur manquante' : 'les valeurs manquantes'} : ${empty.join(', ')}.`)
      return
    }
    setError(null)
    setPhase('saving')
    try {
      const vars = varNames.map((name) => ({ key: name, value: values[name].trim() }))
      const bulkResponse = await fetch(`/api/projects/${projectId}/env-vars/bulk`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ vars, ...(appId ? { appId } : {}) }),
      })
      if (!bulkResponse.ok) {
        const data = (await bulkResponse.json().catch(() => ({}))) as { error?: string }
        setError(data.error ?? "Enregistrement impossible. Réessayez dans un instant.")
        setPhase('editing')
        return
      }
      const query = appId ? `?appId=${encodeURIComponent(appId)}` : ''
      const redeployResponse = await fetch(`/api/projects/${projectId}/redeploy${query}`, { method: 'POST' })
      if (!redeployResponse.ok) {
        const data = (await redeployResponse.json().catch(() => ({}))) as {
          error?: string
          issues?: Array<{ message: string; action?: string }>
        }
        const first = data.issues?.[0]
        setError(
          `Variables enregistrées, mais relance impossible : ${first ? `${first.message}${first.action ? ` ${first.action}` : ''}` : (data.error ?? 'Réessayez dans un instant.')}`,
        )
        setPhase('editing')
        return
      }
      setPhase('done')
      router.refresh()
    } catch {
      setError('Serveur injoignable. Vérifiez votre connexion puis réessayez.')
      setPhase('editing')
    }
  }

  if (phase === 'done') {
    return (
      <Alert variant="success" id="missing-env-feedback">
        Variables enregistrées, déploiement relancé. Suivez sa progression dans l’onglet Déploiements.
      </Alert>
    )
  }

  return (
    <form onSubmit={onSubmit} aria-label="Ajouter les variables manquantes" aria-describedby={error ? 'missing-env-feedback' : undefined} className="mt-3 space-y-3 rounded-lg border border-border bg-background p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm font-medium text-foreground">Renseigner les valeurs manquantes</p>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={() => setShowValues((previous) => !previous)}
          aria-pressed={showValues}
        >
          {showValues ? 'Masquer les valeurs' : 'Afficher les valeurs'}
        </Button>
      </div>
      {varNames.map((name) => (
        <Input
          key={name}
          label={name}
          hint="Nom imposé par l’application — seule la valeur est à saisir."
          type={showValues ? 'text' : 'password'}
          autoComplete="new-password"
          spellCheck={false}
          required
          disabled={busy}
          value={values[name] ?? ''}
          onChange={(event) => setValues((previous) => ({ ...previous, [name]: event.target.value }))}
        />
      ))}
      {error && (
        <Alert variant="error" id="missing-env-feedback">
          {error}
        </Alert>
      )}
      <div className="flex flex-wrap items-center gap-2">
        <Button type="submit" variant="primary" loading={busy}>
          Enregistrer et relancer le déploiement
        </Button>
      </div>
      <p className="text-xs text-muted-foreground">
        {hasLiveProduction
          ? 'La version en ligne reste inchangée jusqu’au prochain déploiement réussi.'
          : 'Aucune version en ligne pour l’instant : le premier déploiement réussi la publiera.'}
      </p>
    </form>
  )
}
