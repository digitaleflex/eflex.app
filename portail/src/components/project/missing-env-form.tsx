'use client'

import { useState, type FormEvent } from 'react'
import { useRouter } from 'next/navigation'
import { Rocket } from 'lucide-react'
import { Alert } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { useToast } from '@/components/ui/toast'
import { bulkBody, submitLabel, validateMissingEnv } from '@/lib/missing-env-form'

/**
 * Saisie sur place des variables d'environnement manquantes après un échec, puis relance du déploiement.
 * Réutilise les routes existantes (enregistrement en lot chiffré, redéploiement) : aucune valeur n'est
 * conservée dans l'état après l'envoi ni réaffichée.
 */
export function MissingEnvForm({ projectId, names, appId }: { projectId: string; names: readonly string[]; appId?: string }) {
  const router = useRouter()
  const { toast } = useToast()
  const [values, setValues] = useState<Record<string, string>>({})
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [formError, setFormError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    setFormError(null)
    const checked = validateMissingEnv({ names, values })
    if (!checked.ok) {
      setErrors(checked.errors)
      return
    }
    setErrors({})
    setBusy(true)
    try {
      const save = await fetch(`/api/projects/${projectId}/env-vars/bulk`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(bulkBody(checked.vars, appId)),
      })
      if (!save.ok) {
        const data = (await save.json().catch(() => ({}))) as { error?: string }
        setFormError(data.error ?? 'Les variables n’ont pas pu être enregistrées. Réessayez.')
        return
      }
      // Les valeurs ne servent plus : on les efface de l'état dès l'enregistrement réussi.
      setValues({})
      const query = appId ? `?appId=${encodeURIComponent(appId)}` : ''
      const redeploy = await fetch(`/api/projects/${projectId}/redeploy${query}`, { method: 'POST' })
      if (!redeploy.ok) {
        const data = (await redeploy.json().catch(() => ({}))) as { error?: string; issues?: Array<{ message: string; action: string }> }
        const first = data.issues?.[0]
        toast({
          title: 'Variables enregistrées, déploiement non lancé',
          description: first ? `${first.message} ${first.action}` : (data.error ?? 'Utilisez « Redéployer » pour relancer.'),
          variant: 'error',
        })
      } else {
        toast({ title: 'Variables enregistrées, déploiement lancé', description: 'Suivez sa progression dans l’onglet Déploiements.', variant: 'success' })
      }
      router.refresh()
    } catch {
      setFormError('Serveur injoignable. Vérifiez votre connexion puis réessayez.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <section aria-labelledby="missing-env-title" className="rounded-xl border border-border bg-card p-4">
      <h2 id="missing-env-title" className="text-sm font-semibold">
        Ajouter {names.length > 1 ? 'les variables manquantes' : 'la variable manquante'}
      </h2>
      <p className="mt-1 text-xs text-muted-foreground">
        Les valeurs sont chiffrées et ne sont jamais réaffichées. Le déploiement repart dès l’enregistrement.
      </p>
      <form onSubmit={submit} className="mt-4 space-y-4" noValidate>
        <div className="grid gap-4 sm:grid-cols-2">
          {names.map((name) => (
            <Input
              key={name}
              id={`missing-env-${name}`}
              label={name}
              type="password"
              autoComplete="off"
              spellCheck={false}
              value={values[name] ?? ''}
              onChange={(event) => {
                setValues((current) => ({ ...current, [name]: event.target.value }))
                if (errors[name]) setErrors((current) => ({ ...current, [name]: '' }))
              }}
              error={errors[name] || undefined}
              className="font-mono"
            />
          ))}
        </div>
        {formError && <Alert variant="error">{formError}</Alert>}
        <Button type="submit" loading={busy}>
          <Rocket className="h-4 w-4" aria-hidden="true" />
          {submitLabel(names.length)}
        </Button>
      </form>
    </section>
  )
}
