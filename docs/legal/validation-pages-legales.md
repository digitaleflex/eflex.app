# Validation des pages légales publiques EFLEX

> **Document de travail — pas un avis juridique.**
> Ce document liste les points à faire vérifier et valider par un responsable légal compétent avant publication définitive des pages légales publiques. Il ne constitue pas un conseil juridique, ne tranche aucun point de droit applicable et ne remplace pas une revue par un conseil qualifié.

## Portée

Pages publiques concernées :

| Page | Route | Fichier source | Statut actuel |
| --- | --- | --- | --- |
| Mentions légales | `/mentions-legales` | `portail/src/app/mentions-legales/page.tsx` | Contenu présent, à valider |
| Politique de confidentialité | `/confidentialite` | `portail/src/app/confidentialite/page.tsx` | Contenu présent, contient des points à valider |
| Conditions d’utilisation et de vente | `/conditions` | `portail/src/app/conditions/page.tsx` | Contenu présent, contient des points à valider |
| Cookies et traceurs | `/cookies` | `portail/src/app/cookies/page.tsx` | Contenu présent, à confirmer avec l’inventaire technique réel |
| Sous-traitants et données | `/sous-traitants` | `portail/src/app/sous-traitants/page.tsx` | Contenu indicatif, à valider et maintenir |

Pages associées à vérifier en cohérence :

| Page | Route | Fichier source | Note |
| --- | --- | --- | --- |
| Sécurité | `/securite` | `portail/src/app/securite/page.tsx` | Contient un avertissement « À valider par l’éditeur » ; vérifier la cohérence avec les engagements publics et contractuels. |

Composants/sources partagés :

- `portail/src/lib/legal-info.ts` — source centralisée des informations éditeur/juridiction affichées par les pages légales.
- `portail/src/components/marketing/legal-page.tsx` — gabarit commun (`LegalPage`, `LegalSection`, `PlaceholderNotice`).
- `portail/src/lib/plans.ts` — constantes utilisées par les conditions (`PERIOD_DAYS = 30`, `GRACE_PERIOD_DAYS = 7`).

## Champs à confirmer avant publication

Ces champs doivent être confirmés par l’éditeur et validés par un responsable légal. Les valeurs ci-dessous reflètent l’état actuel du dépôt, pas une validation juridique.

| Champ | Valeur/état actuel dans le dépôt | Source | Validation requise |
| --- | --- | --- | --- |
| Éditeur / forme juridique | `EFLEX`, `Entreprise individuelle`, `M. Eurin d'ALMEIDA` | `portail/src/lib/legal-info.ts` | Confirmer l’identité légale exacte de l’éditeur du service. |
| Directeur de la publication | `M. Eurin d'ALMEIDA` | `portail/src/lib/legal-info.ts`, `mentions-legales/page.tsx` | Confirmer la personne physiquement responsable de la publication. |
| RCCM / IFU / identifiants fiscaux | RCCM `RB/ABC/24 A 100826`, IFU `0202374050989`, `taxId` par défaut identique à l’IFU | `portail/src/lib/legal-info.ts` | Vérifier l’exactitude, l’actualité et la complétude des identifiants légaux/fiscaux. |
| Adresse | `Îlot 12, parcelle b, Ayimevo, Godomey, Abomey-Calavi, Bénin` | `portail/src/lib/legal-info.ts`, `INVOICE_COMPANY_ADDRESS` | Confirmer l’adresse légale et/ou de contact publiable. |
| Contact | `admin@eflex.app`, téléphone vide | `portail/src/lib/legal-info.ts`, `INVOICE_COMPANY_EMAIL` | Confirmer l’adresse de contact juridique/support, le délai de réponse et l’opportunité d’un numéro de téléphone. |
| Hébergeur exact | Contabo GmbH, Welfenstraße 22, 81541 Munich, Allemagne, serveur en Union européenne | `mentions-legales/page.tsx` | Confirmer l’hébergeur contractuel exact du site/service, l’adresse, le pays, les sites/régions réellement utilisés et les contacts pertinents. |
| Droit applicable / juridiction | `droit béninois`, `tribunaux compétents de Cotonou` | `portail/src/lib/legal-info.ts`, mentions légales, conditions | Faire valider le droit applicable, la juridiction compétente, et les cas B2B/B2C/internationaux éventuels. |
| Annulation / rétractation / remboursement / taxes | Pas de remboursement d’une période de 30 jours commencée ; remboursement au cas par cas en cas d’indisponibilité grave imputable à EFLEX ; exécution immédiate du service, pas de rétractation après activation ; point explicitement marqué « à faire valider » ; prix en FCFA, sans TVA facturée, régime TPS, facture normalisée e-MECeF | `conditions/page.tsx` | Faire valider par un responsable légal les règles d’annulation, rétractation, remboursement, avoirs, facturation, taxes, régime applicable et mentions obligatoires. |
| Durées de conservation | `[à valider par l’exploitant, par catégorie]` dans la politique de confidentialité ; export projet 30 jours après résiliation puis suppression définitive dans les conditions | `confidentialite/page.tsx`, `conditions/page.tsx` | Définir et valider les durées par catégorie de données (compte, logs, facturation, sauvegardes, support, sécurité, etc.) et leur cohérence avec la pratique réelle. |
| DPA / transferts / localisations | Contabo UE ; Cloudflare, Resend, GitHub aux États-Unis ; Kkiapay/FedaPay au Bénin ; pas de DPA/clauses de transfert détaillées dans les pages | `confidentialite/page.tsx`, `sous-traitants/page.tsx` | Confirmer les localisations réelles, les transferts hors juridiction, les bases de transfert, les DPA/CCA/SCC ou mécanismes équivalents, et les obligations d’information. |
| Autorité de réclamation | `APDP (Bénin)` | `portail/src/lib/legal-info.ts`, mentions légales, confidentialité | Confirmer l’autorité compétente selon les personnes concernées, le territoire ciblé et le cadre applicable. |
| Cookies / traceurs réellement actifs | Cookies nécessaires décrits génériquement ; aucun traceur publicitaire déclaré actif sans validation ; cookies tiers possibles selon services intégrés | `cookies/page.tsx` | Réaliser un inventaire technique réel des cookies/stockages locaux/SDK/traceurs en production, puis valider la base légale, le consentement, la durée et l’information utilisateur. |

