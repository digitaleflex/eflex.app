# Registre des traitements (RGPD) — E-FLEX

> Document interne. À compléter et à tenir à jour. Ne constitue pas un avis juridique ; faire valider par le responsable légal.

## 1. Responsable du traitement

- **Responsable** : éditeur de la plateforme E-FLEX (à renseigner : raison sociale, SIRET, contact DPO).
- **Finalité principale** : fourniture d'une plateforme de déploiement et d'exploitation d'applications.

## 2. Traitements

| Traitement | Données | Finalité | Base légale | Durée de conservation |
|---|---|---|---|---|
| Comptes utilisateurs | nom, e-mail, mot de passe (hash), 2FA, sessions | authentification et gestion de compte | contrat | durée du compte + 30 jours après suppression |
| Organisations / membres | rôles, invitations | collaboration | contrat | durée de l'organisation |
| Projets et déploiements | dépôt (URL, branche), journaux, statuts | service de déploiement | contrat | durée du projet + 90 jours |
| Variables d'environnement | valeurs chiffrées (AES-256-GCM) | configuration des applications | contrat | durée du projet |
| Facturation | montants, références, factures | gestion commerciale et comptable | obligation légale | 10 ans |
| Mesure d'audience | pages vues, visiteurs quotidiens agrégés, dimensions opt-in | statistiques d'usage | intérêt légitime | voir `operations/analytics.md` |
| Journaux techniques | IP, user-agent, événements | sécurité et diagnostic | intérêt légitime | voir `operations/retention-logs.md` |
| Support | tickets, messages | assistance | contrat | durée du compte |

## 3. Sous-traitants et transferts

- Hébergement : serveur/VPS (à renseigner).
- E-mail transactionnel : Resend (UE/US selon configuration).
- Paiement : Kkiapay, FedaPay.
- Stockage objet : MinIO/S3 (selon configuration).
- Aucun transfert hors UE sans garanties appropriées ; à documenter par sous-traitant.

## 4. Droits des personnes

- Accès, rectification, effacement, limitation, portabilité, opposition : via `/dashboard/settings` (suppression de compte) et contact support.
- Suppression de compte bloquée tant qu'un projet possède un `coolifyAppId` (à documenter dans le parcours utilisateur).

## 5. Sécurité

- Chiffrement au repos des variables d'environnement ; TLS en transit ; rate limiting ; isolation par organisation ; audit des actions admin. Voir `docs/security/`.

## 6. Références

- `docs/operations/retention-logs.md`, `docs/operations/analytics.md`, `docs/security/portail-threat-model.md`, `docs/legal/validation-pages-legales.md`.