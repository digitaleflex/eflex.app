# Délivrabilité des e-mails : SPF, DKIM, DMARC

> Issue #351. L'envoi passe par l'API REST Resend (`portail/src/lib/email.ts`), avec `RESEND_API_KEY` et `EMAIL_FROM` sur un domaine vérifié. Ce document décrit la configuration DNS et la procédure de preuve. Le domaine racine est défini dans `config/domains.sh`.

## 1. Enregistrements DNS à créer

Chez le fournisseur DNS du domaine d'envoi (Resend → Domains donne les valeurs exactes, elles changent pour chaque domaine) :

| Type | Rôle | Valeur indicative |
|---|---|---|
| TXT | SPF | `v=spf1 include:_spf.resend.com ~all` |
| TXT | DKIM | une ou plusieurs entrées fournies par Resend (`resend._domainkey…`) |
| TXT | DMARC | `v=DMARC1; p=quarantine; rua=mailto:dmarc@<domaine>; adkim=s; aspf=s` |
| TXT | Vérification du domaine | valeur fournie par Resend |

Un seul enregistrement SPF par domaine (fusionner les `include`, jamais deux TXT `v=spf1`).

## 2. Vérification

1. Resend → Domains : statut **Verified** pour chaque enregistrement.
2. Contrôle public :
   ```bash
   dig +short TXT <domaine> | grep spf1
   dig +short TXT resend._domainkey.<domaine>
   dig +short TXT _dmarc.<domaine>
   ```
3. Envoyer un test réel depuis l'application, puis contrôler l'en-tête d'authentification reçu (`Authentication-Results: spf=pass dkim=pass dmarc=pass`).

## 3. Montée en stricte

- **Semaine 1** : DMARC `p=none` (observation) avec rapports `rua`.
- **Semaine 2–3** : `p=quarantine` une fois SPF et DKIM verts sur tous les envois.
- **Ensuite** : `p=reject` quand les rapports ne montrent plus d'échec légitime.
- Ne jamais passer en `reject` sans DKIM vérifié : les e-mails transactionnels (vérification, réinitialisation, notifications) seraient rejetés.

## 4. Tests de réception

Envoyer vers au moins : Gmail, Outlook/Hotmail, Yahoo et une boîte professionnelle. Vérifier l'onglet « courrier indésirable » et l'en-tête d'authentification. Objectif : 10/10 en boîte de réception avant d'annoncer le domaine comme fiable.

## 5. Bounces et plaintes

Les webhooks Resend (`POST https://eflex.app/api/webhooks/`, `lib/resend-webhook.ts`) traitent déjà `email.bounced`, `email.complained`, `email.delivery_delayed`. Consulter les événements pour retirer une adresse invalide de la boucle d'envoi et surveiller un pic de plaintes.

## 6. Assistant DNS côté produit

La page projet affiche déjà les enregistrements à créer pour un domaine personnalisé et vérifie leur propagation (`lib/custom-domain.ts`). Pour le courrier, l'assistant se limite à ce document tant qu'un tableau de bord de délivrabilité admin n'est pas construit.

## Critères de preuve (issue)

Domaine vérifié, SPF/DKIM/DMARC en `pass`, `p=quarantine` puis `reject`, 10/10 aux tests de réception, bounces visibles.
