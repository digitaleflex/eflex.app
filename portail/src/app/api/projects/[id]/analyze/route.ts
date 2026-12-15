import { NextResponse } from 'next/server'
import type { Prisma } from '@prisma/client'
import { getSession } from '@/lib/session'
import { prisma } from '@/lib/prisma'
import { check, checkOrg, rateLimitedResponse } from '@/lib/rate-limit'
import { analyzeGitHubRepo, AnalysisError } from '@/lib/repo-analysis'
import { normalizeRoot } from '@/lib/analysis-request'
import { parseGitHubUrl, isValidBranch } from '@/lib/github-url'
import { resolveProjectToken } from '@/lib/git-credentials'
import { getPrimaryApp } from '@/lib/project-apps'
import { assertProjectManager, requireOrg, requireProject, tenantNotFound } from '@/lib/tenant'

export const dynamic = 'force-dynamic'

/**
 * Ré-analyse le dépôt d'un projet existant et met à jour son plan stocké.
 * Utile quand le repo a changé (ajout/correction d'eflex.json, remplacement d'un
 * compose de test, etc.) : le redéploiement réutilise le plan stocké et ne
 * relance pas la détection.
 */
export async function POST(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession()
  if (!session?.user?.id) {
    return NextResponse.json({ error: 'Non authentifié' }, { status: 401 })
  }

  const userLimit = await check(`analyze:${session.user.id}`, 10, 60_000, { action: 'analyze', scope: 'user' })
  if (!userLimit.allowed) {
    return rateLimitedResponse(userLimit, "Trop d'analyses en peu de temps. Patientez une minute avant de réessayer.")
  }

  const { id } = await params
  const org = await requireOrg(session)
  if (!org) return tenantNotFound('Projet introuvable')
  const denied = assertProjectManager(org)
  if (denied) {
    return NextResponse.json({ error: 'Votre rôle dans cette organisation ne permet pas de ré-analyser ce projet.' }, { status: 403 })
  }
  const orgLimit = await checkOrg(org.organizationId, 'analyze', 30, 60_000)
  if (!orgLimit.allowed) {
    return rateLimitedResponse(orgLimit, "Trop d'analyses pour cette organisation en peu de temps. Patientez une minute.")
  }

  const projectResult = await requireProject(org, id, {
    id: true,
    userId: true,
    name: true,
    repoUrl: true,
    branch: true,
    productionBranch: true,
    installationId: true,
    apps: {
      orderBy: [{ position: 'asc' }, { name: 'asc' }],
      select: { id: true, name: true, root: true, position: true, domain: true, coolifyAppId: true },
    },
  })
  if ('response' in projectResult) return projectResult.response
  const project = projectResult.project

  const ref = parseGitHubUrl(project.repoUrl)
  if (!ref) {
    return NextResponse.json({ error: 'Adresse de dépôt du projet invalide.' }, { status: 400 })
  }
  const branch = project.productionBranch ?? project.branch ?? ref.branch
  if (branch && !isValidBranch(branch)) {
    return NextResponse.json({ error: 'Nom de branche invalide.' }, { status: 400 })
  }

  const projectToken = await resolveProjectToken({ userId: project.userId, installationId: project.installationId })
  const credential = projectToken
    ? project.installationId
      ? { source: 'app' as const, token: projectToken }
      : { source: 'pat' as const, token: projectToken }
    : null

  const apps = project.apps.length > 0 ? project.apps : [{ id: null, name: project.name, root: '', position: 0, domain: null, coolifyAppId: null }]

  try {
    const results: Array<{
      appId: string | null
      name: string
      root: string
      framework: string | null
      runtime: string | null
      port: number
      plan: unknown
      detection: unknown
      commitSha: string
      warnings: string[]
    }> = []

    for (const app of apps) {
      const root = normalizeRoot(app.root)
      const analysis = await analyzeGitHubRepo({ owner: ref.owner, repo: ref.repo, branch: branch || null }, {
        root,
        token: process.env.GITHUB_TOKEN,
        installationToken: credential?.source === 'app' ? credential.token : undefined,
        userToken: credential?.source === 'pat' ? credential.token : undefined,
      })

      if (!analysis.detection.plan) {
        const reason = analysis.detection.warnings[0] ?? "L'analyse n'a pas produit de plan de déploiement."
        return NextResponse.json(
          { error: `Ré-analyse échouée${apps.length > 1 ? ` pour « ${app.name} »` : ''} : ${reason}`, code: 'analysis_failed' },
          { status: 422 },
        )
      }

      results.push({
        appId: app.id,
        name: app.name,
        root,
        framework: analysis.detection.plan.framework ?? null,
        runtime: analysis.detection.plan.runtime ?? null,
        port: analysis.detection.plan.port ?? 80,
        plan: analysis.detection.plan,
        detection: {
          framework: analysis.detection.framework,
          confidence: analysis.detection.confidence,
          reasons: analysis.detection.reasons,
          warnings: analysis.detection.warnings,
          commitSha: analysis.repo.commitSha,
          analyzedAt: new Date().toISOString(),
          apps: analysis.apps.map((a) => ({ name: a.name, root: a.root, framework: a.framework })),
        },
        commitSha: analysis.repo.commitSha,
        warnings: analysis.detection.warnings,
      })
    }

    const primary = results[0]!
    const primaryApp = project.apps.length > 0 ? getPrimaryApp(project.apps) : null
    const primaryResult = (primaryApp ? results.find((r) => r.appId === primaryApp.id) : null) ?? primary

    await prisma.$transaction(async (tx) => {
      for (const r of results) {
        if (!r.appId) continue
        await tx.projectApp.update({
          where: { id: r.appId },
          data: {
            plan: r.plan as unknown as Prisma.InputJsonValue,
            framework: r.framework ?? 'docker',
            runtime: r.runtime,
            port: r.port,
          },
        })
      }

      await prisma.project.update({
        where: { id: project.id },
        data: {
          framework: primaryResult.framework ?? 'docker',
          runtime: primaryResult.runtime,
          port: primaryResult.port,
          plan: primaryResult.plan as unknown as Prisma.InputJsonValue,
          detection: primaryResult.detection as unknown as Prisma.InputJsonValue,
        },
      })
    })

    return NextResponse.json({
      ok: true,
      commitSha: primaryResult.commitSha,
      framework: primaryResult.framework,
      runtime: primaryResult.runtime,
      port: primaryResult.port,
      warnings: primaryResult.warnings,
      apps: results.map((r) => ({
        appId: r.appId,
        name: r.name,
        root: r.root,
        framework: r.framework,
        runtime: r.runtime,
        port: r.port,
        commitSha: r.commitSha,
        warnings: r.warnings,
      })),
    })
  } catch (error) {
    if (error instanceof AnalysisError) {
      return NextResponse.json({ error: error.message }, { status: error.status })
    }
    console.error('[project/analyze] erreur inattendue', error)
    return NextResponse.json({ error: "La ré-analyse a échoué. Réessayez dans un instant." }, { status: 500 })
  }
}
