import { authMethods } from '@/lib/auth-methods'

export interface AuthConfig {
  emailEnabled: boolean
  emailVerificationRequired: boolean
  googleEnabled: boolean
  githubEnabled: boolean
  emailCodeEnabled: boolean
}

/** Méthodes réellement actives, sans aucun secret : même réponse pour `/api/auth/config` et le rendu serveur. */
export function publicAuthConfig(env: NodeJS.ProcessEnv = process.env): AuthConfig {
  const emailEnabled = Boolean(env.RESEND_API_KEY)
  const methods = authMethods(env)
  return {
    emailEnabled,
    emailVerificationRequired: emailEnabled,
    googleEnabled: methods.google,
    githubEnabled: methods.github,
    emailCodeEnabled: methods.emailCode,
  }
}
