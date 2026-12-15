# CSP : collecte des violations et passage en application réelle

> En-têtes : `portail/src/lib/security-headers.mjs` (tests `security-headers.test.ts`). Collecteur : `portail/src/app/api/csp-report/route.ts` (analyse pure dans `lib/csp-report.ts`). Suivi : issue #344 (audit S7, #172).

## État

Par défaut la politique est servie en **Report-Only** : le navigateur signale les violations sans rien bloquer. Elle est appliquée réellement seulement quand `CSP_ENFORCE=1` (ou `true`) est défini **à la construction de l'image et au lancement** (la CSP est évaluée au démarrage de Next), puis que le portail est redéployé.

Les violations sont maintenant **collectées** :

- directive `report-uri /api/csp-report` (navigateurs classiques) ;
- directive `report-to csp` + en-tête `Reporting-Endpoints` (navigateurs modernes, HTTPS requis).

Le collecteur est public, limité par IP (60 rapports/min), à corps borné (16 Ko), et répond toujours 204 : il ne peut jamais bloquer une page. Il ne journalise que des champs nettoyés (origine de la ressource bloquée, chemin de la page **sans query string**, directive, disposition) : jamais l'URL complète.

## Procédure de passage en enforce

1. **Collecter 7 jours** en Report-Only (état actuel). Lecture :
   ```bash
   docker compose -f docker-compose.prod.yml --env-file .env.prod logs portail --since 24h | grep '\[csp\]'
   ```
2. **Trier** chaque ligne :
   - source légitime absente de la politique → l'ajouter dans `CONTENT_SECURITY_POLICY` (ex. un nouveau tiers) avec un test ;
   - `'unsafe-inline'` attendu (scripts inline de Next) → normal, rien à faire tant qu'un nonce n'est pas en place ;
   - violation inattendue (`blocked=https://inconnu…`) → investiguer avant d'appliquer : c'est peut-être une injection.
3. **Appliquer** : ajouter `CSP_ENFORCE=1` dans `.env.prod`, redéployer (`bash scripts/deploy-prod.sh`), puis vérifier que l'en-tête `Content-Security-Policy` est bien servi :
   ```bash
   curl -sI https://eflex.app | grep -i content-security-policy
   ```
4. **Contrôler** 24 h : parcours connexion, paiement Kkiapay/FedaPay, captcha Turnstile, téléversement de fichiers, consultation des journaux. Les violations restantes apparaissent dans les logs (`[csp] enforce …`).

## Retour arrière

Retirer `CSP_ENFORCE` de `.env.prod` et redéployer : la politique repasse en Report-Only, sans autre changement.

## Limites connues

- `'unsafe-inline'` reste requis pour les scripts de Next tant qu'un nonce n'est pas mis en place : la CSP bloque les sources externes inconnues et `object-src`, `base-uri`, `frame-ancestors`, mais pas une injection inline.
- `report-to` n'est honoré qu'en contexte sécurisé (HTTPS) : sur `http://localhost`, seul `report-uri` fonctionne.
