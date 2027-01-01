import { describe, expect, it } from 'vitest'
import type { BuildPlan } from '@eflex/detector'
import {
  buildApplicationLabels,
  buildProjectArtifacts,
  composeDomains,
  coolifyApplicationSettings,
  deploymentKind,
  normalizeJsCommand,
  nixpacksRuntimeVariable,
  nixpacksRuntimeVariables,
  normalizeHost,
  effectiveBuildPack,
  resolveDefaultBuildPack,
  persistentVolumesEnabled,
  isSafeMountPath,
  safePersistentVolumes,
  publishDirectoryForPlan,
  repositoryCompose,
} from './deploy-plan'

const pythonPlan: BuildPlan = {
  version: 1,
  framework: 'python',
  runtime: 'python@3.12',
  root: '',
  port: 8000,
  install: 'pip install -r requirements.txt',
  start: 'uvicorn main:app --host 0.0.0.0 --port 8000',
}

const dockerPlan: BuildPlan = {
  version: 1,
  framework: 'docker',
  runtime: 'docker@1',
  root: '',
  port: 3000,
}

const monorepoPlan: BuildPlan = {
  version: 1,
  framework: 'nextjs',
  runtime: 'node@22',
  root: 'apps/web',
  repoRoot: '../..',
  workspace: { manager: 'pnpm', name: '@acme/web', buildScript: 'build' },
  install: 'pnpm install --frozen-lockfile',
  build: 'next build',
  start: 'next start',
  port: 3000,
}

const monorepoStaticPlan: BuildPlan = {
  version: 1,
  framework: 'static',
  runtime: 'static@1',
  root: 'apps/site',
  repoRoot: '../..',
  workspace: { manager: 'pnpm', name: '@acme/site', buildScript: 'build' },
  install: 'pnpm install --frozen-lockfile',
  build: 'pnpm run build',
  publish: 'dist',
  port: 80,
}

const composePlan: BuildPlan = {
  version: 1,
  framework: 'compose',
  runtime: 'docker@1',
  root: 'apps/api',
  repoRoot: '..',
  port: 80,
  compose: {
    location: '/docker-compose.yml',
    services: ['app', 'web', 'queue'],
    service: 'web',
  },
  volumes: ['storage'],
}

const laravelMultiPlan: BuildPlan = {
  version: 1,
  framework: 'laravel',
  runtime: 'php@8.3',
  root: '',
  port: 80,
  services: {
    app: { command: 'php-fpm', port: 9000 },
    web: { command: "nginx -g 'daemon off;'", port: 80 },
  },
}

describe('buildProjectArtifacts', () => {
  it('transmet le port réel du plan, pas 3000 par défaut', () => {
    const artifacts = buildProjectArtifacts(pythonPlan, 'py-proj')
    expect(artifacts.portsExposes).toBe(8000)
    expect(artifacts.buildPack).toBe('dockercompose')
    expect(artifacts.files['Dockerfile']).toContain('EXPOSE 8000')
  })

  it('ne génère aucun appel implicite à nixpacks', () => {
    const artifacts = buildProjectArtifacts(pythonPlan, 'py-proj')
    expect(artifacts.buildPack).not.toBe('nixpacks')
    expect(artifacts.compose).not.toMatch(/nixpacks/i)
  })

  it('framework docker : le Dockerfile du dépôt fait foi', () => {
    const artifacts = buildProjectArtifacts(dockerPlan, 'dock-proj')
    expect(artifacts.buildPack).toBe('dockerfile')
    expect(artifacts.dockerfile).toBeNull()
    expect(artifacts.compose).toBe('')
  })

  it('propage les volumes persistants d’un plan Laravel (stockage)', () => {
    const plan: BuildPlan = {
      ...laravelMultiPlan,
      volumes: ['storage'],
    }
    const artifacts = buildProjectArtifacts(plan, 'laravel-proj')
    expect(artifacts.persistentVolumes).toContainEqual({
      name: 'eflex-storage',
      mountPath: '/app/storage',
    })
  })

  it('ne place jamais de secret dans les artefacts', () => {
    const artifacts = buildProjectArtifacts(pythonPlan, 'py-proj')
    expect(artifacts.compose).not.toMatch(/supersecret|API_KEY=/)
    expect(artifacts.files['Dockerfile'] ?? '').not.toMatch(/supersecret|API_KEY=/)
  })
})

