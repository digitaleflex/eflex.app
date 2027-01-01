import type { Metadata } from 'next'

import { AuthConfigProvider } from '@/components/auth/auth-config-provider'
import { publicAuthConfig } from '@/lib/auth-config'

// Lue à chaque requête : les clés OAuth et e-mail sont fournies au démarrage, pas à la construction.
export const dynamic = 'force-dynamic'

export const metadata: Metadata = {
  title: 'Vérification de l’e-mail',
  description: 'Vérifiez votre adresse e-mail pour activer votre compte EFLEX.',
}

export default function VerifyEmailLayout({ children }: { children: React.ReactNode }) {
  return <AuthConfigProvider config={publicAuthConfig()}>{children}</AuthConfigProvider>
}
