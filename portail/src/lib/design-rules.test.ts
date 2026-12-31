import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'
import { describe, expect, it } from 'vitest'
import { STATUS_LABELS } from '@/components/ui/status-badge'
import { DEPLOYMENT_STATUSES } from '@/lib/deployment-state'

/**
 * Garde-fous de la charte EFLEX (docs/brand/README.md, section « Fondations »).
 * Chaque règle a une liste d'exceptions NOMMÉES et justifiées : en ajouter une doit rester un choix.
 */
const SRC = new URL('..', import.meta.url).pathname

function sources(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name)
    if (statSync(path).isDirectory()) return sources(path)
    return /\.tsx?$/.test(name) && !/\.test\.tsx?$/.test(name) ? [path] : []
  })
}

const files = sources(SRC).map((path) => ({ path: relative(SRC, path), text: readFileSync(path, 'utf8') }))

function offenders(pattern: RegExp, allowed: readonly string[]) {
  return files
    .filter((file) => !allowed.includes(file.path))
    .flatMap((file) => [...file.text.matchAll(pattern)].map((match) => `${file.path} : ${match[0]}`))
}

describe('charte EFLEX : fondations', () => {
  it('les couleurs passent par les tokens, pas par la palette brute de Tailwind', () => {
    const raw =
      /(?<![\w-])(?:bg|text|border|ring|from|to|via|fill|stroke|divide|outline)-(?:slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose)-\d{2,3}\b/g
    // Exceptions : rendu de terminal (couleurs ANSI des journaux, comme un vrai terminal).
    expect(offenders(raw, ['components/terminal.tsx', 'lib/ansi.ts'])).toEqual([])
  })

  it('aucun texte sous 12 px', () => {
    expect(offenders(/text-\[(?:[0-9]|1[01])(?:\.\d+)?px\]/g, [])).toEqual([])
  })

  it('les arrondis suivent l’échelle (md, lg, xl, 2xl, 3xl, full, none)', () => {
    // Hors échelle : `rounded` nu, `-sm`, un côté sans taille (`rounded-t`) et toute valeur arbitraire,
    // sauf les rayons portés par un jeton de `globals.css` (`rounded-[var(--radius)]`, `--radius-control`…).
    const offScale =
      /(?<=[\s"'`])rounded(?:-(?:t|r|b|l|tl|tr|bl|br|s|e|ss|se|es|ee))?(?:-sm)?(?=[\s"'`])|rounded-\[(?!var\(--radius(?:-[a-z0-9]+)?\)\])[^\]]+\]/g
    expect(offenders(offScale, [])).toEqual([])
  })

  it('les actions passent par Button/LinkButton, pas par des constantes de classes locales', () => {
    // ADR-0019 §2 : toute action primaire/secondaire/fantôme passe par Button ou LinkButton.
    // Interdit la réintroduction des constantes de classes d'action supprimées au lot 1.
    const localActionClass = /const\s+(?:primary|secondary|ghost|small)LinkClass\s*=/g
    expect(offenders(localActionClass, [])).toEqual([])
  })

  it('les statuts de déploiement ne sont pas redéfinis dans StatusBadge', () => {
    // Source des libellés de déploiement : lib/project-status.ts.
    const redefined = Object.keys(STATUS_LABELS).filter((key) =>
      [...DEPLOYMENT_STATUSES, 'pending', 'running', 'rollbacked'].includes(key),
    )
    expect(redefined).toEqual([])
  })

  it('les tableaux et boutons écrits à la main ne se multiplient pas', () => {
    // Plafonds du 31/12/2026, hors `components/ui` : à baisser à chaque conversion, jamais à relever.
    const count = (pattern: RegExp) =>
      files
        .filter((file) => file.path.endsWith('.tsx') && !file.path.startsWith('components/ui/'))
        .reduce((total, file) => total + (file.text.match(pattern)?.length ?? 0), 0)

    expect(count(/<table\b/g)).toBeLessThanOrEqual(21)
    expect(count(/<button\b/g)).toBeLessThanOrEqual(72)
  })
})
