'use client'

import { useEffect, useMemo, useState, type ReactNode } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { cn } from '@/lib/utils'
import {
  Activity,
  ArrowLeft,
  ArrowRightLeft,
  Box,
  ChevronDown,
  Database,
  Download,
  GitBranch,
  Globe,
  KeyRound,
  Lock,
  Pencil,
  Plus,
  Settings,
  Trash2,
  TriangleAlert,
  type LucideIcon,
  SlidersHorizontal,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader } from '@/components/ui/card'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import { Input } from '@/components/ui/input'
import { ProjectRuntimeControls } from '@/components/project-runtime-controls'
import { ProjectDomains } from '@/components/project-domains'
import { ProjectDatabases } from '@/components/project-databases'
import { AppConfigPanel } from '@/components/project/app-config-panel'
import { EnvEditor } from '@/components/env/env-editor'
import { rowsToVars, type EnvRow } from '@/lib/env-parse'
import { ProjectTransfer, type TransferTarget } from '@/components/project-transfer'
import { DOCKER_IMAGE_REF_HINT, PRIVATE_REGISTRY_LIMITATION } from '@/lib/docker-image-ref'

const NETWORK_ERROR = 'Impossible de contacter le serveur. Vérifiez votre connexion et réessayez.'

type Feedback = { tone: 'success' | 'error'; message: string } | null

interface EnvVarKey {
  key: string
  updatedAt: string
  appId?: string | null
}

interface SettingsApp {
  id: string
  name: string
  root: string
  domain: string | null
  framework: string
  deployed?: boolean
}

interface ImageAppSetting {
  appId: string
  appName: string
  image: string
  port: number
  primary?: boolean
}

interface ProjectSettingsProps {
  project: {
    id: string
    name: string
    branch: string
    slug: string
    /** Domaine de l’application principale. */
    domain: string | null
    /** Au moins une application est provisionnée sur l’hébergement. */
    hasHostedApp: boolean
  }
  apps?: SettingsApp[]
  /** @deprecated Utiliser `imageApps`. */
  imageSource?: { image: string; port: number; appId: string | null } | null
  imageApps?: ImageAppSetting[]
  envVars: EnvVarKey[]
  transferTargets: TransferTarget[]
}


function FeedbackMessage({ feedback, id }: { feedback: Feedback; id: string }) {
  if (!feedback) return null
  if (feedback.tone === 'success') {
    return (
      <p id={id} role="status" className="rounded-lg border border-success/20 bg-success/10 p-3 text-sm text-foreground">
        {feedback.message}
      </p>
    )
  }
  return (
    <p id={id} role="alert" className="rounded-lg border border-destructive/20 bg-destructive/10 p-3 text-sm text-destructive">
      {feedback.message}
    </p>
  )
}

/** Section de réglages : même en-tête, ancre stable pour les liens directs. */
function SettingsSection({
  id,
  title,
  icon: Icon,
  description,
  children,
}: {
  id: string
  title: string
  icon?: LucideIcon
  description: ReactNode
  children: ReactNode
}) {
  return (
    <section id={id} aria-labelledby={`${id}-title`} className="scroll-mt-28">
      <Card>
        <CardHeader>
          <h2 id={`${id}-title`} className="flex items-center gap-2 text-sm font-semibold">
            {Icon && <Icon className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />}
            {title}
          </h2>
          <div className="mt-1 text-xs text-muted-foreground">{description}</div>
        </CardHeader>
        <CardContent>{children}</CardContent>
      </Card>
    </section>
  )
}

const dateFormat = new Intl.DateTimeFormat('fr-FR', {
  dateStyle: 'medium',
  timeStyle: 'short',
})

function envScopeId(appId: string | null | undefined): string {
  return appId ?? 'project'
}

function envItemId(item: Pick<EnvVarKey, 'key' | 'appId'>): string {
  return `${envScopeId(item.appId)}::${item.key}`
}

function scopeLabel(appId: string | null | undefined, appNameById: Map<string, string>): string {
  if (!appId) return 'Toutes les applications'
  return `Application : ${appNameById.get(appId) ?? 'inconnue'}`
}

function sortEnvVars(list: EnvVarKey[]): EnvVarKey[] {
  return [...list].sort((a, b) => {
    const k = a.key.localeCompare(b.key)
    return k !== 0 ? k : envScopeId(a.appId).localeCompare(envScopeId(b.appId))
  })
}

