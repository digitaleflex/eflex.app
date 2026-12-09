'use client'

import { useMemo, useState, type FormEvent } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Button } from '@/components/ui/button'

export interface QuickCreateProject {
  id: string
  name: string
  existingKinds: string[]
}

export interface QuickCreateEngine {
  kind: string
  label: string
  description: string | null
  envKey: string | null
  provisionSupported: boolean
  reason: string | null
}

interface ConnectionOnce {
  envKey: string
  url: string
}

/**
 * Création express d'une base managée depuis la page Données.
 * - Projet existant : provisionne et injecte les variables (redéploiement si en ligne).
 * - Nouveau conteneur : crée un projet « données uniquement » (aucun dépôt, aucun
 *   déploiement, aucun domaine ; 1 emplacement projet du plan), puis provisionne.
 * La chaîne de connexion est affichée **une seule fois** : les GET ne la renvoient jamais.
 */
export function DatabaseQuickCreate({
  projects,
  engines,
  canManage,
}: {
  projects: QuickCreateProject[]
  engines: QuickCreateEngine[]
  canManage: boolean
}) {
  const provisionable = useMemo(() => engines.filter((e) => e.provisionSupported), [engines])
  const router = useRouter()
  const [useContainer, setUseContainer] = useState(projects.length === 0)
  const [projectId, setProjectId] = useState(projects[0]?.id ?? '')
  const [containerName, setContainerName] = useState('')
  const [kind, setKind] = useState(provisionable[0]?.kind ?? engines[0]?.kind ?? 'postgresql')
  const [publicAccess, setPublicAccess] = useState(false)
  const [creating, setCreating] = useState(false)
  const [feedback, setFeedback] = useState<{ tone: 'success' | 'error'; message: string } | null>(null)
  const [createdProjectId, setCreatedProjectId] = useState<string | null>(null)
  const [connection, setConnection] = useState<ConnectionOnce | null>(null)
  const [copied, setCopied] = useState(false)

  if (!canManage) return null

  const selectedProject = projects.find((p) => p.id === projectId) ?? null
  const selectedEngine = engines.find((e) => e.kind === kind) ?? null
  const alreadyExists = !useContainer && (selectedProject?.existingKinds.includes(kind) ?? false)
  const containerNameValid = containerName.trim().length > 0

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (creating) return
    if (useContainer && !containerNameValid) {
      setFeedback({ tone: 'error', message: 'Donnez un nom au conteneur.' })
      return
    }
    if (!useContainer && !projectId) return
    setCreating(true)
    setFeedback(null)
    setCreatedProjectId(null)
    setConnection(null)
    setCopied(false)
    try {
      const response = await fetch('/api/organization/databases', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(
          useContainer
            ? { kind, newProjectName: containerName.trim(), ...(publicAccess ? { public: true } : {}) }
            : { kind, projectId, ...(publicAccess ? { public: true } : {}) },
        ),
      })
      const body = await response.json().catch(() => ({}))
      if (!response.ok) {
        setFeedback({ tone: 'error', message: body.error ?? 'Création impossible.' })
        if (body.containerCreated && body.projectId) setCreatedProjectId(body.projectId)
        return
      }
      setFeedback({ tone: 'success', message: body.message ?? 'Base créée.' })
      if (typeof body.project?.id === 'string') setCreatedProjectId(body.project.id)
      if (body.connection?.url && body.connection?.envKey) {
        setConnection({ envKey: body.connection.envKey, url: body.connection.url })
      }
      router.refresh()
    } catch {
      setFeedback({ tone: 'error', message: 'Impossible de contacter le serveur.' })
    } finally {
      setCreating(false)
    }
  }

  async function copyConnection() {
    if (!connection) return
    try {
      await navigator.clipboard.writeText(connection.url)
      setCopied(true)
    } catch {
      setCopied(false)
    }
  }

  return (
    <section
      aria-labelledby="donnees-quick-create-title"
      className="rounded-xl border border-border bg-card p-4 sm:p-5"
    >
      <div className="flex flex-col gap-1">
        <h2 id="donnees-quick-create-title" className="text-sm font-semibold">
          Créer une base en 1 clic
        </h2>
        <p className="text-xs text-muted-foreground">
          Choisissez un projet existant ou un conteneur dédié (sans dépôt ni déploiement),
          puis un moteur : la base est provisionnée, la variable de connexion est injectée,
          et l’application est redéployée si elle est déjà en ligne. Une seule base par moteur et par projet.
        </p>
      </div>

      <form onSubmit={submit} className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] sm:items-end">
        <div className="min-w-0">
          <label htmlFor="quick-create-project" className="mb-1 block text-xs font-medium">
            Projet
          </label>
          {projects.length > 0 ? (
            <select
              id="quick-create-project"
              value={useContainer ? '__new__' : projectId}
              onChange={(event) => {
                const value = event.target.value
                setUseContainer(value === '__new__')
                if (value !== '__new__') setProjectId(value)
                setFeedback(null)
                setCreatedProjectId(null)
                setConnection(null)
              }}
              className="h-11 w-full rounded-lg border border-input bg-background px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              {projects.map((project) => (
                <option key={project.id} value={project.id}>
                  {project.name}
                </option>
              ))}
              <option value="__new__">+ Nouveau conteneur dédié…</option>
            </select>
          ) : (
            <p className="flex h-11 items-center rounded-lg border border-dashed border-border px-3 text-sm text-muted-foreground">
              Aucun projet : un conteneur dédié sera créé.
            </p>
          )}
          {useContainer ? (
            <div className="mt-2">
              <label htmlFor="quick-create-container-name" className="mb-1 block text-xs font-medium">
                Nom du conteneur
              </label>
              <input
                id="quick-create-container-name"
                type="text"
                value={containerName}
                onChange={(event) => setContainerName(event.target.value)}
                placeholder="Ex. Données boutique"
                maxLength={60}
                autoComplete="off"
                className="h-11 w-full rounded-lg border border-input bg-background px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              />
              <p className="mt-1 text-xs text-muted-foreground">
                Conteneur « données uniquement » : sans dépôt ni déploiement, sans domaine public.
                Il utilise 1 emplacement projet de votre plan.
              </p>
            </div>
          ) : null}
        </div>

        <div className="min-w-0">
          <label htmlFor="quick-create-engine" className="mb-1 block text-xs font-medium">
            Moteur
          </label>
          <select
            id="quick-create-engine"
            value={kind}
            onChange={(event) => {
              setKind(event.target.value)
              setFeedback(null)
              setCreatedProjectId(null)
              setConnection(null)
            }}
            className="h-11 w-full rounded-lg border border-input bg-background px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            {engines.map((engine) => (
              <option key={engine.kind} value={engine.kind} disabled={!engine.provisionSupported}>
                {engine.label}
                {engine.provisionSupported ? '' : ' — indisponible ici'}
              </option>
            ))}
          </select>
          {selectedEngine?.description ? (
            <p className="mt-1 text-xs text-muted-foreground">
              {selectedEngine.description}
              {selectedEngine.envKey ? ` Variable injectée : ${selectedEngine.envKey}.` : ''}
            </p>
          ) : null}
        </div>

        <Button
          type="submit"
          loading={creating}
          disabled={
            !kind ||
            alreadyExists ||
            selectedEngine?.provisionSupported === false ||
            (!useContainer && !projectId) ||
            (useContainer && !containerNameValid)
          }
          disabledReason={
            alreadyExists
              ? 'Ce projet a déjà une base de ce moteur'
              : selectedEngine?.provisionSupported === false
                ? selectedEngine.reason ?? 'Moteur indisponible sur cet hébergement'
                : undefined
          }
        >
          Créer la base
        </Button>

        <div className="rounded-lg border border-border bg-muted/20 p-3 sm:col-span-3">
          <label className="flex items-start gap-2 text-sm">
            <input
              type="checkbox"
              checked={publicAccess}
              onChange={(event) => {
                setPublicAccess(event.target.checked)
                setFeedback(null)
                setConnection(null)
              }}
              className="mt-0.5 h-4 w-4 shrink-0 rounded-md border-input accent-[hsl(var(--primary))] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
            />
            <span className="min-w-0">
              <span className="font-medium">Accès public depuis Internet (DBaaS)</span>
              <span className="mt-0.5 block text-xs text-muted-foreground">
                Ouvre un port public pour connecter une application hébergée ailleurs. Limites connues de
                l’hébergement : <strong>connexions non chiffrées (pas de TLS)</strong> et <strong>aucun filtrage d’adresse IP</strong>.
                Le mot de passe est fort et l’accès peut être coupé à tout moment depuis la page du projet.
              </span>
            </span>
          </label>
        </div>
      </form>

      {alreadyExists ? (
        <p className="mt-2 text-xs text-muted-foreground">
          Ce projet a déjà une base {selectedEngine?.label ?? kind}. Choisissez un autre projet, un autre moteur, ou un conteneur dédié.
        </p>
      ) : null}

      {feedback ? (
        <div
          role={feedback.tone === 'error' ? 'alert' : 'status'}
          className={
            feedback.tone === 'error'
              ? 'mt-3 rounded-lg border border-destructive/20 bg-destructive/10 p-3 text-sm text-destructive'
              : 'mt-3 rounded-lg border border-success/20 bg-success/10 p-3 text-sm text-foreground'
          }
        >
          <p>
            {feedback.message}{' '}
            {feedback.tone === 'success' && createdProjectId ? (
              <Link
                href={`/dashboard/projects/${createdProjectId}/settings#bases`}
                className="font-medium text-primary hover:underline"
              >
                Ouvrir la base dans son projet
              </Link>
            ) : null}
          </p>
          {connection ? (
            <div className="mt-3 rounded-lg border border-warning/30 bg-background p-3">
              <p className="text-xs font-medium">
                Chaîne de connexion ({connection.envKey}) — copiez-la maintenant, elle ne sera plus affichée.
              </p>
              <div className="mt-2 flex flex-col gap-2 sm:flex-row sm:items-center">
                <code className="min-w-0 flex-1 break-all rounded-md bg-muted px-2 py-2 font-mono text-xs tabular-nums">
                  {connection.url}
                </code>
                <Button type="button" variant="outline" size="sm" onClick={copyConnection}>
                  {copied ? 'Copié !' : 'Copier'}
                </Button>
              </div>
            </div>
          ) : null}
        </div>
      ) : null}
    </section>
  )
}
