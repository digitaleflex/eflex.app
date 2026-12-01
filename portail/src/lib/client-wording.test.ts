import fs from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

/**
 * Vocabulaire côté client : Coolify est le moteur d'hébergement, pas un mot que les clients doivent connaître
 * (ni « one-click »). Il reste permis dans l'administration (`app/admin`, `components/admin`), dans les
 * identifiants de code et dans les commentaires. Revue d'interface du 21/11/2026.
 * Exception serveur-à-serveur : `/api/webhooks/coolify`.
 */
const SRC = path.resolve(__dirname, '..')

function walk(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) return walk(full)
    return full.endsWith('.tsx') ? [full] : []
  })
}

function walkAll(dir: string, ext: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) return walkAll(full, ext)
    return full.endsWith(ext) ? [full] : []
  })
}

const CLIENT_FILES = [
  ...walk(path.join(SRC, 'app/dashboard')),
  ...walk(path.join(SRC, 'components')).filter((file) => !file.includes(`${path.sep}components${path.sep}admin${path.sep}`)),
  ...['services-hub.ts', 'managed-services-catalog.ts', 'database-capabilities.ts', 'project-coolify-services.ts'].map((name) =>
    path.join(SRC, 'lib', name),
  ),
]

const CLIENT_API_FILES = walkAll(path.join(SRC, 'app/api'), '.ts').filter(
  (file) =>
    !file.includes(`${path.sep}app${path.sep}api${path.sep}admin${path.sep}`) &&
    !file.includes(`${path.sep}app${path.sep}api${path.sep}webhooks${path.sep}coolify${path.sep}`),
)

const CLIENT_TEXT_FILES = [
  ...walkAll(path.join(SRC, 'app/dashboard'), '.ts'),
  ...walkAll(path.join(SRC, 'app/dashboard'), '.tsx'),
  ...walkAll(path.join(SRC, 'components'), '.ts').filter((f) => !f.includes(`${path.sep}components${path.sep}admin${path.sep}`)),
  ...walkAll(path.join(SRC, 'components'), '.tsx').filter((f) => !f.includes(`${path.sep}components${path.sep}admin${path.sep}`)),
  ...CLIENT_API_FILES,
  ...['email-templates.ts', 'notifications.ts', 'deployment-events.ts'].map((n) => path.join(SRC, 'lib', n)).filter((f) => fs.existsSync(f)),
].filter((f) => !f.includes('.test.') && !f.includes('.spec.'))

/** Texte hors commentaires, imports et blocs de commentaires JSX. */
function visibleText(source: string): string {
  return source
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .split('\n')
    .filter((line) => !/^\s*(\/\/|import\s)/.test(line))
    .join('\n')
}

const FORBIDDEN: Array<[string, RegExp]> = [
  ['Coolify', /(?<![A-Za-z0-9_$.-])Coolify(?![A-Za-z0-9_])/],
  ['one-click', /one[- ]click/i],
]

describe('vocabulaire côté client', () => {
  it('couvre bien les fichiers visés', () => {
    expect(CLIENT_FILES.length).toBeGreaterThan(60)
  })

  it.each(FORBIDDEN)('aucun « %s » dans les textes visibles par les clients', (_name, pattern) => {
    const offenders = CLIENT_FILES.flatMap((file) =>
      visibleText(fs.readFileSync(file, 'utf8'))
        .split('\n')
        .map((line, index) => ({ line, index }))
        .filter(({ line }) => pattern.test(line))
        .map(({ line }) => `${path.relative(SRC, file)} : ${line.trim().slice(0, 100)}`),
    )
    expect(offenders).toEqual([])
  })

  it('aucun « Coolify » dans les réponses/chaînes des routes API client', () => {
    const pattern = FORBIDDEN[0][1]
    const offenders = CLIENT_API_FILES.flatMap((file) =>
      visibleText(fs.readFileSync(file, 'utf8'))
        .split('\n')
        .filter((line) => pattern.test(line))
        .map((line) => `${path.relative(SRC, file)} : ${line.trim().slice(0, 120)}`),
    )
    expect(offenders).toEqual([])
  })

  it('aucun chemin de route API client contenant "coolify"', () => {
    const offenders = CLIENT_API_FILES
      .filter((file) => /coolify/i.test(path.relative(path.join(SRC, 'app/api'), file).split(path.sep).join('/')))
      .map((file) => path.relative(SRC, file))
    expect(offenders).toEqual([])
  })

  it('aucun littéral de chaîne "coolify" dans les surfaces client', () => {
    const stringLiteral = /(["'`])(?:(?!\1|\\).|\\.)*\bcoolify\b(?:(?!\1|\\).|\\.)*\1/i
    const offenders = CLIENT_TEXT_FILES.flatMap((file) =>
      fs
        .readFileSync(file, 'utf8')
        .split('\n')
        .filter((line) => !/^\s*(\/\/|\*|\/\*)/.test(line) && !/^\s*import\s/.test(line) && !/^\s*\}?\s*from\s*['"]/.test(line))
        .filter((line) => stringLiteral.test(line))
        .map((line) => `${path.relative(SRC, file)} : ${line.trim().slice(0, 120)}`),
    )
    expect(offenders).toEqual([])
  })
})
