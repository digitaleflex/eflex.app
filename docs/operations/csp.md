# CSP du portail (Content-Security-Policy)

## État

- Politique définie dans `portail/src/lib/security-headers.mjs` (source unique), appliquée par `portail/next.config.mjs` sur `/(.*)`.
- Mode par défaut : **Report-Only** (`Content-Security-Policy-Report-Only`) — les violations sont signalées, rien n'est bloqué.
- Mode enforce : `CSP_ENFORCE=1` au build **et** au lancement du portail (la valeur est lue au démarrage de Next), puis redéploiement. En enforce, seul l'en-tête `Content-Security-Policy` est émis.
- Les rapports sont collectés par `POST /api/csp-report` (résumé journalisé serveur, pas de stockage PII) ; directive `report-uri` conservée en Report-Only et en enforce.

## Passer en enforce (issue #344)

1. Garder le mode Report-Only en production et relever les rapports `[csp-report]` pendant **7 jours** (logs du portail).
2. Corriger les sources légitimes manquantes (voir procédure ci-dessous). Aucun `'unsafe-inline'` supplémentaire sans justification écrite.
3. Vérifier la non-régression manuelle : connexion (mot de passe, code e-mail, Google, passkey), Turnstile, paiement Kkiapay, redirection FedaPay, upload de fichier.
4. Activer `CSP_ENFORCE=1` dans l'environnement de build/run du portail, redéployer, confirmer que l'en-tête est bien `Content-Security-Policy` (sans `-Report-Only`).
5. Surveiller les rapports 7 jours après bascule. Garder `report-uri` actif.

Rollback : retirer `CSP_ENFORCE` (ou le mettre à `0`) et redéployer.

## Ajouter une source CSP

1. **Identifier le besoin réel** : domaine exact et directive concernée (`script-src`, `connect-src`, `frame-src`, `img-src`…). Ne jamais élargir au-delà du domaine strictement nécessaire.
2. **Modifier** `portail/src/lib/security-headers.mjs` (constante `CONTENT_SECURITY_POLICY_DIRECTIVES`) et mettre à jour le commentaire d'en-tête listant les domaines autorisés.
3. **Tester** :
   - `pnpm vitest run portail/src/lib/security-headers.test.ts` (mettre à jour/ajouter l'assertion sur la directive) ;
   - `cd portail && npm run lint && npm run typecheck` ;
   - vérification manuelle du parcours qui charge la ressource (navigateur, console sans violation).
4. **Validation** : revue par une personne responsable sécurité/plateforme (pas d'auto-ajout d'une origine tierce sensible sans revue).
5. **Déploiement** : observer les rapports `[csp-report]` après mise en prod.

## Variables

| Variable | Rôle | Défaut |
|---|---|---|
| `CSP_ENFORCE` | `1`/`true` pour appliquer la CSP (bloquant) | désactivé (Report-Only) |
| `CSP_REPORT_URI` | Destination des rapports (`off` pour désactiver) | `/api/csp-report` |