## Revue par page

### 1. Mentions légales (`/mentions-legales`)

Fichier : `portail/src/app/mentions-legales/page.tsx`

Points à faire valider :

- [ ] Identité complète de l’éditeur : dénomination, forme juridique, nom/prénom de l’exploitant, capital/statut si applicable, identifiants d’immatriculation/fiscaux pertinents.
- [ ] Directeur de la publication : identité et fonction exactes.
- [ ] Coordonnées de contact publiables : e-mail, téléphone si requis/souhaité, adresse.
- [ ] Hébergeur exact du site et de l’infrastructure de production : raison sociale, adresse, pays, contact, localisation des serveurs/régions utilisées.
- [ ] Mention de propriété intellectuelle : périmètre, titulaires, licences/éléments tiers éventuels.
- [ ] Droit applicable et juridiction compétente : adéquation au public visé (Bénin, international, B2B/B2C).
- [ ] Cohérence avec `getLegalCompanyInfo()` et les variables d’environnement de facturation/identité.

### 2. Politique de confidentialité (`/confidentialite`)

Fichier : `portail/src/app/confidentialite/page.tsx`

Points à faire valider :

- [ ] Responsable du traitement : identité, coordonnées, représentant éventuel si nécessaire.
- [ ] Catégories de données traitées : vérifier l’exhaustivité par rapport au produit réel (compte, organisation, projets, logs, facturation, support, sécurité, anti-abus, etc.).
- [ ] Finalités : vérifier qu’elles correspondent aux traitements réellement effectués.
- [ ] Bases légales : valider pour chaque finalité (contrat, intérêt légitime, obligation légale, consentement) ; la page indique actuellement que les bases définitives doivent être validées.
- [ ] Sous-traitants, destinataires, transferts : vérifier la liste, les localisations, les garanties de transfert et les DPA.
- [ ] Durées de conservation : remplacer le placeholder `[à valider par l’exploitant, par catégorie]` par des durées validées et appliquées.
- [ ] Sécurité : vérifier que les mesures décrites sont exactes, actuelles et non trompeuses.
- [ ] Droits des personnes : accès, rectification, effacement, limitation, opposition, portabilité, retrait du consentement le cas échéant, modalités d’exercice, délai de réponse.
- [ ] Autorité de réclamation : confirmer l’APDP ou toute autre autorité pertinente selon le périmètre.
- [ ] Cookies/traceurs : cohérence avec la page Cookies et l’inventaire technique.

### 3. Conditions d’utilisation et de vente (`/conditions`)

Fichier : `portail/src/app/conditions/page.tsx`

Points à faire valider :