describe('coolifyApplicationSettings', () => {
  it('ne change rien pour une application à la racine du dépôt', () => {
    const settings = coolifyApplicationSettings(pythonPlan)

    expect(settings.baseDirectory).toBe('/')
    expect(settings.baseDirectoryIsDefault).toBe(true)
    expect(settings.installCommand).toBe('pip install -r requirements.txt')
    expect(settings.buildCommand).toBeUndefined()
    expect(settings.startCommand).toBe('uvicorn main:app --host 0.0.0.0 --port 8000')
    expect(settings.publishDirectory).toBeUndefined()
    expect(settings.dockerfileLocation).toBeUndefined()
  })

  it('construit un monorepo pnpm depuis la racine et démarre dans l’application', () => {
    const settings = coolifyApplicationSettings(monorepoPlan)

    expect(settings.baseDirectory).toBe('/')
    // Installation à la racine : le lockfile et les paquets voisins sont visibles.
    expect(settings.installCommand).toBe('pnpm install --frozen-lockfile')
    // Filtre pnpm : construit le paquet et ses dépendances internes.
    expect(settings.buildCommand).toBe("pnpm --filter '@acme/web'... run 'build'")
    expect(settings.startCommand).toBe("cd 'apps/web' && pnpm exec next start")
  })

  it('filtre un monorepo Turborepo/pnpm avec dépendance interne depuis la racine', () => {
    const settings = coolifyApplicationSettings({
      version: 1,
      framework: 'nextjs',
      runtime: 'node@22',
      root: 'apps/web',
      repoRoot: '../..',
      workspace: { manager: 'pnpm', name: '@acme/web', buildScript: 'build' },
      install: 'pnpm install --frozen-lockfile',
      build: 'next build',
      start: 'next start',
      port: 3000,
    })

    expect(settings.baseDirectory).toBe('/')
    expect(settings.installCommand).toBe('pnpm install --frozen-lockfile')
    expect(settings.buildCommand).toBe("pnpm --filter '@acme/web'... run 'build'")
    expect(settings.startCommand).toBe("cd 'apps/web' && pnpm exec next start")
  })

  it('construit un monorepo Bun avec filtre et dépendances internes', () => {
    const settings = coolifyApplicationSettings({
      ...monorepoPlan,
      install: 'bun install --frozen-lockfile',
      workspace: { manager: 'bun', name: '@acme/web', buildScript: 'build' },
    })

    expect(settings.baseDirectory).toBe('/')
    expect(settings.installCommand).toBe('bun install --frozen-lockfile')
    expect(settings.buildCommand).toBe("bun --filter '@acme/web'... run 'build'")
    expect(settings.startCommand).toBe("cd 'apps/web' && bunx next start")
  })

  it('construit un monorepo pnpm Turborepo (dépendance interne) depuis la racine', () => {
    const settings = coolifyApplicationSettings({
      ...monorepoPlan,
      workspace: { manager: 'pnpm', name: '@acme/web', buildScript: 'build' },
    })

    expect(settings.baseDirectory).toBe('/')
    expect(settings.baseDirectoryIsDefault).toBe(true)
    expect(settings.installCommand).toBe('pnpm install --frozen-lockfile')
    expect(settings.buildCommand).toBe("pnpm --filter '@acme/web'... run 'build'")
    expect(settings.startCommand).toBe("cd 'apps/web' && pnpm exec next start")
  })

  it('construit un monorepo yarn/npm depuis la racine en ciblant le paquet du workspace', () => {
    for (const manager of ['yarn', 'npm'] as const) {
      const settings = coolifyApplicationSettings({
        ...monorepoPlan,
        install: manager === 'yarn' ? 'yarn install --frozen-lockfile' : 'npm ci',
        workspace: { manager, name: '@acme/web', buildScript: 'build' },
      })

      expect(settings.baseDirectory).toBe('/')
      expect(settings.installCommand).toBe(
        manager === 'yarn' ? 'yarn install --frozen-lockfile' : 'npm ci',
      )
      expect(settings.buildCommand).toBe(
        manager === 'yarn'
          ? "yarn workspace '@acme/web' run 'build'"
          : "npm run 'build' --workspace='@acme/web'",
      )
      expect(settings.startCommand).toBe("cd 'apps/web' && npx --no-install next start")
    }
  })

  it('publie la sortie statique relativement au dossier de travail', () => {
    const settings = coolifyApplicationSettings(monorepoStaticPlan)
    expect(settings.publishDirectory).toBe('/apps/site/dist')
  })

  it('normalise les commandes brutes d’un plan historique via le gestionnaire', () => {
    const standalone: BuildPlan = {
      ...monorepoPlan,
      packageManager: 'pnpm',
      workspace: undefined,
      repoRoot: undefined,
    }
    const settings = coolifyApplicationSettings(standalone)

    expect(settings.baseDirectory).toBe('/apps/web')
    expect(settings.baseDirectoryIsDefault).toBe(false)
    expect(settings.installCommand).toBe('pnpm install --frozen-lockfile')
    expect(settings.buildCommand).toBe('pnpm exec next build')
    expect(settings.startCommand).toBe('pnpm exec next start')
  })

  it('déploie un Dockerfile de sous-dossier depuis le dossier de l’application', () => {
    const settings = coolifyApplicationSettings({
      ...dockerPlan,
      root: 'apps/api',
      repoRoot: '../..',
      dockerfile: 'docker/Dockerfile',
    })

    expect(settings.baseDirectory).toBe('/apps/api')
    expect(settings.dockerfileLocation).toBe('/docker/Dockerfile')
  })

  it('conserve le Dockerfile à la racine du dépôt', () => {
    const settings = coolifyApplicationSettings({ ...dockerPlan, dockerfile: 'docker/Dockerfile' })
    expect(settings.baseDirectory).toBe('/')
    expect(settings.dockerfileLocation).toBe('/docker/Dockerfile')
  })

  it('n’active les volumes que sur demande explicite', () => {
    expect(persistentVolumesEnabled({})).toBe(false)
    expect(persistentVolumesEnabled({ EFLEX_PERSISTENT_VOLUMES: '0' })).toBe(false)
    expect(persistentVolumesEnabled({ EFLEX_PERSISTENT_VOLUMES: 'true' })).toBe(true)
    expect(persistentVolumesEnabled({ EFLEX_PERSISTENT_VOLUMES: '1' })).toBe(true)
  })
})


