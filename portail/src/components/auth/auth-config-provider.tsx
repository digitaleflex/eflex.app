'use client'

import { createContext, type ReactNode } from 'react'

import type { AuthConfig } from '@/lib/auth-config'

export const AuthConfigContext = createContext<AuthConfig | null>(null)

/** Transmet la configuration lue par le serveur : le formulaire s'affiche du premier coup, sans blocs gris. */
export function AuthConfigProvider({ config, children }: { config: AuthConfig; children: ReactNode }) {
  return <AuthConfigContext.Provider value={config}>{children}</AuthConfigContext.Provider>
}
