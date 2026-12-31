'use client'

import { nextFromLocation, withNext } from '@/lib/safe-next'
import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'

import { AuthDivider, AuthLayout } from '@/components/auth/auth-layout'
import { FormAlert } from '@/components/auth/form-alert'
import { EmailCodeForm } from '@/components/auth/email-code-form'
import { OAuthButton } from '@/components/auth/oauth-buttons'
import { PassphraseField, PassphraseGuidance } from '@/components/auth/passphrase-field'
import { useAuthConfig, useOAuthError } from '@/components/auth/use-auth-config'
import { useValidatedField } from '@/components/auth/use-validated-field'
import { CAPTCHA_ENABLED, Turnstile, captchaHeaders } from '@/components/auth/turnstile'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { authErrorMessage, signUp } from '@/lib/auth-client'
import {
  validateEmail,
  validateName,
  validatePassphrase,
  validatePassphraseConfirmation,
} from '@/lib/auth-validation'

function focusFirst(
  errors: (string | null)[],
  refs: React.RefObject<HTMLInputElement | null>[],
) {
  const index = errors.findIndex(Boolean)
  if (index >= 0) refs[index]?.current?.focus()
}

export default function RegisterPage() {
  const router = useRouter()
  const { config, failed: configFailed } = useAuthConfig()
  const oauthError = useOAuthError()

  const name = useValidatedField('', validateName)
  const email = useValidatedField('', validateEmail)
  const passphrase = useValidatedField('', validatePassphrase)
  const confirmation = useValidatedField('', (value) =>
    validatePassphraseConfirmation(passphrase.value, value),
  )

  const [formError, setFormError] = useState('')
  const [loading, setLoading] = useState(false)
  const [captchaToken, setCaptchaToken] = useState<string | null>(null)

  const [mode, setMode] = useState<'code' | 'password'>('code')
  const [codeStep, setCodeStep] = useState<'email' | 'code'>('email')

  const nameRef = useRef<HTMLInputElement>(null)
  const emailRef = useRef<HTMLInputElement>(null)
  const passphraseRef = useRef<HTMLInputElement>(null)
  const confirmationRef = useRef<HTMLInputElement>(null)
  const alertRef = useRef<HTMLDivElement>(null)
  const submittingRef = useRef(false)

  useEffect(() => {
    if (oauthError) setFormError(oauthError)
  }, [oauthError])

  const focusAlert = () => {
    requestAnimationFrame(() => alertRef.current?.focus())
  }

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault()
    if (submittingRef.current) return
    setFormError('')

    const errors = [
      name.showError(),
      email.showError(),
      passphrase.showError(),
      confirmation.showError(),
    ]
    if (errors.some(Boolean)) {
      focusFirst(errors, [nameRef, emailRef, passphraseRef, confirmationRef])
      return
    }

    if (CAPTCHA_ENABLED && !captchaToken) {
      setFormError('Complétez la vérification anti-robot avant de continuer.')
      focusAlert()
      return
    }

    submittingRef.current = true
    setLoading(true)
    try {
      const { data, error: authError } = await signUp.email(
        {
          name: name.value.trim(),
          email: email.value.trim(),
          password: passphrase.value,
        },
        captchaHeaders(captchaToken),
      )

      if (authError) {
        setFormError(authErrorMessage(authError, 'Impossible de créer le compte. Réessayez dans un instant.'))
        focusAlert()
        return
      }

      // Avec la vérification d'e-mail active, Better Auth ne crée pas de
      // session (`token` nul) : on affiche l'étape de vérification. Sinon on
      // rejoint directement la destination demandée.
      const token = (data as { token?: string | null } | null)?.token
      const verificationRequired = token == null || config?.emailVerificationRequired === true
      if (verificationRequired) {
        const params = new URLSearchParams({ email: email.value.trim() })
        const next = new URLSearchParams(window.location.search).get('next')
        if (next) params.set('next', nextFromLocation())
        router.push(`/verify-email?${params.toString()}`)
        return
      }

      router.push(nextFromLocation())
      router.refresh()
    } catch {
      setFormError('Impossible de contacter le serveur. Vérifiez votre connexion et réessayez.')
      focusAlert()
    } finally {
      setLoading(false)
      submittingRef.current = false
    }
  }

  const configReady = config !== null || configFailed
  const codeEnabled = config?.emailCodeEnabled === true
  const showCode = codeEnabled && mode === 'code'
  const hasOAuth = Boolean(config?.githubEnabled || config?.googleEnabled)
  const enteringCode = showCode && codeStep === 'code'

  return (
    <AuthLayout
      title="Créer votre compte"
      description="Déployez votre premier projet en quelques minutes."
      footer={
        <>
          Déjà un compte ?{' '}
          <Link
            suppressHydrationWarning
            href={withNext('/login')}
            className="rounded-md font-medium text-primary underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
          >
            Se connecter
          </Link>
        </>
      }
    >
      <div className="rounded-2xl border border-border bg-card p-6 shadow-sm sm:p-8">
        {!configReady ? (
          <div aria-busy="true" aria-label="Chargement des méthodes d’inscription" className="space-y-3">
            <div className="h-12 animate-pulse rounded-xl bg-muted" />
            <div className="h-12 animate-pulse rounded-xl bg-muted" />
            <div className="h-10 animate-pulse rounded-xl bg-muted/70" />
          </div>
        ) : (
        <div className="space-y-5">
          {hasOAuth && !enteringCode && (
            <div className="space-y-3">
              {config?.githubEnabled && (
                <OAuthButton
                  provider="github"
                  primary
                  disabled={loading}
                  onError={(message) => {
                    setFormError(message)
                    focusAlert()
                  }}
                />
              )}
              {config?.googleEnabled && (
                <OAuthButton
                  provider="google"
                  primary={!config.githubEnabled}
                  disabled={loading}
                  onError={(message) => {
                    setFormError(message)
                    focusAlert()
                  }}
                />
              )}
              <AuthDivider label={showCode ? 'ou avec votre e-mail' : 'ou avec un mot de passe'} />
            </div>
          )}

          {formError && (
            <FormAlert ref={alertRef} id="register-error">
              {formError}
            </FormAlert>
          )}

          {showCode ? (
            <EmailCodeForm
              initialEmail={email.value}
              submitVariant={hasOAuth ? 'outline' : 'primary'}
              onStepChange={setCodeStep}
              onSuccess={() => {
                router.push(nextFromLocation())
                router.refresh()
              }}
              onUsePassword={(address) => {
                email.change(address)
                setMode('password')
                setFormError('')
                requestAnimationFrame(() => nameRef.current?.focus())
              }}
            />
          ) : (
            <>
              <form onSubmit={handleSubmit} className="space-y-4" noValidate>
                <Input
                  ref={nameRef}
                  id="name"
                  label="Nom"
                  autoComplete="name"
                  value={name.value}
                  onChange={(event) => name.change(event.target.value)}
                  onBlur={name.blur}
                  error={name.error ?? undefined}
                  disabled={loading}
                  required
                />

                <Input
                  ref={emailRef}
                  id="email"
                  label="Adresse e-mail"
                  type="email"
                  placeholder="vous@exemple.com"
                  autoComplete="email"
                  inputMode="email"
                  value={email.value}
                  onChange={(event) => email.change(event.target.value)}
                  onBlur={email.blur}
                  error={email.error ?? undefined}
                  disabled={loading}
                  required
                />

                <PassphraseField
                  ref={passphraseRef}
                  id="password"
                  label="Mot de passe"
                  autoComplete="new-password"
                  value={passphrase.value}
                  onChange={passphrase.change}
                  onBlur={passphrase.blur}
                  error={passphrase.error}
                  disabled={loading}
                  required
                />

                <PassphraseField
                  ref={confirmationRef}
                  id="confirm-password"
                  label="Confirmer le mot de passe"
                  autoComplete="new-password"
                  value={confirmation.value}
                  onChange={confirmation.change}
                  onBlur={confirmation.blur}
                  error={confirmation.error}
                  hint="Saisissez-le à nouveau, espaces compris."
                  disabled={loading}
                  required
                />

                <PassphraseGuidance />

                {CAPTCHA_ENABLED && <Turnstile onToken={setCaptchaToken} />}

                <Button type="submit" variant={hasOAuth ? 'outline' : 'primary'} size="lg" className="w-full" loading={loading}>
                  Créer mon compte
                </Button>
              </form>
              {codeEnabled && (
                <p className="text-center text-sm">
                  <button
                    type="button"
                    onClick={() => {
                      setMode('code')
                      setFormError('')
                    }}
                    className="inline-flex min-h-11 items-center rounded-md font-medium text-primary underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    Recevoir un code par e-mail
                  </button>
                </p>
              )}
            </>
          )}

          {/* Visible quelle que soit la méthode : GitHub, code ou mot de passe créent un compte. */}
          <p className="text-xs leading-relaxed text-muted-foreground">
            En créant un compte, vous reconnaissez avoir pris connaissance des{' '}
            <Link href="/conditions" className="rounded-md font-medium text-primary underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
              conditions d’utilisation
            </Link>{' '}
            et de la{' '}
            <Link href="/confidentialite" className="rounded-md font-medium text-primary underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
              politique de confidentialité
            </Link>
            .
          </p>
        </div>
        )}
      </div>
    </AuthLayout>
  )
}