describe('sécurité des chemins de volumes (priorité 1, #6)', () => {
  it('rejette les chemins dangereux', () => {
    expect(isSafeMountPath('/')).toBe(false)
    expect(isSafeMountPath('/etc')).toBe(false)
    expect(isSafeMountPath('/etc/passwd')).toBe(false)
    expect(isSafeMountPath('/var')).toBe(false)
    expect(isSafeMountPath('/root')).toBe(false)
    expect(isSafeMountPath('/proc/self')).toBe(false)
    expect(isSafeMountPath('/sys')).toBe(false)
    expect(isSafeMountPath('/dev')).toBe(false)
    expect(isSafeMountPath('/var/run/docker.sock')).toBe(false)
    expect(isSafeMountPath('/app/../etc')).toBe(false)
    expect(isSafeMountPath('relative/path')).toBe(false)
    expect(isSafeMountPath('')).toBe(false)
  })
  it('accepte les chemins sûrs', () => {
    expect(isSafeMountPath('/app/storage')).toBe(true)
    expect(isSafeMountPath('/app/data')).toBe(true)
    expect(isSafeMountPath('/data')).toBe(true)
  })
  it('filtre les volumes non sûrs et déduplique', () => {
    const { safe, rejected } = safePersistentVolumes([
      { name: 'a', mountPath: '/app/storage' },
      { name: 'b', mountPath: '/etc' },
      { name: 'c', mountPath: '/app/storage' },
    ])
    expect(safe).toHaveLength(1)
    expect(safe[0].mountPath).toBe('/app/storage')
    expect(rejected).toEqual(['/etc'])
  })
})

