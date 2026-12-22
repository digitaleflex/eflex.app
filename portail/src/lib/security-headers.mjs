/**
 * En-têtes de sécurité HTTP du portail, consommés par `next.config.mjs`.
 *
 * Module volontairement en `.mjs` (et non `.ts`) : `next.config.mjs` est chargé
 * par Node avant la compilation Next, il ne peut donc pas importer un module
 * TypeScript. La fonction est pure et testée par `security-headers.test.ts`.
 *
 * Choix de la CSP : elle est servie en **Report-Only**
 * (`Content-Security-Policy-Report-Only`). Une CSP appliquée d'emblée casse
 * facilement des scripts tiers (Turnstile, widget Kkiapay) ou les scripts
 * inline de Next ; en Report-Only le navigateur signale les violations (console
 * + `report-uri` vers `/api/csp-report`) sans rien bloquer. Pour passer en
 * application réelle : définir `CSP_ENFORCE=1` au build et au lancement (voir
 * `cspEnforced()`), après 7 jours sans violation légitime. Procédure complète
 * (ajout de source, validation, rollback) : `docs/operations/csp.md` (#344).
 *
 * Les domaines autorisés correspondent à ce qui est réellement chargé côté
 * client :
 *   - Cloudflare Turnstile : script, iframe et appels depuis
 *     https://challenges.cloudflare.com (`components/auth/turnstile.tsx`) ;
 *   - Kkiapay : script https://cdn.kkiapay.me/k.js et widget (iframe + appels
 *     API sur *.kkiapay.me) (`components/organization/billing-card.tsx`).
 * FedaPay n'est pas embarqué : le paiement se fait par redirection complète
 * vers son site, donc aucun domaine FedaPay n'est nécessaire dans la CSP.
 *
 * Les webhooks (Resend, GitHub, Kkiapay, FedaPay) et le SSE (`/api/events`,
 * journaux) sont appelés par des serveurs ou via `fetch`/`EventSource` same-
 * origin : ces en-têtes globaux sont sans effet fonctionnel sur eux, et la CSP
 * n'est pas appliquée aux réponses consommées par du code non-navigateur.
 */

/** Nom de l'en-tête CSP par défaut (signale sans bloquer). */
export const CONTENT_SECURITY_POLICY_HEADER = 'Content-Security-Policy-Report-Only'
/** En-tête appliqué (bloque) : activé par `CSP_ENFORCE=1` (audit S7, issue #172). */
export const CONTENT_SECURITY_POLICY_ENFORCED_HEADER = 'Content-Security-Policy'

/** Point de collecte des rapports CSP (même origine). Désactivable avec CSP_REPORT_URI=off. */
export const DEFAULT_CSP_REPORT_URI = '/api/csp-report'

/**
 * La CSP est évaluée au **démarrage de Next** (`headers()` de next.config) : `CSP_ENFORCE` doit donc être défini
 * à la construction de l'image et au lancement, puis le portail redéployé.
 * @param {Record<string, string | undefined>} [env]
 */
export function cspEnforced(env = process.env) {
  return env.CSP_ENFORCE === '1' || env.CSP_ENFORCE === 'true'
}

/**
 * URI de collecte des violations CSP. `CSP_REPORT_URI=off` désactive le rapport ;
 * toute autre valeur non vide remplace la destination par défaut.
 * @param {Record<string, string | undefined>} [env]
 */
export function cspReportUri(env = process.env) {
  const raw = env.CSP_REPORT_URI?.trim()
  if (raw?.toLowerCase() === 'off') return null
  if (raw) return raw
  return DEFAULT_CSP_REPORT_URI
}

/**
 * Directives CSP de base (sans `report-uri`/`report-to`, ajoutés par `buildContentSecurityPolicy`).
 * `'unsafe-inline'` est requis par les scripts inline de Next (bootstrap,
 * script de thème avant peinture) et les styles inline de Next/Tailwind.
 */
