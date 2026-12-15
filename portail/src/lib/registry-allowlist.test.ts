import { describe, expect, it } from 'vitest'
import { isValidDockerImageRef } from '@/lib/docker-image-ref'
import {
  buildAllowedRegistryHosts,
  MAX_REGISTRY_HOSTS,
  parseRegistryListInput,
} from '@/lib/registry-allowlist'

describe('buildAllowedRegistryHosts', () => {
  it('fusionne les défauts publics, l’environnement et le réglage en base', () => {
    const allowed = buildAllowedRegistryHosts(['registre-admin.example.com'], {
      EFLEX_ALLOWED_REGISTRIES: 'registre-env.example.com:5000',
    })
    expect(allowed.has('ghcr.io')).toBe(true)
    expect(allowed.has('registre-env.example.com')).toBe(true)
    expect(allowed.has('registre-admin.example.com')).toBe(true)
  })

  it('n’ouvre jamais un registre interne même s’il vient de la base', () => {
    const allowed = buildAllowedRegistryHosts(
      ['localhost', '127.0.0.1', 'registry:5000', 'zot.local', 'build.internal'],
      { EFLEX_ALLOWED_REGISTRIES: '10.0.0.5,registre.lan' },
    )
    for (const host of ['localhost', '127.0.0.1', 'registry', 'zot.local', 'build.internal', '10.0.0.5', 'registre.lan']) {
      expect(allowed.has(host), host).toBe(false)
    }
  })

  it('refuse une image d’un registre inconnu et accepte un registre administré', () => {
    const allowed = buildAllowedRegistryHosts(['registre-admin.example.com'], {})
    expect(isValidDockerImageRef('registre-inconnu.example.com/org/app:1', allowed)).toBe(false)
    expect(isValidDockerImageRef('registre-admin.example.com/org/app:1', allowed)).toBe(true)
    expect(isValidDockerImageRef('nginx:1.27', allowed)).toBe(true)
  })
})

describe('parseRegistryListInput', () => {
  it('normalise, ignore les lignes vides et dédoublonne', () => {
    expect(parseRegistryListInput([' Registry.Example.com:5000 ', '', 'registry.example.com'])).toEqual({
      ok: true,
      value: ['registry.example.com'],
    })
    expect(parseRegistryListInput([])).toEqual({ ok: true, value: [] })
  })

  it('refuse une entrée interne avec un message actionnable', () => {
    const result = parseRegistryListInput(['localhost:5000'])
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.error).toContain('localhost')
  })

  it('refuse les types invalides et les listes trop longues', () => {
    expect(parseRegistryListInput('ghcr.io')).toMatchObject({ ok: false })
    expect(parseRegistryListInput([42])).toMatchObject({ ok: false })
    const tooMany = Array.from({ length: MAX_REGISTRY_HOSTS + 1 }, (_, index) => `registre${index}.example.com`)
    expect(parseRegistryListInput(tooMany)).toMatchObject({ ok: false })
  })
})