describe('deploymentKind (EPRO-01 deployability)', () => {
  it('uses deployability as source of truth', async () => {
    const { buildProjectArtifacts, deploymentKind } = await import('./deploy-plan')
    const base = { version: 1 as const, runtime: 'node@22', root: '', port: 3000 }
    const single = buildProjectArtifacts({ ...base, framework: 'nextjs', deployability: 'single-service-generated' } as unknown as import('@eflex/detector').BuildPlan, 'p', 'p.eflex.app')
    expect(deploymentKind({ ...base, framework: 'nextjs', deployability: 'single-service-generated' } as unknown as import('@eflex/detector').BuildPlan, single)).toBe('single')

    const composePlan = { ...base, framework: 'compose' as const, runtime: 'docker@1', port: 80, compose: { location: '/docker-compose.yml', services: ['web'] }, deployability: 'compose-provided' as const }
    const composeArtifacts = { services: [] as string[], persistentVolumes: [], postDeploy: [], repositoryCompose: { location: '/docker-compose.yml', services: ['web'] } }
    expect(deploymentKind(composePlan as unknown as import('@eflex/detector').BuildPlan, composeArtifacts as unknown as ReturnType<typeof buildProjectArtifacts>)).toBe('compose')

    const laravel = { ...base, framework: 'laravel' as const, runtime: 'php@8.3', port: 8000, deployability: 'single-service-generated' as const }
    const laravelArtifacts = { services: ['app'], persistentVolumes: [], postDeploy: [], repositoryCompose: null }
    expect(deploymentKind(laravel as unknown as import('@eflex/detector').BuildPlan, laravelArtifacts as unknown as ReturnType<typeof buildProjectArtifacts>)).toBe('single')
  })

  it('falls back to legacy heuristic when deployability is missing', async () => {
    const { deploymentKind } = await import('./deploy-plan')
    const legacyMulti = { version: 1, framework: 'laravel', runtime: 'php@8.3', root: '', port: 9000, services: { app: { command: 'php-fpm' }, web: { command: 'nginx', port: 80 } } } as unknown as import('@eflex/detector').BuildPlan
    const artifacts = { services: ['app', 'web'], persistentVolumes: [], postDeploy: [], repositoryCompose: null }
    expect(deploymentKind(legacyMulti, artifacts as unknown as ReturnType<typeof buildProjectArtifacts>)).toBe('multiple-without-compose')
  })
})

