'use client'

import { useState } from 'react'
import { Alert } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'

interface VercelDomainItem {
  name: string
  apexName?: string
  redirect?: string | null
  redirectStatusCode?: number | null
  gitBranch?: string
  verified?: boolean
}

interface VercelRedirectItem {
  source: string
  destination: string
  statusCode?: number
}

/**
 * Import des domaines et redirections depuis Vercel (MIG-6, #337) : lecture
 * seule avec un jeton à usage unique (jamais stocké). Chaque domaine peut
 * être ajouté au projet (même validation que l'ajout manuel) ; les
 * redirections sont listées « à vérifier » car EFLEX ne les rejoue pas
 * automatiquement.
 */
export function VercelDomainsImport({
  projectId,
  appId,
  existingHostnames,
  onAdded,
}: {
  projectId: string
  appId?: string | null
  existingHostnames: ReadonlySet<string>
  onAdded: () => Promise<void>
}) {
  const [token, setToken] = useState('')
  const [vercelProjectId, setVercelProjectId] = useState('')
  const [loading, setLoading] = useState(false)
  const [adding, setAdding] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [domains, setDomains] = useState<VercelDomainItem[] | null>(null)
  const [redirects, setRedirects] = useState<VercelRedirectItem[] | null>(null)
  const [added, setAdded] = useState<ReadonlySet<string>>(new Set())

  async function load(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (loading) return
    setLoading(true)
    setError(null)
    try {
      const response = await fetch('/api/migrations/vercel/domains', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: token.trim(), projectId: vercelProjectId.trim() }),
      })
      const body = (await response.json().catch(() => ({}))) as {
        error?: string
        domains?: VercelDomainItem[]
        redirects?: VercelRedirectItem[]
      }
      if (!response.ok) {
        setError(body.error ?? 'Lecture impossible. Vérifiez le jeton et le projet.')
        return
      }
      setDomains(body.domains ?? [])
      setRedirects(body.redirects ?? [])
    } catch {
      setError('Serveur injoignable. Vérifiez votre connexion puis réessayez.')
    } finally {
      setLoading(false)
    }
  }

  async function addDomain(name: string) {
    if (adding) return
    setAdding(name)
    setError(null)
    try {
      const response = await fetch(`/api/projects/${projectId}/domains`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ hostname: name, ...(appId ? { appId } : {}) }),
      })
      const body = (await response.json().catch(() => ({}))) as { error?: string }
      if (!response.ok) {
        setError(body.error ?? 'Ajout impossible.')
        return
      }
      setAdded((previous) => new Set(previous).add(name.toLowerCase()))
      await onAdded()
    } catch {
      setError('Serveur injoignable. Vérifiez votre connexion puis réessayez.')
    } finally {
      setAdding(null)
    }
  }

  return (
    <details className="rounded-md border border-border/70 bg-background/60 p-3">
      <summary className="cursor-pointer list-none text-sm font-medium text-foreground [&::-webkit-details-marker]:hidden">
        Importer depuis Vercel
      </summary>
      <p className="mt-1 text-xs text-muted-foreground">
        Jeton à usage unique : il sert uniquement à cette lecture et n’est jamais enregistré.
      </p>
      <form onSubmit={load} className="mt-3 space-y-3">
        <Input
          label="Jeton d’accès Vercel"
          type="password"
          autoComplete="off"
          spellCheck={false}
          required
          disabled={loading}
          value={token}
          onChange={(event) => setToken(event.target.value)}
        />
        <Input
          label="Projet Vercel (identifiant ou nom)"
          hint="Visible dans les paramètres du projet sur Vercel."
          spellCheck={false}
          required
          disabled={loading}
          value={vercelProjectId}
          onChange={(event) => setVercelProjectId(event.target.value)}
        />
        <Button type="submit" variant="outline" loading={loading}>
          Charger les domaines
        </Button>
      </form>
      {error && (
        <div className="mt-3">
          <Alert variant="error" id="vercel-domains-feedback">
            {error}
          </Alert>
        </div>
      )}
      {domains && (
        <div className="mt-3 space-y-2">
          <p className="text-sm font-medium text-foreground">
            {domains.length === 0 ? 'Aucun domaine sur ce projet Vercel.' : 'Domaines du projet Vercel'}
          </p>
          <ul className="space-y-2">
            {domains.map((domain) => {
              const key = domain.name.toLowerCase()
              const already = existingHostnames.has(key) || added.has(key)
              return (
                <li key={domain.name} className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-border/70 p-2 text-sm">
                  <div className="min-w-0">
                    <p className="truncate font-mono">{domain.name}</p>
                    <p className="text-xs text-muted-foreground">
                      {domain.redirect
                        ? `Redirige vers ${domain.redirect}${domain.redirectStatusCode ? ` (${domain.redirectStatusCode})` : ''} — ajoutez la cible finale, pas cette entrée.`
                        : 'Domaine à basculer : ajoutez-le puis créez l’enregistrement DNS indiqué.'}
                    </p>
                  </div>
                  {already ? (
                    <span className="text-xs text-muted-foreground">Déjà ajouté</span>
                  ) : (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      loading={adding === domain.name}
                      disabled={adding !== null}
                      onClick={() => addDomain(domain.name)}
                    >
                      Ajouter
                    </Button>
                  )}
                </li>
              )
            })}
          </ul>
          {redirects && redirects.length > 0 && (
            <div className="rounded-md border border-border/70 p-2">
              <p className="text-sm font-medium text-foreground">Redirections Vercel à reproduire</p>
              <p className="mt-1 text-xs text-muted-foreground">
                Liste « à vérifier » : EFLEX ne rejoue pas ces règles automatiquement. Reproduisez-les dans votre
                application (ou reverse proxy) puis vérifiez chaque URL.
              </p>
              <ul className="mt-2 space-y-1 text-xs">
                {redirects.map((redirect, index) => (
                  <li key={`${redirect.source}-${index}`} className="flex flex-wrap gap-x-2 font-mono">
                    <span className="break-all text-foreground">{redirect.source}</span>
                    <span aria-hidden="true" className="text-muted-foreground">→</span>
                    <span className="break-all text-muted-foreground">{redirect.destination}</span>
                    {typeof redirect.statusCode === 'number' && (
                      <span className="text-muted-foreground">({redirect.statusCode})</span>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </details>
  )
}
