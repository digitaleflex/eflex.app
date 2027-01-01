import { describe, expect, it } from 'vitest'

import { publicAuthConfig } from '@/lib/auth-config'

const env = (values: Record<string, string>) => values as unknown as NodeJS.ProcessEnv

describe('publicAuthConfig', () => {
  it('sans identifiants, aucune méthode optionnelle n’est annoncée', () => {
    expect(publicAuthConfig(env({}))).toEqual({
      emailEnabled: false,
      emailVerificationRequired: false,
      googleEnabled: false,
      githubEnabled: false,
      emailCodeEnabled: false,
    })
  })

  it('n’expose que des booléens, jamais un secret', () => {
    const config = publicAuthConfig(
      env({ RESEND_API_KEY: 'cle', GITHUB_CLIENT_ID: 'id', GITHUB_CLIENT_SECRET: 'secret' }),
    )
    expect(config).toMatchObject({ emailCodeEnabled: true, githubEnabled: true, googleEnabled: false })
    expect(Object.values(config).every((value) => typeof value === 'boolean')).toBe(true)
  })
})
