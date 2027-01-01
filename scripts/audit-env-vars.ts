#!/usr/bin/env tsx
/**
 * audit-env-vars.ts — détecte les anomalies de variables d'environnement
 * dans Coolify pour un projet (ou tous les projets de la base).
 *
 * Usage :
 *   pnpm exec tsx scripts/audit-env-vars.ts <coolify-app-uuid>
 *   pnpm exec tsx scripts/audit-env-vars.ts --from-db
 *
 * Lit COOLIFY_API_URL et COOLIFY_API_TOKEN depuis .env.prod.
 * Code de retour : 0 si aucune anomalie, 1 sinon.
 */

import { execSync } from 'node:child_process'
import { readFileSync } from 'node:fs'

function loadEnvProd(): Record<string, string> {
  const out: Record<string, string> = {}
  const raw = readFileSync('.env.prod', 'utf8')
  for (const line of raw.split('\n')) {
    const m = line.match(/^([A-Z_]+)=(.*)$/)
    if (!m) continue
    let v = m[2].trim()
    if (v.startsWith('"') && v.endsWith('"')) v = v.slice(1, -1)
    out[m[1]] = v
  }
  return out
}

interface CoolifyEnv {
  uuid: string
  key: string
  value: string
  is_preview: boolean
  is_buildtime: boolean
  is_runtime: boolean
}

async function fetchEnvs(baseUrl: string, token: string, appId: string): Promise<CoolifyEnv[]> {
  const res = await fetch(`${baseUrl}/applications/${appId}/envs`, {
    headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' },
  })
  if (!res.ok) throw new Error(`HTTP ${res.status} pour ${appId}`)
  const data = (await res.json()) as CoolifyEnv[] | { data: CoolifyEnv[] }
  return Array.isArray(data) ? data : (data.data ?? [])
}

function auditApp(appId: string, envs: CoolifyEnv[]): { anomalies: string[] } {
  const anomalies: string[] = []

  // Doublons : groupe par (clé, scope preview) pour ne pas confondre
  // les variables de production avec celles des preview deployments.
  const byKeyScope = new Map<string, CoolifyEnv[]>()
  for (const e of envs) {
    const scope = e.is_preview ? 'preview' : 'prod'
    const k = `${e.key}::${scope}`
    const list = byKeyScope.get(k) ?? []
    list.push(e)
    byKeyScope.set(k, list)
  }
  for (const [composite, list] of byKeyScope) {
    const key = composite.split('::')[0]
    if (list.length > 1) {
      // Vérifier si les valeurs divergent
      const values = new Set(list.map((e) => e.value))
      if (values.size > 1) {
        const scope = list[0].is_preview ? 'preview' : 'prod'
        anomalies.push(
          `DOUBLON DIVERGENT "${key}" (${scope}) : ${list.length} entrées avec ${values.size} valeurs différentes`,
        )
        for (const e of list) anomalies.push(`    ${e.uuid} => ${e.value.slice(0, 20)}…`)
      } else {
        const scope = list[0].is_preview ? 'preview' : 'prod'
        anomalies.push(`DOUBLON (même valeur) "${key}" (${scope}) : ${list.length} entrées — à nettoyer`)
        for (const e of list) anomalies.push(`    ${e.uuid}`)
      }
    }
  }

  // Clés avec valeur vide
  for (const e of envs) {
    const v = e.value ?? ''
    if (v === '' || v === null || v === undefined) {
      anomalies.push(`VALEUR VIDE "${e.key}" (${e.uuid})`)
    }
  }

  // Clés avec espace ou guillemet en bordure
  for (const e of envs) {
    const v = e.value ?? ''
    if (v !== v.trim()) {
      anomalies.push(`ESPACE EN BORDURE "${e.key}" (${e.uuid})`)
    }
    if (v.startsWith('"') || v.startsWith("'")) {
      anomalies.push(`GUILLEMET EN DÉBUT "${e.key}" (${e.uuid})`)
    }
  }

  return { anomalies }
}

async function main() {
  const env = loadEnvProd()
  const baseUrl = env.COOLIFY_API_URL
  const token = env.COOLIFY_API_TOKEN
  if (!baseUrl || !token) {
    console.error('COOLIFY_API_URL ou COOLIFY_API_TOKEN manquant dans .env.prod')
    process.exit(1)
  }

  const args = process.argv.slice(2)
  let appIds: string[] = []

  if (args.includes('--from-db')) {
    // Lire les coolifyAppId depuis la base Postgres via docker exec
    try {
      const out = execSync(
        `docker exec eflex-postgres psql -U eflex -d eflex -t -A -c "SELECT \\"coolifyAppId\\" FROM \\"Project\\" WHERE \\"coolifyAppId\\" IS NOT NULL;"`,
        { encoding: 'utf8' },
      )
      appIds = out.trim().split('\n').filter(Boolean)
    } catch (e) {
      console.error('Impossible de lire la base :', (e as Error).message)
      process.exit(1)
    }
  } else if (args.length > 0 && !args[0].startsWith('--')) {
    appIds = [args[0]]
  } else {
    console.error('Usage : audit-env-vars.ts <coolify-app-uuid> | --from-db')
    process.exit(1)
  }

  let totalAnomalies = 0
  for (const appId of appIds) {
    let envs: CoolifyEnv[]
    try {
      envs = await fetchEnvs(baseUrl, token, appId)
    } catch (e) {
      console.error(`[${appId}] Erreur : ${(e as Error).message}`)
      totalAnomalies++
      continue
    }

    const { anomalies } = auditApp(appId, envs)
    const uniqueKeys = new Set(envs.map((e) => e.key)).size
    console.log(`\n=== ${appId} ===`)
    console.log(`  Variables : ${envs.length} entrées, ${uniqueKeys} clés uniques`)
    if (anomalies.length === 0) {
      console.log('  ✅ Aucune anomalie')
    } else {
      console.log(`  ⚠️  ${anomalies.length} anomalie(s) :`)
      for (const a of anomalies) console.log(`    - ${a}`)
      totalAnomalies += anomalies.length
    }
  }

  console.log(`\nTotal anomalies : ${totalAnomalies}`)
  process.exit(totalAnomalies > 0 ? 1 : 0)
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})
