import type { Metadata } from 'next'

import { AuthConfigProvider } from '@/components/auth/auth-config-provider'
import { publicAuthConfig } from '@/lib/auth-config'

// Lue à chaque requête : les clés OAuth et e-mail sont fournies au démarrage, pas à la construction.
export const dynamic = 'force-dynamic'

export const metadata: Metadata = {
  title: 'Mot de passe oublié',
  description: 'Recevez un lien pour réinitialiser le mot de passe de votre compte EFLEX.',
}

export default function ForgotPasswordLayout({ children }: { children: React.ReactNode }) {
  return <AuthConfigProvider config={publicAuthConfig()}>{children}</AuthConfigProvider>
}