describe('support matrix (EPRO-02 smoke)', () => {
  it('maps representative plans to expected deploy decision', async () => {
    const { buildProjectArtifacts, deploymentKind, effectiveBuildPack } = await import('./deploy-plan')
    const base = { version: 1 as const, root: '', port: 3000, runtime: 'node@22' }
    const cases = [
      { plan: { ...base, framework: 'nextjs', deployability: 'single-service-generated' }, kind: 'single', pack: 'nixpacks' },
      { plan: { ...base, framework: 'nuxt', deployability: 'single-service-generated' }, kind: 'single', pack: 'nixpacks' },
      { plan: { ...base, framework: 'python', runtime: 'python@3.12', port: 8000, deployability: 'single-service-generated' }, kind: 'single', pack: 'nixpacks' },
      { plan: { ...base, framework: 'go', runtime: 'go@1.22', port: 8080, deployability: 'single-service-generated' }, kind: 'single', pack: 'nixpacks' },
      { plan: { ...base, framework: 'static', runtime: 'static@1', port: 80, deployability: 'single-service-generated' }, kind: 'single', pack: 'nixpacks' },
      { plan: { ...base, framework: 'docker', runtime: 'docker@1', deployability: 'dockerfile-provided' }, kind: 'single', pack: 'dockerfile' },
      { plan: { ...base, framework: 'compose', runtime: 'docker@1', port: 80, compose: { location: '/docker-compose.yml', services: ['web'] }, deployability: 'compose-provided' }, kind: 'compose', pack: 'dockercompose' },
      { plan: { ...base, framework: 'laravel', runtime: 'php@8.3', port: 8000, deployability: 'single-service-generated' }, kind: 'single', pack: 'nixpacks' },
    ] as const
    for (const c of cases) {
      const artifacts = c.kind === 'compose'
        ? ({ services: [] as string[], persistentVolumes: [], postDeploy: [], repositoryCompose: { location: '/docker-compose.yml', services: ['web'] } } as unknown as ReturnType<typeof buildProjectArtifacts>)
        : buildProjectArtifacts(c.plan as unknown as import('@eflex/detector').BuildPlan, 'proj', 'proj.eflex.app')
      expect(deploymentKind(c.plan as unknown as import('@eflex/detector').BuildPlan, artifacts)).toBe(c.kind)
      expect(effectiveBuildPack(c.plan as unknown as import('@eflex/detector').BuildPlan)).toBe(c.pack)
    }
  })
})
describe('normalizeJsCommand', () => {
  const npmPlan = { packageManager: 'npm', port: 3000 } as BuildPlan
  const pnpmPlan = { packageManager: 'pnpm', port: 3000 } as BuildPlan

  it('préfixe un binaire brut pour qu’il se résolve hors contexte npm', () => {
    expect(normalizeJsCommand(npmPlan, 'next build')).toBe('npx --no-install next build')
    expect(normalizeJsCommand(pnpmPlan, 'next build')).toBe('pnpm exec next build')
    expect(
      normalizeJsCommand({ packageManager: 'bun', port: 3000 } as BuildPlan, 'next build'),
    ).toBe('bunx next build')
  })

  it('aligne le port explicite de `next start` sur celui du plan', () => {
    expect(normalizeJsCommand(npmPlan, 'next start -p 30000')).toBe(
      'npx --no-install next start -p 3000',
    )
    expect(normalizeJsCommand(npmPlan, 'npm run start')).toBe('npm run start')
    expect(normalizeJsCommand(npmPlan, 'next start --port=3001')).toBe(
      'npx --no-install next start -p 3000',
    )
  })

  it('traverse le préfixe `cd` des sous-dossiers', () => {
    expect(normalizeJsCommand(pnpmPlan, "cd 'apps/web' && next start")).toBe(
      "cd 'apps/web' && pnpm exec next start",
    )
    expect(normalizeJsCommand(pnpmPlan, "cd 'apps/web' && pnpm exec next start")).toBe(
      "cd 'apps/web' && pnpm exec next start",
    )
  })

  it('laisse intactes les commandes déjà exécutables et les autres runtimes', () => {
    expect(normalizeJsCommand(npmPlan, 'npm run build')).toBe('npm run build')
    expect(normalizeJsCommand(npmPlan, 'npx --no-install next build')).toBe(
      'npx --no-install next build',
    )
    expect(normalizeJsCommand(npmPlan, 'node server.js')).toBe('node server.js')
    expect(normalizeJsCommand(npmPlan, 'node dist/main.js')).toBe('node dist/main.js')
    // Sans gestionnaire JS connu : pas de réécriture (plan Python, plan Go…).
    expect(normalizeJsCommand(pythonPlan, 'uvicorn main:app --host 0.0.0.0 --port 8000')).toBe(
      'uvicorn main:app --host 0.0.0.0 --port 8000',
    )
    expect(normalizeJsCommand({ port: 80 } as BuildPlan, 'next build')).toBe('next build')
  })
})

