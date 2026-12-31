import { prisma } from '@/lib/prisma'

interface CoolifyEnv {
  uuid: string
  key: string
  value: string | null
  is_preview: boolean
}

export interface ProjectEnvStatus {
  projectId: string
  projectName: string
  coolifyAppId: string
  totalEntries: number
  uniqueKeys: number
  duplicates: number
  emptyValues: number
  anomalies: string[]
  error?: string
}

export async function collectEnvIntegrity(): Promise<ProjectEnvStatus[]> {
  const COOLIFY_API_URL = process.env.COOLIFY_API_URL || ''
  const COOLIFY_API_TOKEN = process.env.COOLIFY_API_TOKEN || ''

  const projects = await prisma.project.findMany({
    where: { coolifyAppId: { not: null } },
    select: { id: true, name: true, coolifyAppId: true },
    orderBy: { name: 'asc' },
  })

  const statuses: ProjectEnvStatus[] = await Promise.all(
    projects.map(async (p) => {
      const appId = p.coolifyAppId as string
      const base: ProjectEnvStatus = {
        projectId: p.id,
        projectName: p.name,
        coolifyAppId: appId,
        totalEntries: 0,
        uniqueKeys: 0,
        duplicates: 0,
        emptyValues: 0,
        anomalies: [],
      }
      if (!COOLIFY_API_URL || !COOLIFY_API_TOKEN) {
        base.error = 'Coolify non configuré'
        return base
      }
      try {
        const res = await fetch(`${COOLIFY_API_URL.replace(/\/$/, '')}/applications/${encodeURIComponent(appId)}/envs`, {
          headers: { Authorization: `Bearer ${COOLIFY_API_TOKEN}`, Accept: 'application/json' },
        })
        if (!res.ok) {
          base.error = `HTTP ${res.status}`
          return base
        }
        const payload = (await res.json()) as CoolifyEnv[] | { data?: CoolifyEnv[] }
        const envs = Array.isArray(payload) ? payload : (payload.data ?? [])
        base.totalEntries = envs.length
        base.uniqueKeys = new Set(envs.map((e) => e.key)).size

        const groups = new Map<string, CoolifyEnv[]>()
        for (const e of envs) {
          const scope = e.is_preview ? 'preview' : 'prod'
          const k = `${e.key}::${scope}`
          const list = groups.get(k) ?? []
          list.push(e)
          groups.set(k, list)
        }
        for (const [composite, list] of groups) {
          if (list.length > 1) {
            base.duplicates += list.length - 1
            const key = composite.split('::')[0]
            const scope = composite.split('::')[1]
            base.anomalies.push(`DOUBLON ${key} (${scope}) : ${list.length} entrées`)
          }
        }
        for (const e of envs) {
          if (e.value === '' || e.value === null || e.value === undefined) {
            base.emptyValues++
            base.anomalies.push(`VALEUR VIDE ${e.key}`)
          }
        }
      } catch (e) {
        base.error = (e as Error).message
      }
      return base
    }),
  )

  return statuses
}