export function ProjectSettings({ project, apps: initialApps = [], imageSource = null, imageApps = [], envVars: initialEnvVars, transferTargets }: ProjectSettingsProps) {
  const router = useRouter()
  const [apps, setApps] = useState<SettingsApp[]>(initialApps)
  const [advancedOpen, setAdvancedOpen] = useState(false)

  // Un lien vers une section avancée (#avance, #disponibilite, #applications, #fichiers) ouvre le groupe.
  useEffect(() => {
    if (['#avance', '#disponibilite', '#applications', '#fichiers'].includes(window.location.hash)) {
      setAdvancedOpen(true)
      requestAnimationFrame(() => document.getElementById(window.location.hash.slice(1))?.scrollIntoView())
    }
  }, [])
  const appNameById = new Map(apps.map((app) => [app.id, app.name]))
  const multiApp = apps.length > 1
  const showApplications = apps.length > 0

  const [name, setName] = useState(project.name)
  const [branch, setBranch] = useState(project.branch)
  const [savingGeneral, setSavingGeneral] = useState(false)
  const [generalFeedback, setGeneralFeedback] = useState<Feedback>(null)
  const [savingBranch, setSavingBranch] = useState(false)
  const [branchFeedback, setBranchFeedback] = useState<Feedback>(null)

  const resolvedImageApps: ImageAppSetting[] =
    imageApps.length > 0
      ? imageApps
      : imageSource
        ? [{ appId: imageSource.appId ?? '', appName: 'app', image: imageSource.image, port: imageSource.port, primary: true }]
        : []
  const hasImageSource = resolvedImageApps.length > 0
  const [imageDrafts, setImageDrafts] = useState<Record<string, { image: string; port: string }>>(() =>
    Object.fromEntries(resolvedImageApps.map((app) => [app.appId || 'primary', { image: app.image, port: String(app.port) }])),
  )
  const [savingImageAppId, setSavingImageAppId] = useState<string | null>(null)
  const [imageFeedbacks, setImageFeedbacks] = useState<Record<string, Feedback>>({})
  const imageAppsSignature = resolvedImageApps.map((app) => `${app.appId}|${app.image}|${app.port}`).join(';')
  useEffect(() => {
    setImageDrafts(Object.fromEntries(resolvedImageApps.map((app) => [app.appId || 'primary', { image: app.image, port: String(app.port) }])))
    setImageFeedbacks({})
  }, [imageAppsSignature]) // eslint-disable-line react-hooks/exhaustive-deps -- resynchronise quand la source serveur change


  const [envVars, setEnvVars] = useState<EnvVarKey[]>(initialEnvVars)
  const [envRows, setEnvRows] = useState<EnvRow[]>([{ key: '', value: '' }])
  const [envScope, setEnvScope] = useState('')
  const [savingEnv, setSavingEnv] = useState(false)
  const [envFeedback, setEnvFeedback] = useState<Feedback>(null)
  const [confirmEnvDelete, setConfirmEnvDelete] = useState<EnvVarKey | null>(null)

  const [renameDrafts, setRenameDrafts] = useState<Record<string, string>>({})
  const [renamingId, setRenamingId] = useState<string | null>(null)
  const [confirmAppDelete, setConfirmAppDelete] = useState<SettingsApp | null>(null)
  const [appFeedback, setAppFeedback] = useState<Feedback>(null)
  const [newAppRoot, setNewAppRoot] = useState('')
  const [addingApp, setAddingApp] = useState(false)
  const [addAppFeedback, setAddAppFeedback] = useState<Feedback>(null)

  const [confirmProjectDelete, setConfirmProjectDelete] = useState(false)
  const [deleteError, setDeleteError] = useState('')

  const envToSave = useMemo(() => rowsToVars(envRows), [envRows])
  const envTargetAppId = multiApp && envScope ? envScope : null
  const existingEnvKeys = useMemo(
    () => new Set(envVars.filter((v) => envScopeId(v.appId) === envScopeId(envTargetAppId)).map((v) => v.key)),
    [envVars, envTargetAppId],
  )

  async function saveGeneral(e: React.FormEvent) {
    e.preventDefault()
    setGeneralFeedback(null)
    if (name.trim() === '') {
      setGeneralFeedback({ tone: 'error', message: 'Le nom ne peut pas être vide.' })
      return
    }
    setSavingGeneral(true)
    try {
      const response = await fetch(`/api/projects/${project.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: name.trim(), branch: branch.trim() || project.branch }),
      })
      const data = await response.json().catch(() => ({}))
      if (!response.ok) {
        setGeneralFeedback({ tone: 'error', message: data.error || 'Les modifications n’ont pas pu être enregistrées.' })
        return
      }
      setName(data.project.name)
      setBranch(data.project.branch)
      setGeneralFeedback({ tone: 'success', message: 'Nom du projet mis à jour.' })
      router.refresh()
    } catch {
      setGeneralFeedback({ tone: 'error', message: NETWORK_ERROR })
    } finally {
      setSavingGeneral(false)
    }
  }

  async function saveBranch(e: React.FormEvent) {
    e.preventDefault()
    setBranchFeedback(null)
    if (branch.trim() === '') {
      setBranchFeedback({ tone: 'error', message: 'La branche ne peut pas être vide.' })
      return
    }
    setSavingBranch(true)
    try {
      const response = await fetch(`/api/projects/${project.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: name.trim() || project.name, branch: branch.trim() }),
      })
      const data = await response.json().catch(() => ({}))
      if (!response.ok) {
        setBranchFeedback({ tone: 'error', message: data.error || 'La branche n’a pas pu être enregistrée.' })
        return
      }
      setName(data.project.name)
      setBranch(data.project.branch)
      setBranchFeedback({ tone: 'success', message: 'Branche de production mise à jour.' })
      router.refresh()
    } catch {
      setBranchFeedback({ tone: 'error', message: NETWORK_ERROR })
    } finally {
      setSavingBranch(false)
    }
  }

  async function saveImage(app: ImageAppSetting) {
    const key = app.appId || 'primary'
    const draft = imageDrafts[key] ?? { image: app.image, port: String(app.port) }
    setImageFeedbacks((current) => ({ ...current, [key]: null }))
    const image = draft.image.trim()
    const port = Number(draft.port)
    if (image === '') {
      setImageFeedbacks((current) => ({ ...current, [key]: { tone: 'error', message: "Indiquez la référence de l'image Docker." } }))
      return
    }
    if (!Number.isInteger(port) || port < 1 || port > 65535) {
      setImageFeedbacks((current) => ({ ...current, [key]: { tone: 'error', message: 'Le port doit être un entier compris entre 1 et 65535.' } }))
      return
    }
    setSavingImageAppId(key)
    try {
      const response = await fetch(`/api/projects/${project.id}/image`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          image,
          port,
          ...(app.appId ? { appId: app.appId } : {}),
        }),
      })
      const data = await response.json().catch(() => ({}))
      if (!response.ok) {
        setImageFeedbacks((current) => ({ ...current, [key]: { tone: 'error', message: data.error || "L'image n'a pas pu être mise à jour." } }))
        return
      }
      setImageDrafts((current) => ({ ...current, [key]: { image: data.image ?? image, port: String(data.port ?? port) } }))
      setImageFeedbacks((current) => ({
        ...current,
        [key]: {
          tone: 'success',
          message: 'Image mise à jour. Lancez un redéploiement depuis la page du projet pour appliquer le changement au conteneur en cours d’exécution.',
        },
      }))
      router.refresh()
    } catch {
      setImageFeedbacks((current) => ({ ...current, [key]: { tone: 'error', message: NETWORK_ERROR } }))
    } finally {
      setSavingImageAppId(null)
    }
  }

  async function saveEnvRows() {
    setEnvFeedback(null)
    if (envToSave.length === 0) {
      setEnvFeedback({ tone: 'error', message: 'Indiquez au moins un nom de variable.' })
      return
    }
    const appId = multiApp && envScope ? envScope : undefined
    setSavingEnv(true)
    try {
      const response = await fetch(`/api/projects/${project.id}/env-vars/bulk`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(appId ? { vars: envToSave, appId } : { vars: envToSave }),
      })
      const data = await response.json().catch(() => ({}))
      if (!response.ok) {
        setEnvFeedback({ tone: 'error', message: data.error || 'Les variables n’ont pas pu être enregistrées.' })
        return
      }
      const saved = (data.envVars ?? []) as EnvVarKey[]
      const savedIds = new Set(saved.map((item) => envItemId(item)))
      setEnvVars((current) => sortEnvVars([...current.filter((item) => !savedIds.has(envItemId(item))), ...saved]))
      setEnvRows([{ key: '', value: '' }])
      const created = Number(data.created ?? 0)
      const updated = Number(data.updated ?? 0)
      setEnvFeedback({
        tone: 'success',
        message:
          `${saved.length} variable${saved.length > 1 ? 's' : ''} enregistrée${saved.length > 1 ? 's' : ''}` +
          (updated > 0 ? ` (${created} nouvelle${created > 1 ? 's' : ''}, ${updated} remplacée${updated > 1 ? 's' : ''})` : '') +
          '. Elles seront appliquées au prochain déploiement.',
      })
      router.refresh()
    } catch {
      setEnvFeedback({ tone: 'error', message: NETWORK_ERROR })
    } finally {
      setSavingEnv(false)
    }
  }

  async function removeEnvVar(item: EnvVarKey) {
    const itemId = envItemId(item)
    setEnvFeedback(null)
    try {
      const query = item.appId ? `?appId=${encodeURIComponent(item.appId)}` : ''
      const response = await fetch(
        `/api/projects/${project.id}/env-vars/${encodeURIComponent(item.key)}${query}`,
        { method: 'DELETE' },
      )
      const data = await response.json().catch(() => ({}))
      if (!response.ok) {
        setEnvFeedback({ tone: 'error', message: data.error || 'La variable n’a pas pu être supprimée.' })
        return
      }
      setEnvVars((current) => current.filter((entry) => envItemId(entry) !== itemId))
      setConfirmEnvDelete(null)
      setEnvFeedback({ tone: 'success', message: 'Variable supprimée. Le prochain déploiement en tiendra compte.' })
      router.refresh()
    } catch {
      setEnvFeedback({ tone: 'error', message: NETWORK_ERROR })
    }
  }

  async function renameApp(app: SettingsApp) {
    const nextName = (renameDrafts[app.id] ?? app.name).trim()
    setAppFeedback(null)
    if (nextName === '' || nextName === app.name) {
      setRenameDrafts((current) => ({ ...current, [app.id]: app.name }))
      return
    }
    setRenamingId(app.id)
    try {
      const response = await fetch(`/api/projects/${project.id}/apps/${app.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: nextName }),
      })
      const data = await response.json().catch(() => ({}))
      if (!response.ok) {
        setAppFeedback({ tone: 'error', message: data.error || 'L’application n’a pas pu être renommée.' })
        return
      }
      const updated = data.app as { id: string; name: string }
      setApps((current) => current.map((item) => (item.id === updated.id ? { ...item, name: updated.name } : item)))
      setRenameDrafts((current) => ({ ...current, [app.id]: updated.name }))
      setAppFeedback({ tone: 'success', message: `Application renommée en « ${updated.name} ».` })
      router.refresh()
    } catch {
      setAppFeedback({ tone: 'error', message: NETWORK_ERROR })
    } finally {
      setRenamingId(null)
    }
  }

  async function removeApp(app: SettingsApp) {
    setAppFeedback(null)
    try {
      const response = await fetch(`/api/projects/${project.id}/apps/${app.id}`, { method: 'DELETE' })
      const data = await response.json().catch(() => ({}))
      if (!response.ok) {
        setAppFeedback({ tone: 'error', message: data.error || 'L’application n’a pas pu être supprimée.' })
        return
      }
      setApps((current) => current.filter((item) => item.id !== app.id))
      setEnvVars((current) => current.filter((item) => item.appId !== app.id))
      setConfirmAppDelete(null)
      setAppFeedback({ tone: 'success', message: `L’application « ${app.name} » a été supprimée.` })
      router.refresh()
    } catch {
      setAppFeedback({ tone: 'error', message: NETWORK_ERROR })
    }
  }

  async function addApplication(e: React.FormEvent) {
    e.preventDefault()
    setAddAppFeedback(null)
    const root = newAppRoot.trim()
    if (root === '') {
      setAddAppFeedback({ tone: 'error', message: 'Indiquez le dossier de l’application (par exemple apps/web).' })
      return
    }
    setAddingApp(true)
    try {
      const response = await fetch(`/api/projects/${project.id}/apps`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ root }),
      })
      const data = await response.json().catch(() => ({}))
      if (!response.ok) {
        setAddAppFeedback({ tone: 'error', message: data.error || 'L’application n’a pas pu être ajoutée.' })
        return
      }
      const created = data.app as SettingsApp | undefined
      if (created) {
        setApps((current) => [...current, { ...created, domain: created.domain ?? null }])
      }
      setNewAppRoot('')
      setAddAppFeedback({
        tone: 'success',
        message: data.deployment ? 'Application ajoutée. Son premier déploiement a été lancé.' : 'Application ajoutée.',
      })
      router.refresh()
    } catch {
      setAddAppFeedback({ tone: 'error', message: NETWORK_ERROR })
    } finally {
      setAddingApp(false)
    }
  }

  async function deleteProject() {
    setDeleteError('')
    try {
      const response = await fetch(`/api/projects/${project.id}`, {
        method: 'DELETE',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ confirmName: project.name }),
      })
      const data = await response.json().catch(() => ({}))
      if (!response.ok) {
        setDeleteError(data.error || 'Le projet n’a pas pu être supprimé.')
        return
      }
      setConfirmProjectDelete(false)
      router.push('/dashboard')
      router.refresh()
    } catch {
      setDeleteError(NETWORK_ERROR)
    }
  }

  const nav = [
    { href: '#general', label: 'Général' },
    { href: '#branche-deploiement', label: hasImageSource ? 'Source et déploiement' : 'Branche et déploiement' },
    { href: '#domaines', label: 'Domaines' },
    { href: '#bases', label: 'Bases de données' },
    { href: '#variables', label: 'Variables' },
    { href: '#avance', label: 'Réglages avancés' },
    { href: '#support', label: 'Support' },
    { href: '#zone-dangereuse', label: 'Zone dangereuse' },
  ]

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div>
        <Link
          href={`/dashboard/projects/${project.id}`}
          className="inline-flex min-h-11 items-center gap-2 text-sm text-muted-foreground transition-colors hover:text-foreground"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Retour au projet
        </Link>
      </div>

      <header>
        <h1 className="font-display text-2xl font-bold tracking-tight">Paramètres du projet</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          {project.name} · <span className="font-mono">{project.slug}</span>
        </p>
        <p className="mt-2 text-sm text-muted-foreground">
          Ces réglages ne concernent que ce projet. Les valeurs des variables ne sont jamais
          réaffichées ; seuls leurs noms et leurs dates de mise à jour sont transmis à cette page.
        </p>
      </header>

      {/* Ordinateur : colonne de sections à gauche. Mobile : une seule ligne défilante sous l'en-tête collant
          (8 sections passaient sur 4 lignes et masquaient le contenu). */}
      <div className="lg:grid lg:grid-cols-[12rem_minmax(0,1fr)] lg:items-start lg:gap-8">
      <nav
        aria-label="Sections des paramètres"
        className="sticky top-14 z-10 -mx-4 border-b border-border bg-background/95 px-4 py-2 backdrop-blur sm:-mx-6 sm:px-6 lg:top-24 lg:mx-0 lg:border-0 lg:bg-transparent lg:p-0 lg:backdrop-blur-none"
      >
        {/* Le fondu à droite montre que la liste continue ; `pr-8` laisse le dernier lien lisible en fin de course. */}
        <ul className="flex gap-1 overflow-x-auto pr-8 [mask-image:linear-gradient(to_right,black_calc(100%-2.5rem),transparent)] [scrollbar-width:none] lg:flex-col lg:overflow-visible lg:pr-0 lg:[mask-image:none]">
          {nav.map((item) => (
            <li key={item.href}>
              <a
                href={item.href}
                onClick={item.href === '#avance' ? () => setAdvancedOpen(true) : undefined}
                className={cn(
                  'inline-flex min-h-11 items-center whitespace-nowrap rounded-lg px-3 text-sm transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring lg:w-full',
                  item.href === '#zone-dangereuse' ? 'text-destructive hover:text-destructive' : 'text-muted-foreground hover:text-foreground',
                )}
              >
                {item.label}
              </a>
            </li>
          ))}
        </ul>
      </nav>

      <div className="min-w-0 space-y-6">
      <SettingsSection
        id="general"
        title="Général"
        icon={Settings}
        description="Modifiez le nom affiché du projet. Les identifiants techniques restent stables pour préserver les URLs et les déploiements."
      >
        <div className="space-y-4">
          <FeedbackMessage feedback={generalFeedback} id="project-general-feedback" />
          <form onSubmit={saveGeneral} className="space-y-4">
            <Input
              id="project-name"
              label="Nom du projet"
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={60}
              aria-invalid={generalFeedback?.tone === 'error' ? true : undefined}
              aria-describedby={generalFeedback?.tone === 'error' ? 'project-general-feedback' : undefined}
              required
            />
            <div className="flex justify-end">
              <Button type="submit" loading={savingGeneral} disabled={name.trim() === project.name} disabledReason="Aucune modification à enregistrer">
                Enregistrer le nom
              </Button>
            </div>
          </form>

          <details className="rounded-lg border border-border bg-muted/30 p-3">
            <summary className="flex min-h-9 cursor-pointer list-none items-center justify-between gap-2 text-sm font-medium text-foreground [&::-webkit-details-marker]:hidden">
              Détails techniques
              <ChevronDown className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
            </summary>
            <dl className="mt-3 space-y-2 text-sm">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <dt className="text-muted-foreground">Identifiant (slug)</dt>
                <dd className="font-mono text-foreground">{project.slug}</dd>
              </div>
              <div className="flex flex-wrap items-start justify-between gap-2">
                <dt className="text-muted-foreground">Domaine principal</dt>
                <dd className="text-foreground">
                  {project.domain ? (
                    <a
                      href={`https://${project.domain}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="font-medium text-primary hover:underline"
                    >
                      {project.domain}
                    </a>
                  ) : (
                    'aucun domaine attribué'
                  )}
                </dd>
              </div>
              <div className="flex flex-wrap items-start justify-between gap-2">
                <dt className="text-muted-foreground">Identifiant interne</dt>
                <dd className="break-all font-mono text-xs text-foreground">{project.id}</dd>
              </div>
            </dl>
          </details>
        </div>
      </SettingsSection>

      <SettingsSection
        id="branche-deploiement"
        title={hasImageSource ? 'Source et déploiement' : 'Branche et déploiement'}
        icon={hasImageSource ? Box : GitBranch}
        description={
          hasImageSource
            ? "Ce projet est déployé depuis une image Docker. La référence et le port sont modifiables ; les changements sont appliqués au prochain redéploiement."
            : 'Définissez la branche qui déclenche les déploiements automatiques lors des push.'
        }
      >
        <div className="space-y-4">
          {hasImageSource ? (
            <div className="space-y-6">
              <div className="rounded-lg border border-border bg-muted/30 p-3 text-sm text-muted-foreground">
                <p className="font-medium text-foreground">Source actuelle</p>
                <ul className="mt-2 space-y-1">
                  {resolvedImageApps.map((app) => (
                    <li key={app.appId || 'primary'}>
                      <span className="font-mono text-foreground">{app.image}</span>
                      <span> · port {app.port}</span>
                      {resolvedImageApps.length > 1 && <span> · application « {app.appName} »</span>}
                    </li>
                  ))}
                </ul>
                <p className="mt-2">{PRIVATE_REGISTRY_LIMITATION}</p>
              </div>

              {resolvedImageApps.map((app) => {
                const key = app.appId || 'primary'
                const draft = imageDrafts[key] ?? { image: app.image, port: String(app.port) }
                const feedback = imageFeedbacks[key] ?? null
                const feedbackId = `project-image-feedback-${key}`
                const changed = draft.image.trim() !== app.image || Number(draft.port) !== app.port
                return (
                  <form
                    key={key}
                    onSubmit={(e) => {
                      e.preventDefault()
                      void saveImage(app)
                    }}
                    className="space-y-4 rounded-lg border border-border p-4"
                  >
                    {resolvedImageApps.length > 1 && (
                      <p className="text-sm font-medium">Application « {app.appName} »</p>
                    )}
                    <FeedbackMessage feedback={feedback} id={feedbackId} />
                    <Input
                      id={`project-image-${key}`}
                      label="Référence de l’image"
                      value={draft.image}
                      onChange={(e) => setImageDrafts((current) => ({ ...current, [key]: { ...draft, image: e.target.value } }))}
                      hint={`${DOCKER_IMAGE_REF_HINT} Les changements sont appliqués au prochain redéploiement.`}
                      autoComplete="off"
                      spellCheck={false}
                      aria-invalid={feedback?.tone === 'error' ? true : undefined}
                      aria-describedby={feedback?.tone === 'error' ? feedbackId : undefined}
                      required
                    />
                    <Input
                      id={`project-image-port-${key}`}
                      label="Port exposé"
                      type="number"
                      min={1}
                      max={65535}
                      value={draft.port}
                      onChange={(e) => setImageDrafts((current) => ({ ...current, [key]: { ...draft, port: e.target.value } }))}
                      hint="Port HTTP écouté par le conteneur."
                      required
                    />
                    <div className="flex justify-end">
                      <Button
                        type="submit"
                        loading={savingImageAppId === key}
                        disabled={!changed}
                        disabledReason="Aucune modification à enregistrer"
                      >
                        Enregistrer l’image
                      </Button>
                    </div>
                  </form>
                )
              })}
            </div>
          ) : (
            <>
              <FeedbackMessage feedback={branchFeedback} id="project-branch-feedback" />
              <form onSubmit={saveBranch} className="space-y-4">
                <Input
                  id="project-branch"
                  label="Branche de production"
                  value={branch}
                  onChange={(e) => setBranch(e.target.value)}
                  hint="Utilisée pour les déploiements automatiques déclenchés par les push."
                  spellCheck={false}
                  aria-invalid={branchFeedback?.tone === 'error' ? true : undefined}
                  aria-describedby={branchFeedback?.tone === 'error' ? 'project-branch-feedback' : undefined}
                  required
                />
                <div className="flex justify-end">
                  <Button type="submit" loading={savingBranch} disabled={branch.trim() === project.branch} disabledReason="Aucune modification à enregistrer">
                    Enregistrer la branche
                  </Button>
                </div>
              </form>
            </>
          )}
        </div>
      </SettingsSection>

      <SettingsSection
        id="domaines"
        title="Domaines"
        icon={Globe}
        description="Ajoutez et vérifiez vos domaines personnalisés. Le domaine EFLEX reste stable ; un CNAME convient à un sous-domaine, un enregistrement A à un domaine racine. Le certificat HTTPS est émis après vérification."
      >
        <ProjectDomains projectId={project.id} apps={apps.map((app) => ({ id: app.id, name: app.name }))} />
      </SettingsSection>

      <SettingsSection
        id="bases"
        title="Bases de données & services"
        icon={Database}
        description="Créez ou gérez vos bases de données et services. Les connexions privées sont injectées automatiquement dans l’application."
      >
        <div className="space-y-6">
          <ProjectDatabases projectId={project.id} />
        </div>
      </SettingsSection>

      <SettingsSection
        id="variables"
        title="Variables d’environnement"
        icon={KeyRound}
        description="Ajoutez les variables nécessaires à votre application. Les valeurs sont chiffrées, ne sont jamais réaffichées et s’appliquent au prochain déploiement."
      >
        <div className="space-y-6">
          <FeedbackMessage feedback={envFeedback} id="project-env-feedback" />

          {envVars.length === 0 ? (
            <p className="text-sm text-muted-foreground">Aucune variable définie.</p>
          ) : (
            <div className="space-y-2">
              <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                {envVars.length} variable{envVars.length > 1 ? 's' : ''} · valeurs masquées
              </p>
              <ul className="divide-y divide-border rounded-lg border border-border">
                {envVars.map((item) => {
                  const itemId = envItemId(item)
                  return (
                    <li key={itemId} className="flex flex-col gap-2 p-3 sm:flex-row sm:items-center sm:justify-between">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="break-all font-mono text-sm">{item.key}</p>
                          {multiApp && (
                            <span className="rounded-full border border-border px-1.5 text-xs text-muted-foreground">
                              {scopeLabel(item.appId, appNameById)}
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-muted-foreground">
                          Mise à jour le {dateFormat.format(new Date(item.updatedAt))}
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center justify-between gap-2 sm:justify-end">
                        <span className="inline-flex items-center gap-1.5 font-mono text-sm tracking-widest text-muted-foreground">
                          <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                          <span aria-hidden="true">••••••••</span>
                          <span className="sr-only">Valeur masquée</span>
                        </span>
                        <Button
                          size="sm"
                          variant="ghost"
                          className="self-start text-muted-foreground hover:text-destructive"
                          onClick={() => setConfirmEnvDelete(item)}
                          aria-label={`Supprimer la variable ${item.key}`}
                        >
                          <Trash2 className="h-4 w-4" aria-hidden="true" />
                          Supprimer
                        </Button>
                      </div>
                    </li>
                  )
                })}
              </ul>
            </div>
          )}

          <section aria-labelledby="env-add-title" className="space-y-4 rounded-lg border border-border bg-muted/20 p-4">
            <div>
              <h3 id="env-add-title" className="text-sm font-medium">
                Ajouter ou remplacer des variables
              </h3>
              <p className="mt-1 text-xs text-muted-foreground">
                Collez votre .env d’un coup, déposez le fichier ou saisissez les variables une à une. Une valeur
                saisie à nouveau remplace l’ancienne, qui ne peut pas être relue.
              </p>
            </div>
            {multiApp && (
              <div>
                <label htmlFor="env-scope" className="mb-1.5 block text-sm font-medium">
                  Portée
                </label>
                <select
                  id="env-scope"
                  value={envScope}
                  onChange={(e) => setEnvScope(e.target.value)}
                  className="min-h-11 w-full rounded-lg border border-input bg-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <option value="">Toutes les applications</option>
                  {apps.map((app) => (
                    <option key={app.id} value={app.id}>
                      Application : {app.name}
                    </option>
                  ))}
                </select>
                <p className="mt-1.5 text-xs text-muted-foreground">
                  Choisissez « Toutes les applications » pour une variable partagée, ou une application pour une valeur spécifique.
                </p>
              </div>
            )}
            <EnvEditor rows={envRows} onChange={setEnvRows} existingKeys={existingEnvKeys} disabled={savingEnv} />
            <div className="flex justify-end">
              <Button type="button" loading={savingEnv} disabled={envToSave.length === 0} onClick={() => void saveEnvRows()}>
                <Plus className="h-4 w-4" aria-hidden="true" />
                Enregistrer {envToSave.length > 0 ? `(${envToSave.length})` : ''}
              </Button>
            </div>
          </section>
        </div>
      </SettingsSection>

      <details
        id="avance"
        open={advancedOpen}
        onToggle={(event) => setAdvancedOpen((event.currentTarget as HTMLDetailsElement).open)}
        className="group scroll-mt-28"
      >
        <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-3 rounded-xl border border-border bg-card px-4 py-3 shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring [&::-webkit-details-marker]:hidden">
          <span>
            <span className="flex items-center gap-2 font-semibold">
              <SlidersHorizontal className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
              Réglages avancés
            </span>
            <span className="mt-0.5 block text-sm text-muted-foreground">
              Disponibilité, contrôle de santé et limites, fichiers{showApplications ? ', applications du projet' : ''}. Vous n’en avez pas besoin pour un usage courant.
            </span>
          </span>
          <ChevronDown className="h-4 w-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-180" aria-hidden="true" />
        </summary>
        <div className="mt-6 space-y-6">
          <SettingsSection
            id="disponibilite"
            title="Disponibilité & actions"
            icon={Activity}
            description="Statut de l’application et actions immédiates. Le redéploiement complet reste disponible depuis la page du projet."
          >
            <div className="space-y-6">
              <ProjectRuntimeControls projectId={project.id} apps={apps.map((app) => ({ id: app.id, name: app.name }))} />
              <div className="border-t border-border pt-6">
                <h3 className="mb-1 text-sm font-medium">Configuration applicative (santé & déploiement)</h3>
                <p className="mb-4 text-sm text-muted-foreground">
                  Contrôle de santé de l’application et dossiers qui déclenchent un redéploiement. Les autres options restent gérées par la plateforme.
                </p>
                <AppConfigPanel
                  projectId={project.id}
                  canManage={true}
                  apps={apps.map((app) => ({ id: app.id, name: app.name, deployed: Boolean(app.deployed) }))}
                />
              </div>
            </div>
          </SettingsSection>
          <SettingsSection
            id="fichiers"
            title="Fichiers et sauvegardes"
            icon={Database}
            description="Ce qui est sauvegardé automatiquement, et ce qui ne l’est pas encore."
          >
            <ul className="list-disc space-y-1.5 pl-5 text-sm text-muted-foreground">
              <li>
                <strong className="font-medium text-foreground">Fichiers enregistrés par votre application</strong> (images téléversées, documents…) :
                EFLEX ne les sauvegarde pas encore automatiquement. Gardez une copie ailleurs et testez régulièrement sa restauration.
              </li>
              <li>
                <strong className="font-medium text-foreground">Redis et autres magasins en mémoire</strong> : à traiter comme du cache,
                sauf si vous avez configuré une persistance.
              </li>
              <li>
                <strong className="font-medium text-foreground">Suppression</strong> : supprimer un projet, une application ou un volume peut entraîner une
                perte de données. Sauvegardez avant toute action destructive.
              </li>
            </ul>
          </SettingsSection>
      {showApplications && (
        <SettingsSection
          id="applications"
          title="Applications"
          icon={Settings}
          description={`${apps.length} application${apps.length > 1 ? 's' : ''} dans ce projet. Vous pouvez les renommer ou les supprimer.`}
        >
          <div className="space-y-5">
            <FeedbackMessage feedback={appFeedback} id="project-apps-feedback" />
            {apps.length <= 1 && (
              <p className="text-sm text-muted-foreground">Il doit toujours rester au moins une application dans le projet.</p>
            )}
            <ul className="divide-y divide-border rounded-lg border border-border">
              {apps.map((app) => {
                const draft = renameDrafts[app.id] ?? app.name
                const changed = draft.trim() !== '' && draft.trim() !== app.name
                return (
                  <li key={app.id} className="space-y-3 p-4">
                    <div className="min-w-0">
                      <p className="font-medium">{app.name}</p>
                      <p className="text-xs text-muted-foreground">
                        <span className="font-mono">{app.root || '/'}</span> · {app.framework}
                      </p>
                      {app.domain ? (
                        <a
                          href={`https://${app.domain}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="mt-1 inline-block truncate text-xs font-medium text-primary hover:underline"
                        >
                          {app.domain}
                        </a>
                      ) : (
                        <p className="mt-1 text-xs text-muted-foreground">Non exposée</p>
                      )}
                    </div>

                    <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
                      <div className="flex-1">
                        <label htmlFor={`rename-app-${app.id}`} className="mb-1 block text-xs font-medium text-muted-foreground">
                          Renommer
                        </label>
                        <input
                          id={`rename-app-${app.id}`}
                          value={draft}
                          onChange={(e) => setRenameDrafts((current) => ({ ...current, [app.id]: e.target.value }))}
                          maxLength={24}
                          className="min-h-11 w-full rounded-lg border border-input bg-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                          autoComplete="off"
                          spellCheck={false}
                        />
                      </div>
                      <Button
                        type="button"
                        variant="outline"
                        loading={renamingId === app.id}
                        disabled={!changed}
                        onClick={() => renameApp(app)}
                        aria-label={`Renommer l’application ${app.name}`}
                      >
                        <Pencil className="h-4 w-4" aria-hidden="true" />
                        Renommer
                      </Button>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {apps.length <= 1 ? (
                        <span className="text-xs text-muted-foreground">Impossible de supprimer la dernière application.</span>
                      ) : (
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          className="text-muted-foreground hover:text-destructive"
                          onClick={() => setConfirmAppDelete(app)}
                          aria-label={`Supprimer l’application ${app.name}`}
                        >
                          <Trash2 className="h-4 w-4" aria-hidden="true" />
                          Supprimer l’application
                        </Button>
                      )}
                    </div>
                  </li>
                )
              })}
            </ul>

            <form onSubmit={addApplication} className="space-y-3 rounded-lg border border-border bg-muted/20 p-4">
              <p className="text-sm font-medium">Ajouter une application</p>
              <FeedbackMessage feedback={addAppFeedback} id="project-add-app-feedback" />
              <Input
                id="new-app-root"
                label="Dossier de l’application"
                placeholder="apps/web"
                value={newAppRoot}
                onChange={(e) => setNewAppRoot(e.target.value)}
                hint="Chemin du dossier dans le dépôt. L’analyse et le déploiement sont lancés automatiquement si le multi-app est activé."
                spellCheck={false}
                autoComplete="off"
              />
              <div className="flex justify-end">
                <Button type="submit" loading={addingApp}>
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  Ajouter l’application
                </Button>
              </div>
            </form>
          </div>
        </SettingsSection>
      )}
        </div>
      </details>

      <section id="support" aria-labelledby="support-title" className="scroll-mt-28">
        <Card>
          <CardHeader>
            <h2 id="support-title" className="flex items-center gap-2 text-base font-semibold">
              <Download className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
              Support et diagnostic
            </h2>
            <p className="text-sm text-muted-foreground">
              Exportez un bundle de diagnostic à partager avec le support. Il contient uniquement des métadonnées,
              statuts et diagnostics interprétés des déploiements récents : <strong className="font-medium text-foreground">aucune variable d’environnement, aucun jeton et aucun journal brut</strong> n’est inclus.
            </p>
          </CardHeader>
          <CardContent className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-sm text-muted-foreground">
              Fichier JSON (20 derniers déploiements) · accès limité aux membres de l’organisation.
            </p>
            <a
              href={`/api/projects/${project.id}/diagnostic`}
              download
              className="inline-flex h-9 items-center justify-center gap-1.5 whitespace-nowrap rounded-md border border-input bg-background px-3 text-xs font-medium transition-[background-color,color,box-shadow,border-color,transform] duration-200 ease-out-expo hover:bg-secondary hover:text-secondary-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background [@media(pointer:coarse)]:h-11"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              Télécharger le bundle
            </a>
          </CardContent>
        </Card>
      </section>


      <section id="zone-dangereuse" aria-labelledby="zone-dangereuse-title" className="scroll-mt-28">
        <details className="group rounded-xl border border-destructive/30 bg-destructive/5">
          <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-3 p-4 [&::-webkit-details-marker]:hidden">
            <div>
              <h2 id="zone-dangereuse-title" className="flex items-center gap-2 font-semibold text-destructive">
                <TriangleAlert className="h-4 w-4 shrink-0" aria-hidden="true" />
                Zone dangereuse
              </h2>
              <p className="mt-1 text-sm text-muted-foreground">
                Actions irréversibles ou à fort impact. Elles sont isolées et nécessitent une confirmation explicite.
              </p>
            </div>
            <ChevronDown className="h-5 w-5 shrink-0 text-muted-foreground transition-transform group-open:rotate-180" aria-hidden="true" />
          </summary>

          <div className="space-y-6 border-t border-destructive/20 p-4 pt-5">
            <section id="transfert" aria-labelledby="transfert-title" className="scroll-mt-28 space-y-3 rounded-lg border border-border bg-card p-4">
              <div>
                <h3 id="transfert-title" className="flex items-center gap-2 font-semibold">
                  <ArrowRightLeft className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
                  Transfert
                </h3>
                <p className="mt-1 text-sm text-muted-foreground">
                  Déplacez le projet vers une autre organisation dont vous êtes propriétaire ou administrateur. Le transfert est immédiat et modifie l’accès, la facturation et les quotas.
                </p>
              </div>
              <ProjectTransfer projectId={project.id} projectName={project.name} targets={transferTargets} />
            </section>

            <section id="suppression" aria-labelledby="suppression-title" className="scroll-mt-28 space-y-4 rounded-lg border border-destructive/30 bg-card p-4">
              <div>
                <h3 id="suppression-title" className="flex items-center gap-2 font-semibold text-destructive">
                  <Trash2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                  Supprimer le projet
                </h3>
                <p className="mt-1 text-sm text-muted-foreground">
                  Le projet, ses variables chiffrées et son historique de déploiements seront supprimés définitivement.
                  {project.hasHostedApp
                    ? ' L’application hébergée et ses conteneurs seront arrêtés. Les volumes persistants, bases managées et fichiers de l’application peuvent être supprimés ou devenir irrécupérables selon l’hébergement : sauvegardez les données importantes avant de continuer.'
                    : ' Aucune application n’a encore été déployée.'}
                </p>
              </div>
              {deleteError && (
                <p role="alert" className="rounded-lg border border-destructive/20 bg-destructive/10 p-3 text-sm text-destructive">
                  {deleteError}
                </p>
              )}
              <div className="flex justify-end">
                <Button type="button" variant="destructive" onClick={() => setConfirmProjectDelete(true)}>
                  Supprimer définitivement
                </Button>
              </div>
            </section>
          </div>
        </details>
      </section>
      </div>
      </div>

      <ConfirmDialog
        open={confirmEnvDelete !== null}
        title="Supprimer la variable ?"
        description={
          confirmEnvDelete ? (
            <>
              La variable <span className="font-mono font-medium text-foreground">{confirmEnvDelete.key}</span>
              {multiApp ? <> ({scopeLabel(confirmEnvDelete.appId, appNameById)})</> : null} sera supprimée.
              Sa valeur n’est pas affichée et ne pourra pas être récupérée. Le changement sera appliqué au prochain déploiement.
            </>
          ) : null
        }
        confirmLabel="Supprimer la variable"
        destructive
        onConfirm={() => (confirmEnvDelete ? removeEnvVar(confirmEnvDelete) : undefined)}
        onCancel={() => setConfirmEnvDelete(null)}
      />

      <ConfirmDialog
        open={confirmAppDelete !== null}
        title="Supprimer l’application ?"
        description={
          confirmAppDelete ? (
            <>
              L’application <span className="font-medium text-foreground">« {confirmAppDelete.name} »</span> ({' '}
              <span className="font-mono">{confirmAppDelete.root || '/'}</span> ) sera supprimée définitivement, ainsi que ses ressources associées.
            </>
          ) : null
        }
        confirmLabel="Supprimer l’application"
        destructive
        onConfirm={() => (confirmAppDelete ? removeApp(confirmAppDelete) : undefined)}
        onCancel={() => setConfirmAppDelete(null)}
      />

      <ConfirmDialog
        open={confirmProjectDelete}
        title="Supprimer définitivement le projet ?"
        description={
          <>
            Le projet <span className="font-medium text-foreground">« {project.name} »</span>, ses variables chiffrées et son historique de déploiements seront supprimés.
            {project.hasHostedApp
              ? ' L’application hébergée sera arrêtée. Les données persistantes (volumes/fichiers, bases managées, sauvegardes côté hébergement) peuvent être perdues : vérifiez qu’une sauvegarde exploitable et, si nécessaire, une copie hors site existent avant de confirmer.'
              : ''}{' '}
            Cette action est irréversible.
          </>
        }
        confirmLabel="Supprimer le projet"
        destructive
        requireText={project.name}
        onConfirm={deleteProject}
        onCancel={() => {
          setConfirmProjectDelete(false)
          setDeleteError('')
        }}
      />
    </div>
  )
}