describe('nixpacksRuntimeVariable', () => {
  it('mappe le runtime du plan vers la variable Nixpacks', () => {
    expect(nixpacksRuntimeVariable('node@22')).toEqual({
      key: 'NIXPACKS_NODE_VERSION',
      value: '22',
    })
    expect(nixpacksRuntimeVariable('python@3.12')).toEqual({
      key: 'NIXPACKS_PYTHON_VERSION',
      value: '3.12',
    })
    expect(nixpacksRuntimeVariable('php@8.3')).toEqual({
      key: 'NIXPACKS_PHP_VERSION',
      value: '8.3',
    })
    expect(nixpacksRuntimeVariable('static@1')).toBeNull()
    expect(nixpacksRuntimeVariable('node')).toBeNull()
  })
})

describe('publishDirectoryForPlan', () => {
  it('publie /dist pour un site statique avec build, la racine sinon', () => {
    expect(
      publishDirectoryForPlan({ ...pythonPlan, framework: 'static', build: 'npm run build' }),
    ).toBe('/dist')
    expect(publishDirectoryForPlan({ ...pythonPlan, framework: 'static', build: undefined })).toBe(
      '/',
    )
    expect(publishDirectoryForPlan(pythonPlan)).toBeUndefined()
  })

  it('respecte le publish personnalisé (ex. docs VitePress) et eflex-config statique', () => {
    expect(
      publishDirectoryForPlan({
        ...pythonPlan,
        framework: 'static',
        build: 'pnpm run docs:build',
        publish: 'docs/.vitepress/dist',
      }),
    ).toBe('/docs/.vitepress/dist')
    expect(
      publishDirectoryForPlan({
        ...pythonPlan,
        framework: 'eflex-config',
        runtime: 'static@1',
        build: 'pnpm run docs:build',
        publish: 'docs/.vitepress/dist',
      }),
    ).toBe('/docs/.vitepress/dist')
  })
})

describe('buildApplicationLabels', () => {
  it('génère les labels Traefik du Traefik existant', () => {
    const labels = buildApplicationLabels('demo', 'https://demo.example.com/', 3000)

    expect(labels).toContain('traefik.enable=true')
    expect(labels).toContain('traefik.docker.network=proxy')
    expect(labels).toContain('traefik.http.routers.demo-app.rule=Host(`demo.example.com`)')
    expect(labels).toContain('traefik.http.routers.demo-app.entrypoints=websecure')
    expect(labels).toContain('traefik.http.services.demo-app.loadbalancer.server.port=3000')
  })

  it('normalise le domaine', () => {
    expect(normalizeHost('https://demo.example.com/path')).toBe('demo.example.com')
    expect(normalizeHost(' demo.example.com ')).toBe('demo.example.com')
  })
})

