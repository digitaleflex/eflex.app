/**
 * Purge auditée des résumés de journaux de déploiement (issue #282).
 *
 * Objet : neutraliser en base les résumés `Deployment.logsSummary` qui
 * contiendraient une trace suspecte historique, sans jamais révéler la valeur.
 * La détection utilise les mêmes motifs haute-confiance que la redaction
 * applicative (`redactPossibleSecrets` de `src/lib/log-lines.ts`) ; la valeur
 * suspecte n'est jamais affichée, seulement des compteurs et identifiants.
 *
 * Usage (depuis la RACINE du dépôt) :
 *   # Audit seul (lecture) :
 *   DATABASE_URL=… pnpm exec tsx portail/scripts/purge-suspicious-log-summaries.ts
 *
 *   # Purge (écriture) :
 *   DATABASE_URL=… pnpm exec tsx portail/scripts/purge-suspicious-log-summaries.ts --apply
 *
 * Variables requises : DATABASE_URL (le script refuse de tourner sans elle).
 * Option : --apply pour persister la redaction (sinon dry-run).
 *
 * Sûreté : le script n'écrit jamais de secret ; il remplace les motifs
 * suspects par `[SECRET_REDACTED]` et ajoute un marqueur daté. Un résumé déjà
 * marqué est ignoré (idempotence).
 */
import { PrismaClient } from '@prisma/client'
import { hasPossibleSecret, redactPossibleSecrets } from '../src/lib/log-lines'

const prisma = new PrismaClient()

const MARKER = '[LOG-SUMMARY-PURGED]'

function markerLine(): string {
  return `${MARKER} ${new Date().toISOString().slice(0, 10)}`
}

async function main() {
  const apply = process.argv.includes('--apply')
  if (!process.env.DATABASE_URL) {
    throw new Error('DATABASE_URL est requise pour exécuter ce script.')
  }

  const deployments = await prisma.deployment.findMany({
    select: { id: true, projectId: true, status: true, logsSummary: true },
    orderBy: { createdAt: 'asc' },
  })

  const rows = deployments.filter((d): d is typeof d & { logsSummary: string } => Boolean(d.logsSummary))

  let suspicious = 0
  let alreadyMarked = 0
  let touched = 0
  const byProject = new Map<string, number>()

  for (const row of rows) {
    if (row.logsSummary.includes(MARKER)) {
      alreadyMarked += 1
      continue
    }
    if (!hasPossibleSecret(row.logsSummary)) continue

    suspicious += 1
    byProject.set(row.projectId, (byProject.get(row.projectId) ?? 0) + 1)

    if (apply) {
      const redacted = redactPossibleSecrets(row.logsSummary)
      const next = `${redacted}\n${markerLine()}`
      await prisma.deployment.update({
        where: { id: row.id },
        data: { logsSummary: next },
      })
      touched += 1
    }
  }

  console.log(`Mode : ${apply ? 'APPLY (écriture)' : 'DRY-RUN (lecture seule)'}`)
  console.log(`Déploiements examinés : ${deployments.length}`)
  console.log(`Résumés non vides : ${rows.length}`)
  console.log(`Résumés déjà purgés (marqueur présent) : ${alreadyMarked}`)
  console.log(`Résumés avec trace suspecte détectée : ${suspicious}`)
  if (apply) console.log(`Résumés purgés à l'exécution : ${touched}`)
  if (suspicious > 0 && byProject.size > 0) {
    console.log('Répartition par projet (compteurs uniquement) :')
    for (const [projectId, count] of [...byProject.entries()].sort((a, b) => b[1] - a[1])) {
      console.log(`  ${projectId}: ${count}`)
    }
  }
  if (!apply && suspicious > 0) {
    console.log('Aucune écriture effectuée. Relancez avec --apply pour purger.')
  }
}

main()
  .catch((error) => {
    console.error('Purge échouée :', error instanceof Error ? error.message : String(error))
    process.exitCode = 1
  })
  .finally(async () => {
    await prisma.$disconnect()
  })
