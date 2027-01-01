import type { Metadata } from 'next'

import { AuthConfigProvider } from '@/components/auth/auth-config-provider'
import { publicAuthConfig } from '@/lib/auth-config'

// Lue à chaque requête : les clés OAuth et e-mail sont fournies au démarrage, pas à la construction.
export const dynamic = 'force-dynamic'

export const metadata: Metadata = {
  title: 'Connexion',
  description: 'Connectez-vous à votre espace EFLEX pour gérer vos projets et déploiements.',
}

export default function LoginLayout({ children }: { children: React.ReactNode }) {
  return <AuthConfigProvider config={publicAuthConfig()}>{children}</AuthConfigProvider>
}