describe('compose fourni par le dépôt', () => {
  it('expose le chemin compose et ne génère aucun Dockerfile ni volume Coolify', () => {
    const artifacts = buildProjectArtifacts(composePlan, 'api-proj')

    expect(artifacts.buildPack).toBe('dockercompose')
    expect(artifacts.compose).toBe('')
    expect(artifacts.dockerfile).toBeNull()
    expect(artifacts.services).toEqual(['app', 'web', 'queue'])
    expect(artifacts.repositoryCompose).toEqual({
      location: '/docker-compose.yml',
      repoPath: 'apps/api/docker-compose.yml',
      services: ['app', 'web', 'queue'],
      service: 'web',
    })
    expect(artifacts.persistentVolumes).toEqual([])
  })

  it('utilise le dossier de l’application pour base_directory', () => {
    const settings = coolifyApplicationSettings(composePlan)

    expect(settings.baseDirectory).toBe('/apps/api')
    expect(settings.dockerComposeLocation).toBe('/docker-compose.yml')
    expect(settings.dockerfileLocation).toBeUndefined()
    expect(settings.installCommand).toBeUndefined()
    expect(settings.buildCommand).toBeUndefined()
    expect(settings.startCommand).toBeUndefined()
  })

  it('normalise le chemin compose et refuse de sortir du dépôt', () => {
    expect(repositoryCompose({ ...composePlan, compose: { ...composePlan.compose!, location: '../../etc/passwd' } })).toBeNull()
    expect(
      repositoryCompose({
        ...composePlan,
        root: '',
        compose: { location: 'docker/compose.yaml', services: ['app'] },
      }),
    ).toEqual({
      location: '/docker/compose.yaml',
      repoPath: 'docker/compose.yaml',
      services: ['app'],
    })
  })

  it('attache les domaines au service public, jamais à un service absent', () => {
    expect(composeDomains(['demo.example.com', 'https://custom.example.com/'], 'web')).toEqual([
      {
        name: 'web',
        domain: 'https://demo.example.com,https://custom.example.com',
      },
    ])
    expect(composeDomains(['demo.example.com'], undefined)).toEqual([])
  })

  it('aiguille compose, mono-service et refus multi-services', () => {
    const composeArtifacts = buildProjectArtifacts(composePlan, 'api-proj')
    expect(deploymentKind(composePlan, composeArtifacts)).toBe('compose')

    const pythonArtifacts = buildProjectArtifacts(pythonPlan, 'py-proj')
    expect(deploymentKind(pythonPlan, pythonArtifacts)).toBe('single')

    const laravelArtifacts = buildProjectArtifacts(laravelMultiPlan, 'laravel-proj')
    expect(laravelArtifacts.services.length).toBeGreaterThan(1)
    expect(deploymentKind(laravelMultiPlan, laravelArtifacts)).toBe('multiple-without-compose')

    const invalidCompose: BuildPlan = { ...composePlan, compose: undefined }
    const invalidArtifacts = buildProjectArtifacts(invalidCompose, 'api-proj')
    expect(deploymentKind(invalidCompose, invalidArtifacts)).toBe('invalid-compose')
  })
})

describe('nixpacksRuntimeVariables', () => {
  it('ajoute la version de Bun quand elle est connue', () => {
    expect(
      nixpacksRuntimeVariables({ runtime: 'node@22', packageManager: 'bun', packageManagerVersion: '1.3.0' }),
    ).toEqual([
      { key: 'NIXPACKS_NODE_VERSION', value: '22' },
      { key: 'NIXPACKS_BUN_VERSION', value: '1.3.0' },
    ])
  })
})

describe('resolveDefaultBuildPack', () => {
  it('vaut nixpacks par défaut', () => {
    const previous = process.env.EFLEX_BUILD_PACK
    delete process.env.EFLEX_BUILD_PACK
    try {
      expect(resolveDefaultBuildPack()).toBe('nixpacks')
    } finally {
      if (previous === undefined) delete process.env.EFLEX_BUILD_PACK
      else process.env.EFLEX_BUILD_PACK = previous
    }
  })

  it('bascule sur railpack quand EFLEX_BUILD_PACK=railpack', () => {
    const previous = process.env.EFLEX_BUILD_PACK
    process.env.EFLEX_BUILD_PACK = 'railpack'
    try {
      expect(resolveDefaultBuildPack()).toBe('railpack')
      expect(effectiveBuildPack(pythonPlan)).toBe('railpack')
    } finally {
      if (previous === undefined) delete process.env.EFLEX_BUILD_PACK
      else process.env.EFLEX_BUILD_PACK = previous
    }
  })

  it('garde nixpacks sur valeur inconnue', () => {
    const previous = process.env.EFLEX_BUILD_PACK
    process.env.EFLEX_BUILD_PACK = 'chépa'
    try {
      expect(resolveDefaultBuildPack()).toBe('nixpacks')
    } finally {
      if (previous === undefined) delete process.env.EFLEX_BUILD_PACK
      else process.env.EFLEX_BUILD_PACK = previous
    }
  })
})
