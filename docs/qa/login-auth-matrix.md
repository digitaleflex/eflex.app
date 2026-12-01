# Matrice QA — Connexion (authentification EFLEX)

> **Issue** : [#287](https://github.com/digitaleflex/eflex.app/issues/287)  
> **Objectif** : vérifier manuellement le parcours de connexion selon les configurations d'authentification réelles du portail.  
> **Portée** : page `/login`, flux d'authentification associés (OAuth, code e-mail, mot de passe, passkey, 2FA, captcha, indisponibilité de config).  
> **Nature** : document factuel de vérification. Les colonnes « Résultat observé » et « Statut » sont à remplir lors de l'exécution.

## Comment utiliser cette matrice

- Exécuter chaque cas dans un environnement contrôlé (local/staging) avec la configuration indiquée.
- Remplir **Résultat observé** avec ce qui a été constaté (captures ou logs si utile).
- Renseigner **Statut** : `OK` (attendu observé), `KO` (écart), `N/A` (cas non applicable à l'environnement testé), `BLOQUÉ` (précondition impossible).
- Ne pas cocher `OK` sans avoir observé le résultat attendu complet.
- Les cas de sécurité marqués **Garde-fou** sont prioritaires.

## Références code (source de vérité)

| Sujet | Référence |
|---|---|
| Page de connexion | `portail/src/app/login/page.tsx` |
| Configuration auth serveur | `portail/src/lib/auth.ts` |
| Méthodes exposées au client | `portail/src/lib/auth-methods.ts`, `portail/src/app/api/auth/config/route.ts` |
| Client auth / messages d'erreur | `portail/src/lib/auth-client.ts` |
| Formulaire code e-mail | `portail/src/components/auth/email-code-form.tsx` |
| Boutons OAuth | `portail/src/components/auth/oauth-buttons.tsx` |
| Erreurs/retours OAuth | `portail/src/lib/auth-oauth.ts` |
| Captcha Turnstile | `portail/src/components/auth/turnstile.tsx` |
| Réglages sécurité (2FA/passkey/comptes liés) | `portail/src/components/settings/security-settings.tsx` |
| Garde 2FA + email OTP | `portail/src/lib/auth.ts` (hook `before`, `/sign-in/email-otp`) |
| Test garde 2FA + email OTP | `portail/src/lib/auth-email-code.test.ts` |

## Configuration et comportements factuels

| Élément | Comportement observé dans le code |
|---|---|
| `GET /api/auth/config` | Retourne `emailEnabled`, `emailVerificationRequired`, `googleEnabled`, `githubEnabled`, `emailCodeEnabled`, `multiApp`. `Cache-Control: no-store`. |
| Google activé | `GOOGLE_CLIENT_ID` + `GOOGLE_CLIENT_SECRET` présents. |
| GitHub activé | Paire `GITHUB_CLIENT_ID/SECRET` ou, à défaut, `GITHUB_APP_CLIENT_ID/SECRET`. Callback GitHub à déclarer : `<BETTER_AUTH_URL>/api/auth/callback/github`. |
| Code e-mail activé | `RESEND_API_KEY` présent (`emailCodeEnabled`). Envoi via `emailOTP` Better Auth, code 6 chiffres, 10 min, 5 tentatives, OTP haché. |
| Vérification e-mail exigée | Seulement si `RESEND_API_KEY` est présente (`requireEmailVerification`, `sendOnSignUp`, `sendOnSignIn`). |
| Captcha Turnstile | Actif seulement si `TURNSTILE_SECRET_KEY` **et** `NEXT_PUBLIC_TURNSTILE_SITE_KEY` sont définies. Côté client `CAPTCHA_ENABLED` dépend de la clé publique. Endpoints protégés côté serveur : `/sign-in/email`, `/sign-up/email`, `/request-password-reset`, `/email-otp/send-verification-otp`. |
| Passkey | Plugin `@better-auth/passkey` actif ; connexion proposée si `window.PublicKeyCredential` existe. `rpID/origin` dérivés de `BETTER_AUTH_URL`. |
| 2FA TOTP | Plugin `twoFactor` (issuer `EFLEX`). `twoFactorPage: '/login?two-factor=1'`. Connexion email+mot de passe peut renvoyer `twoFactorRedirect`. |
| Codes de secours | Vérification via `authClient.twoFactor.verifyBackupCode`. |
| Garde-fou 2FA + email OTP | `POST /sign-in/email-otp` refusé avec `TWO_FACTOR_REQUIRES_PASSWORD` si le compte a `twoFactorEnabled`. |
| Liaison comptes | `accountLinking.enabled`, `trustedProviders: ['google']`. GitHub volontairement non trusted provider. |
| Dernière méthode | Plugin `lastLoginMethod` (cookie). Badge « Dernière utilisée » affiché sur Google/GitHub/passkey. |
| Config indisponible | `useAuthConfig` met `failed=true` sur erreur fetch ; la page reste utilisable en mode mot de passe (pas d'OAuth/code issus de la config). |

## Matrice de vérification

Légende statut : `OK` | `KO` | `N/A` | `BLOQUÉ`.

### A. Chargement et disponibilité de la configuration

| ID | Cas | Préconditions | Étapes | Résultat attendu | Résultat observé | Statut | Notes |
|---|---|---|---|---|---|---|---|
| A-01 | Chargement config | `/api/auth/config` répond normalement. | Ouvrir `/login`. | Un état de chargement est visible (`aria-busy`, squelettes), puis les méthodes disponibles s'affichent sans erreur. |  |  |  |
| A-02 | Config indisponible (réseau/500) | Forcer l'échec de `GET /api/auth/config` (réseau coupé, proxy, 500). | Ouvrir `/login`. | La page n'affiche pas d'état bloqué infini ; le formulaire mot de passe reste accessible. Les boutons OAuth/code basés sur config ne doivent pas apparaître comme actifs. La passkey peut rester visible si le navigateur supporte WebAuthn. |  |  | Garde-fou UX. `configReady` devient vrai via `failed`. |
| A-03 | Aucune méthode sans mot de passe | `googleEnabled=false`, `githubEnabled=false`, `emailCodeEnabled=false`. | Ouvrir `/login`. | Le formulaire adresse e-mail + mot de passe est affiché par défaut. Pas de section « Recevoir un code par e-mail ». Pas de boutons Google/GitHub. |  |  |  |
| A-04 | Code e-mail activé | `RESEND_API_KEY` présente, `emailCodeEnabled=true`. | Ouvrir `/login`. | Le mode par défaut est le code e-mail (`EmailCodeForm`). Lien « Utiliser un mot de passe » visible. |  |  |  |

### B. Mot de passe

| ID | Cas | Préconditions | Étapes | Résultat attendu | Résultat observé | Statut | Notes |
|---|---|---|---|---|---|---|---|
| B-01 | Connexion valide | Compte avec mot de passe, e-mail vérifié si requis, sans 2FA. | Saisir e-mail/mot de passe valides. Soumettre. | Connexion réussie, redirection vers `next` sûr ou destination par défaut, session rafraîchie. |  |  |  |
| B-02 | Identifiants invalides | Compte existant ou non. | Saisir un mauvais mot de passe. | Message d'erreur français générique (`Adresse e-mail ou phrase secrète incorrecte.` ou fallback). Pas de fuite d'information sensible. Focus/alerte accessible. |  |  |  |
| B-03 | E-mail non vérifié | `RESEND_API_KEY` présente, compte non vérifié. | Se connecter avec mot de passe correct. | Erreur `EMAIL_NOT_VERIFIED` traduite. Lien « Renvoyer l’e-mail de vérification » visible, pointant vers `/verify-email` avec `email` et `next` conservé. |  |  |  |
| B-04 | Validation formulaire | Aucun. | Soumettre avec champs vides/invalides. | Erreurs de champ affichées, focus sur le premier champ invalide, aucune requête inutile. |  |  |  |
| B-05 | Compte OAuth sans mot de passe | Compte créé via Google/GitHub, pas de mot de passe local. | Tenter connexion email+mot de passe. | Erreur explicite traduite : compte sans mot de passe (connexion Google ou GitHub). |  |  | Code `CREDENTIAL_ACCOUNT_NOT_FOUND`. |
| B-06 | Redirection `next` sûre | Lien `/login?next=/dashboard/...`. | Se connecter avec succès. | Redirection vers `next` interne validé. |  |  | `nextFromLocation`/`safeNext`. |
| B-07 | Redirection `next` non sûre | Lien `/login?next=https://evil.example`. | Se connecter avec succès. | Pas de redirection ouverte ; fallback vers destination sûre. |  |  | Garde-fou sécurité. |

### C. Code par e-mail (email OTP)

| ID | Cas | Préconditions | Étapes | Résultat attendu | Résultat observé | Statut | Notes |
|---|---|---|---|---|---|---|---|
| C-01 | Envoi code | `emailCodeEnabled=true`, e-mail valide. | Saisir e-mail, cliquer « Recevoir un code ». | Requête `sendVerificationOtp` type `sign-in`. Passage à l'étape code, message indiquant le destinataire et expiration 10 min. Délai de renvoi 60 s côté UI. |  |  |  |
| C-02 | Code valide - compte existant | Compte existant, sans 2FA. | Recevoir code, saisir les 6 chiffres. | Connexion réussie, redirection normale. |  |  | Auto-submit possible au 6e chiffre. |
| C-03 | Code valide - premier login | Aucun compte existant pour l'adresse. | Recevoir code, valider. | Compte créé, e-mail vérifié, nom tiré de l'adresse, organisation personnelle créée, session ouverte. |  |  | Comportement testé par `auth-email-code.test.ts`. |
| C-04 | Code invalide | Code envoyé. | Saisir un mauvais code à 6 chiffres. | Message d'erreur traduit, champ code vidé, focus remis sur le code. Le bon code reste utilisable si tentative non consommante côté serveur. |  |  |  |
| C-05 | Code expiré | Attendre expiration (> 10 min) ou simuler. | Saisir code expiré. | Erreur `OTP_EXPIRED` traduite, proposition de demander un nouveau code. |  |  |  |
| C-06 | Trop de tentatives | 5 essais invalides. | Tenter à nouveau. | Erreur `TOO_MANY_ATTEMPTS` traduite. Demander un nouveau code. |  |  | Limite plugin `allowedAttempts: 5`. |
| C-07 | Renvoi code | Code reçu, délai écoulé. | Cliquer « Renvoyer le code ». | Sans captcha : renvoi direct. Avec captcha : retour à l'étape adresse pour obtenir un nouveau jeton Turnstile. |  |  | Le jeton Turnstile ne sert qu'une fois. |
| C-08 | Garde-fou 2FA + email OTP | Compte avec `twoFactorEnabled=true`, `emailCodeEnabled=true`. | Demander un code puis le valider pour ce compte. | Connexion refusée avec `TWO_FACTOR_REQUIRES_PASSWORD` (message FR). Le code e-mail ne doit pas contourner la 2FA. |  |  | **Garde-fou sécurité prioritaire**. Couvert par `auth-email-code.test.ts`. |
| C-09 | Fournisseur e-mail absent | `RESEND_API_KEY` absente. | Ouvrir `/login`. | Le mode code e-mail n'est pas proposé. Aucune promesse d'envoi. |  |  | `/api/auth/config` renvoie `emailCodeEnabled=false`. |
| C-10 | Bascule vers mot de passe | Mode code actif. | Cliquer « Utiliser un mot de passe ». | Formulaire mot de passe affiché, e-mail saisi conservé, focus cohérent. |  |  |  |

### D. OAuth Google

| ID | Cas | Préconditions | Étapes | Résultat attendu | Résultat observé | Statut | Notes |
|---|---|---|---|---|---|---|---|
| D-01 | Bouton visible | `googleEnabled=true`. | Ouvrir `/login`. | Bouton « Continuer avec Google » visible. |  |  |  |
| D-02 | Bouton absent | `googleEnabled=false`. | Ouvrir `/login`. | Aucun bouton Google. |  |  |  |
| D-03 | Connexion réussie | Compte Google valide, provider configuré. | Cliquer Google, compléter OAuth. | Retour sur EFLEX, session créée, redirection `next` sûre. |  |  |  |
| D-04 | Annulation utilisateur | `googleEnabled=true`. | Lancer OAuth puis annuler/refuser chez Google. | Retour `/login` avec erreur `access_denied` mappée en message FR : « Connexion avec Google annulée. » |  |  | `oauthErrorMessage`. |
| D-05 | Échec callback générique | Simuler erreur OAuth non `access_denied`. | Revenir avec `oauth=error&provider=google&error=...`. | Message générique FR, pas d'affichage de `error_description`. |  |  | Garde-fou sécurité (pas de fuite). |
| D-06 | Provider indisponible côté serveur | Bouton affiché mais config serveur cassée / PROVIDER_NOT_FOUND. | Cliquer Google. | Message FR « Cette méthode de connexion n'est pas disponible pour le moment. » ou fallback indisponibilité. |  |  |  |
| D-07 | Compte déjà lié à autre utilisateur | Compte Google lié à un autre compte EFLEX. | Tenter liaison/connexion selon flux. | Erreur `SOCIAL_ACCOUNT_ALREADY_LINKED` traduite. |  |  |  |

### E. OAuth GitHub

| ID | Cas | Préconditions | Étapes | Résultat attendu | Résultat observé | Statut | Notes |
|---|---|---|---|---|---|---|---|
| E-01 | Bouton visible | `githubEnabled=true` (paire OAuth App ou GitHub App). | Ouvrir `/login`. | Bouton « Continuer avec GitHub » visible. |  |  |  |
| E-02 | Bouton absent | `githubEnabled=false`. | Ouvrir `/login`. | Aucun bouton GitHub. |  |  |  |
| E-03 | Connexion réussie | Compte GitHub valide, callback déclaré. | Cliquer GitHub, compléter OAuth. | Retour sur EFLEX, session créée, redirection `next` sûre. |  |  |  |
| E-04 | Annulation utilisateur | `githubEnabled=true`. | Annuler chez GitHub. | Message FR « Connexion avec GitHub annulée. » |  |  |  |
| E-05 | Échec callback générique | Erreur OAuth GitHub. | Revenir avec `oauth=error&provider=github`. | Message générique FR, pas de détails sensibles. |  |  |  |
| E-06 | Liaison non trusted | GitHub n'est pas dans `trustedProviders`. | Tester liaison automatique avec adresse non vérifiée/non équivalente selon scénario. | Pas de liaison automatique implicite ; comportement conforme à Better Auth avec provider non trusted. |  |  | **Garde-fou sécurité**. Vérifier selon politique Better Auth/GitHub email vérifié. |

### F. Passkey (WebAuthn)

| ID | Cas | Préconditions | Étapes | Résultat attendu | Résultat observé | Statut | Notes |
|---|---|---|---|---|---|---|---|
| F-01 | Passkey supportée | Navigateur avec `PublicKeyCredential`, passkey enregistrée pour le compte. | Ouvrir `/login`, cliquer « Se connecter avec une passkey ». | Invite système WebAuthn, connexion réussie, redirection normale. |  |  |  |
| F-02 | Passkey non supportée | Navigateur/appareil sans WebAuthn. | Ouvrir `/login`. | Le bouton passkey n'est pas affiché. Les autres méthodes restent utilisables. |  |  | **Garde-fou accessibilité/compatibilité**. |
| F-03 | Annulation utilisateur | Passkey supportée. | Lancer passkey puis annuler l'invite. | Message FR traduit (`AUTH_CANCELLED` ou fallback). Pas de blocage de page. |  |  |  |
| F-04 | Passkey inconnue/supprimée | Passkey supprimée côté compte ou invalide. | Tenter connexion. | Message d'erreur traduit (`PASSKEY_NOT_FOUND` / `AUTHENTICATION_FAILED` selon cas). |  |  |  |
| F-05 | Origine/rpID mal configuré | `BETTER_AUTH_URL` incorrect pour le domaine servi. | Tenter passkey. | Échec contrôlé (`ORIGIN_NOT_CONFIGURED` ou erreur équivalente). |  |  | Cas de configuration/env. |

### G. Double authentification (TOTP) et codes de secours

| ID | Cas | Préconditions | Étapes | Résultat attendu | Résultat observé | Statut | Notes |
|---|---|---|---|---|---|---|---|
| G-01 | 2FA après mot de passe | Compte avec 2FA activée. | Se connecter avec e-mail/mot de passe corrects. | Réponse `twoFactorRedirect` ; UI passe à l'étape « Vérification en deux étapes ». Pas de session complète avant vérification. |  |  |  |
| G-02 | TOTP valide | Étape 2FA affichée. | Saisir code TOTP à 6 chiffres valide. | Connexion finalisée, redirection normale. |  |  |  |
| G-03 | TOTP invalide | Étape 2FA affichée. | Saisir code invalide. | Erreur FR, pas de session finalisée. |  |  |  |
| G-04 | Code de secours valide | 2FA activée, codes de secours générés. | Choisir « Utiliser un code de secours », saisir un code valide. | Connexion finalisée. |  |  | `verifyBackupCode`. |
| G-05 | Code de secours invalide | Étape code de secours. | Saisir code invalide. | Erreur FR, pas de session finalisée. |  |  |  |
| G-06 | Retour à la connexion | Étape 2FA. | Cliquer « Revenir à la connexion ». | Retour au formulaire de connexion, état 2FA réinitialisé. |  |  |  |
| G-07 | Accès direct `?two-factor=1` | URL `/login?two-factor=1`. | Ouvrir la page. | UI affiche l'étape 2FA. Vérifier que la vérification ne crée pas de session sans challenge valide. |  |  | Test sécurité de flux. |

### H. Captcha Turnstile

| ID | Cas | Préconditions | Étapes | Résultat attendu | Résultat observé | Statut | Notes |
|---|---|---|---|---|---|---|---|
| H-01 | Captcha désactivé | Clés Turnstile absentes. | Ouvrir login, utiliser mot de passe et code e-mail. | Aucun widget Turnstile affiché ; flux fonctionne sans jeton. |  |  | `CAPTCHA_ENABLED=false`. |
| H-02 | Captcha activé - mot de passe | Clés Turnstile présentes. | Tenter connexion mot de passe sans compléter captcha. | Blocage côté UI : « Complétez la vérification anti-robot avant de continuer. » |  |  |  |
| H-03 | Captcha activé - mot de passe valide | Clés présentes, captcha complété. | Se connecter avec identifiants valides. | Requête inclut `x-captcha-response`; connexion réussie si serveur valide. |  |  |  |
| H-04 | Captcha activé - envoi code e-mail | Clés présentes. | Demander un code sans captcha. | Blocage UI avant envoi. |  |  | Endpoint protégé `/email-otp/send-verification-otp`. |
| H-05 | Captcha expiré/erreur | Clés présentes. | Laisser expirer ou provoquer erreur Turnstile puis soumettre. | Jeton remis à `null` ; nouvelle validation requise. |  |  | `expired-callback` / `error-callback`. |
| H-06 | Jeton invalide côté serveur | Simuler jeton invalide. | Soumettre avec jeton refusé. | Erreur traduite (`VERIFICATION_FAILED` / `MISSING_RESPONSE` selon cas). |  |  |  |

### I. Combinaisons pertinentes et garde-fous

| ID | Cas | Préconditions | Étapes | Résultat attendu | Résultat observé | Statut | Notes |
|---|---|---|---|---|---|---|---|
| I-01 | 2FA + code e-mail refusé | Compte 2FA, code e-mail activé. | Se connecter via code e-mail. | Refus `TWO_FACTOR_REQUIRES_PASSWORD`. L'utilisateur doit passer par mot de passe + 2FA. |  |  | **Garde-fou sécurité prioritaire**. |
| I-02 | 2FA + passkey | Compte 2FA, passkey enregistrée. | Se connecter via passkey. | Vérifier le comportement réel du plugin passkey/2FA dans l'environnement ; documenter si passkey finalise la session sans TOTP. Ne pas supposer. |  |  | Cas à vérifier manuellement ; sensible. |
| I-03 | OAuth + compte existant même e-mail | Compte e-mail existant, Google trusted provider. | Connexion Google avec même adresse vérifiée. | Liaison automatique possible selon règle Better Auth/Google trusted. Vérifier résultat dans Comptes liés. |  |  | Garde-fou liaison compte. |
| I-04 | OAuth GitHub non trusted | GitHub activé. | Tester connexion GitHub sur adresse correspondant à un compte existant non vérifiée côté GitHub selon scénario. | Pas de liaison automatique non sécurisée. |  |  | **Garde-fou sécurité**. |
| I-05 | Dernière méthode affichée | Cookie `lastLoginMethod` présent. | Se reconnecter. | Badge « Dernière utilisée » sur la méthode correspondante (google/github/passkey/email selon cookie). |  |  | Visuel uniquement. |
| I-06 | Compte banni/suspendu | Utilisateur banni (`BANNED_USER` possible). | Tenter connexion. | Message d'erreur FR approprié, pas de session. |  |  | Si applicable à l'environnement. |
| I-07 | Rate limiting | Déclencher limites Better Auth. | Répéter tentatives connexion/OTP/2FA. | Erreur 429 traduite : « Trop de tentatives... ». |  |  | Limites définies dans `auth.ts`. |
| I-08 | Mode maintenance / inscriptions fermées | `signupsEnabled=false` (impact inscription). | Tester création de compte via code e-mail nouveau. | Le flux de création doit être refusé proprement (`SIGNUPS_DISABLED`) si déclenché. |  |  | Pertinent car code e-mail peut créer un compte. |
| I-09 | Passkey non supportée + autres méthodes | Navigateur sans WebAuthn. | Ouvrir `/login` avec OAuth/code/mot de passe dispos. | Aucune régression ; méthodes restantes utilisables. |  |  |  |
| I-10 | Config indisponible + passkey supportée | `/api/auth/config` en échec, navigateur WebAuthn. | Ouvrir `/login`. | Formulaire mot de passe visible ; bouton passkey peut rester visible (capacité locale). OAuth/code config-dépendants absents. |  |  | Combinaison importante. |

## Garde-fous sécurité à ne pas régresser

- **2FA + email OTP refusé** : un compte `twoFactorEnabled` ne doit jamais pouvoir se connecter via `/sign-in/email-otp` sans mot de passe/TOTP. Attendu : `TWO_FACTOR_REQUIRES_PASSWORD`.
- **Liaison compte** : Google est trusted provider ; GitHub ne l'est pas. Ne pas élargir la liaison automatique sans revue sécurité.
- **Passkey non supportée** : absence de `PublicKeyCredential` => pas de bouton passkey, pas d'erreur bloquante.
- **Redirections OAuth/`next`** : uniquement destinations internes validées (`safeNext`/`sanitizeOAuthRedirect`).
- **Erreurs OAuth** : pas d'affichage de `error_description` fournisseur.
- **Captcha** : si activé, les endpoints sensibles exigent un jeton valide ; si désactivé, ne pas bloquer les flux.
- **Vérification e-mail** : exigée seulement quand l'e-mail est configuré (`RESEND_API_KEY`).

## Evidence à joindre lors de l'exécution

- Capture de `/api/auth/config` (sans secrets) pour l'environnement testé.
- Capture écran de `/login` pour chaque configuration majeure.
- Capture du message d'erreur pour les cas KO/garde-fou.
- Horodatage, navigateur, OS, environnement (local/staging/prod-like).
- Pour les cas OAuth/passkey/captcha : préciser fournisseur/appareil utilisé.

## Historique d'exécution

| Date | Environnement | Exécutant | Version/commit | Résumé |
|---|---|---|---|---|
|  |  |  |  |  |
