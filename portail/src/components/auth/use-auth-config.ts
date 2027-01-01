'use client'

import { useContext, useEffect, useState } from 'react'

import { AuthConfigContext } from '@/components/auth/auth-config-provider'
import type { AuthConfig } from '@/lib/auth-config'
import { oauthErrorMessage } from '@/lib/auth-oauth'

/**
 * Configuration réelle de l'instance, lue une fois par page. `null` tant que la
 * réponse n'est pas arrivée ; `failed` distingue une indisponibilité réseau
 * d'un simple chargement. Le bouton Google n'apparaît que lorsque le serveur
 * confirme que le fournisseur est configuré.
 *
 * Sous `AuthConfigProvider`, la valeur vient du rendu serveur et aucune requête ne part.
 */
export function useAuthConfig(): { config: AuthConfig | null; failed: boolean } {
  const initial = useContext(AuthConfigContext)
  const [config, setConfig] = useState<AuthConfig | null>(initial)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    if (initial) return
    let active = true
    fetch('/api/auth/config', { cache: 'no-store' })
      .then(async (response) => {
        if (!response.ok) throw new Error('config')
        return (await response.json()) as Partial<AuthConfig>
      })
      .then((data) => {
        if (!active) return
        setConfig({
          emailEnabled: data.emailEnabled === true,
          emailVerificationRequired: data.emailVerificationRequired === true,
          googleEnabled: data.googleEnabled === true,
          githubEnabled: data.githubEnabled === true,
          emailCodeEnabled: data.emailCodeEnabled === true,
        })
      })
      .catch(() => {
        if (active) setFailed(true)
      })
    return () => {
      active = false
    }
  }, [initial])

  return { config, failed }
}

/** Message à afficher si le retour OAuth contient une erreur (annulation incluse). */
export function useOAuthError(): string | null {
  const [message, setMessage] = useState<string | null>(null)

  useEffect(() => {
    setMessage(oauthErrorMessage(new URLSearchParams(window.location.search)))
  }, [])

  return message
}