export const CONTENT_SECURITY_POLICY_DIRECTIVES = [
  "default-src 'self'",
  "base-uri 'self'",
  "object-src 'none'",
  "frame-ancestors 'none'",
  "form-action 'self'",
  "script-src 'self' 'unsafe-inline' https://challenges.cloudflare.com https://cdn.kkiapay.me",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https:",
  "font-src 'self' data:",
  "connect-src 'self' https://challenges.cloudflare.com https://*.kkiapay.me",
  "frame-src 'self' https://challenges.cloudflare.com https://*.kkiapay.me",
  "worker-src 'self' blob:",
  "manifest-src 'self'",
]

/** Nom du groupe de rapports CSP (Reporting API moderne). */
export const CSP_REPORTING_ENDPOINT = 'csp'

/**
 * En-tête `Reporting-Endpoints` pour le groupe CSP (Reporting API moderne).
 * Le navigateur l'utilise avec la directive `report-to`.
 * @param {string | null | undefined} reportUri
 */
export function reportingEndpointsHeader(reportUri = DEFAULT_CSP_REPORT_URI) {
  if (!reportUri) return null
  const value = String(reportUri).replace(/["\\]/g, '')
  return `${CSP_REPORTING_ENDPOINT}="${value}"`
}

/**
 * Construit la politique CSP. Ajoute `report-uri` (legacy) et `report-to`
 * (Reporting API) quand une destination est fournie (conservé en enforce, #344).
 * @param {{ reportUri?: string | null }} [options]
 */
export function buildContentSecurityPolicy({ reportUri = DEFAULT_CSP_REPORT_URI } = {}) {
  const directives = [...CONTENT_SECURITY_POLICY_DIRECTIVES]
  if (reportUri) {
    directives.push(`report-to ${CSP_REPORTING_ENDPOINT}`)
    directives.push(`report-uri ${reportUri}`)
  }
  return directives.join('; ')
}

/**
 * Politique CSP par défaut (Report-Only), avec collecte vers `/api/csp-report`.
 */
export const CONTENT_SECURITY_POLICY = buildContentSecurityPolicy()

/**
 * Construit la liste des en-têtes de sécurité.
 *
 * @param {{ production?: boolean, enforce?: boolean, reportUri?: string | null }} [options]
 * @returns {{ key: string, value: string }[]}
 */
export function securityHeaders({
  production = process.env.NODE_ENV === 'production',
  enforce = cspEnforced(),
  reportUri = cspReportUri(),
} = {}) {
  /** @type {{ key: string, value: string }[]} */
  const headers = []

  // HSTS uniquement en production : en développement (http://localhost) il
  // n'aurait aucun sens et pourrait épingler un hôte local. Les navigateurs
  // ignorent de toute façon HSTS reçu en HTTP.
  if (production) {
    headers.push({
      key: 'Strict-Transport-Security',
      value: 'max-age=63072000; includeSubDomains; preload',
    })
  }

  headers.push(
    { key: 'X-Content-Type-Options', value: 'nosniff' },
    { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
    // Redondant avec `frame-ancestors 'none'` mais conservé pour les
    // navigateurs qui ne gèrent pas encore CSP niveau frame.
    { key: 'X-Frame-Options', value: 'DENY' },
    // Aucun besoin caméra/micro/géolocalisation ; `payment=(self)` laisse le
    // widget Kkiapay utiliser l'API Payment Request depuis notre origine.
    {
      key: 'Permissions-Policy',
      value: 'camera=(), microphone=(), geolocation=(), payment=(self)',
    },
    { key: 'Cross-Origin-Opener-Policy', value: 'same-origin' },
  )

  const reporting = reportingEndpointsHeader(reportUri)
  if (reporting) {
    headers.push({ key: 'Reporting-Endpoints', value: reporting })
  }

  headers.push({
    key: enforce ? CONTENT_SECURITY_POLICY_ENFORCED_HEADER : CONTENT_SECURITY_POLICY_HEADER,
    value: buildContentSecurityPolicy({ reportUri }),
  })

  return headers
}

/**
 * Configuration `headers()` de Next.js : un seul bloc pour toutes les routes
 * (`/(.*)` couvre aussi les webhooks avec slash final et les flux SSE).
 *
 * @param {{ production?: boolean }} [options]
 * @returns {{ source: string, headers: { key: string, value: string }[] }[]}
 */
export function securityHeadersConfig(options = {}) {
  return [{ source: '/(.*)', headers: securityHeaders(options) }]
}