- [ ] Qualification du document : CGU seules, CGU/CGV, B2B/B2C, ou documents séparés selon l’offre réelle.
- [ ] Description du service : vérifier qu’elle correspond aux fonctionnalités effectivement proposées.
- [ ] Processus de souscription, acceptation, compte, sécurité, usage acceptable et sanctions.
- [ ] Prix, taxes, devise, facturation, période (`PERIOD_DAYS`), renouvellement, impayé, période de grâce (`GRACE_PERIOD_DAYS`), suspension/blocage.
- [ ] Annulation : conditions, effets, date d’effet, accès résiduel.
- [ ] Rétractation : le texte signale explicitement un point à faire valider ; faire confirmer l’existence/absence et les modalités selon le droit applicable et le type de client.
- [ ] Remboursement/avoirs : conditions, exceptions, procédure, délais, indisponibilité grave imputable à EFLEX.
- [ ] Taxes/facturation : confirmation du régime TPS, absence de TVA facturée, facture normalisée e-MECeF, mentions obligatoires.
- [ ] Responsabilités, garanties, limitations, force majeure, disponibilité/SLA, sauvegardes/restauration.
- [ ] Résiliation, export, suppression des données : vérifier les délais annoncés (30 jours après résiliation) et leur faisabilité opérationnelle.
- [ ] Droit applicable et juridiction : validation finale.

### 4. Cookies et traceurs (`/cookies`)

Fichier : `portail/src/app/cookies/page.tsx`

Points à faire valider :

- [ ] Inventaire technique réel en production : cookies de session/authentification, cookie de thème `eflex-theme` si applicable, cookies anti-abus/sécurité, cookies de paiement, cookies de mesure d’audience, stockage local/sessionStorage/SDK tiers.
- [ ] Pour chaque traceur : nom, fournisseur, finalité, type, durée, base légale/consentement, caractère strictement nécessaire ou non.
- [ ] Fournisseurs tiers : Turnstile/Cloudflare, prestataires de paiement, outils d’analytics/support éventuels selon la configuration active.
- [ ] Mécanisme de consentement : confirmer si une bannière/gestionnaire de consentement est requis avant tout traceur non essentiel.
- [ ] Procédure de retrait/refus : instructions claires et effectives.
- [ ] Cohérence avec la politique de confidentialité et la configuration réelle du portail.

### 5. Sous-traitants et données (`/sous-traitants`)

Fichier : `portail/src/app/sous-traitants/page.tsx`

Points à faire valider :

- [ ] Exhaustivité de la liste : hébergement, DNS/anti-abus, e-mail, paiement, dépôt source, supervision, sauvegarde, support, analytics ou tout autre service actif.
- [ ] Identité exacte des fournisseurs : entité contractante, pays, rôle (sous-traitant/responsable distinct).
- [ ] Finalité et données concernées : vérifier la précision et la minimisation.
- [ ] Localisation et transferts : pays de traitement, localisation des serveurs, transferts internationaux, garanties.
- [ ] Existence des contrats/DPA : clauses de traitement, sécurité, notification d’incident, sous-traitance ultérieure, suppression/restitution.
- [ ] Processus de mise à jour : qui maintient la page, à quelle fréquence, et comment les changements sont validés.

## Vérifications de cohérence avant publication

- [ ] Vérifier la cohérence des informations entre `legal-info.ts`, les pages légales, les factures/e-mails, et les paramètres d’environnement (`INVOICE_COMPANY_*`, `INVOICE_TAX_ID`).
- [ ] Vérifier que les dates « Dernière mise à jour » correspondent à la version réellement validée.
- [ ] Vérifier que les liens internes entre pages légales fonctionnent (`/confidentialite`, `/cookies`, `/sous-traitants`, `/securite`, `/contact`).
- [ ] Vérifier qu’aucune section ne contient de placeholder, de mention « à valider », ou de formulation provisoire après validation.
- [ ] Vérifier que les engagements publics (sécurité, sauvegardes, disponibilité, suppression, support) correspondent aux capacités et contrats réels.
- [ ] Vérifier la présence des documents contractuels nécessaires hors pages publiques si requis (DPA, CGV séparées, conditions B2B, politique interne, registre de traitements, etc.).

## Checklist « prêt à publier »

Ne cocher qu’après revue et validation par un responsable légal compétent.

- [ ] Revue légale effectuée par une personne compétente (interne ou conseil externe) pour le périmètre EFLEX concerné.
- [ ] Mentions légales validées : éditeur, directeur de publication, identifiants, adresse, contact, hébergeur exact.
- [ ] Politique de confidentialité validée : responsable, finalités, bases légales, durées de conservation, droits, autorité de réclamation.
- [ ] Conditions validées : CGU/CGV, annulation, rétractation, remboursement, taxes/facturation, impayé, résiliation, droit applicable/juridiction.
- [ ] Politique cookies/traceurs validée sur la base d’un inventaire technique réel de production.
- [ ] Liste des sous-traitants validée : identité, finalités, données, localisations, transferts, DPA/mécanismes contractuels.
- [ ] Les placeholders et notes « à valider » ont été retirés ou remplacés par des informations validées.
- [ ] Les dates de mise à jour, liens et cohérence entre pages ont été vérifiés.
- [ ] La version publiée a été approuvée explicitement pour mise en production.
