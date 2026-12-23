# Stratégie publique de tarification EFLEX

> Issue [#292](https://github.com/digitaleflex/eflex.app/issues/292). Décision produit à valider avant toute exposition publique de prix.

## Contexte

La page publique [`portail/src/app/tarifs/page.tsx`](../../portail/src/app/tarifs/page.tsx) affiche actuellement un message « Tarification bientôt disponible ». Cette position évite d'exposer des prix non décidés, mais elle reste insuffisante pour lever les incertitudes commerciales d'un visiteur.

En parallèle, le portail dispose déjà d'un modèle interne de plans dans [`portail/src/lib/plans.ts`](../../portail/src/lib/plans.ts) (`free`, `starter`, `pro`, `agency`, montants en FCFA, limites membres/domaines). Ce modèle sert aujourd'hui à la facturation et aux quotas côté produit ; **il ne constitue pas une validation publique des prix**. Aucun montant issu de `plans.ts` ne doit être affiché publiquement tant que la tarification n'a pas été validée par la direction produit/commerciale.

## État actuel

| Surface | État actuel | Observation |
|---|---|---|
| `/tarifs` | Page d'attente simple, CTA « Créer un compte » et « Nous contacter » | Clair sur l'absence de prix, mais vague sur le cadre et la suite |
| Header marketing | Lien « Tarifs » vers `/tarifs` | Cohérent, mais promet une information que la page ne donne pas encore |
| Footer marketing | Lien « Tarification » vers `/tarifs` | Cohérent avec le header |
| Accueil | Pas de section prix détaillée | Cohérent avec la prudence actuelle ; la page `/tarifs` reste accessible |
| Facturation interne | Plans et limites dans `lib/plans.ts`, UI organisation/admin | Source technique interne, pas une grille publique validée |

## Objectif de la décision

Choisir la stratégie publique qui :

- réduit l'incertitude sans inventer de prix ;
- oriente l'utilisateur vers une action utile ;
- reste cohérente avec le produit, la facturation interne et le discours marketing ;
- peut évoluer vers une grille publique lorsque les prix seront validés.

## Options comparées

### Option A — Coming soon enrichi

La page `/tarifs` reste une page sans prix, mais elle explique clairement ce qui sera facturé, à qui s'adressent les offres, ce qui est déjà inclus dans l'accès actuel, et comment être informé ou contacter l'équipe.

#### Avantages

- **Prudence commerciale** : aucun prix non validé n'est exposé.
- **Faible risque** : pas d'engagement public prématuré, pas de dette de cohérence avec la facturation.
- **Mise en œuvre rapide** : évolution principalement éditoriale et UX dans la page publique.
- **Améliore la confiance** : l'utilisateur comprend pourquoi les prix ne sont pas affichés et ce qu'il peut faire.

#### Risques

- **Conversion moyenne** : un visiteur prêt à acheter peut rester sans réponse directe.
- **Perception d'immaturité** : si le contenu reste trop générique, la page ressemble à un placeholder.
- **Qualification limitée** : sans canal structuré, les demandes commerciales restent floues.

#### Prérequis

- Validation du discours public : ce qu'EFLEX facture (projets, sièges, domaines, support, usage, etc.) uniquement si confirmé.
- CTA défini : contact, création de compte, ou inscription à une notification.
- Copywriting validé par produit/marketing.
- Mise à jour SEO : title/description reflétant l'état réel, sans promesse de grille.

#### Impact UX / conversion / confiance

| Axe | Impact attendu |
|---|---|
| UX | Positif si la page répond aux questions de base et propose une suite claire. |
| Conversion | Modéré : bon pour la création de compte découverte, moyen pour les acheteurs B2B qui veulent un budget. |
| Confiance | Positif si le message est explicite, honnête et non vague. |

#### Contenu minimum à afficher

- Statut explicite : « Tarification en cours de finalisation » plutôt qu'un simple « bientôt ».
- Pour qui EFLEX est prévu (développeurs, studios, agences) sans promesse de plans nommés.
- Ce qui influence le prix, formulé prudemment, seulement si validé (ex. nombre de projets, membres, domaines, accompagnement).
- Ce qui est possible aujourd'hui sans prix public (créer un compte, tester, contacter l'équipe).
- CTA principal et secondaire clairs.
- Date/période de publication uniquement si elle est fiable ; sinon ne pas en mettre.

### Option B — Sur demande

La page `/tarifs` ne montre pas de grille, mais positionne explicitement une offre « sur demande » / « contact commercial ». Elle qualifie le besoin et oriente vers un canal de vente ou de support.

#### Avantages

- **Adapté au B2B/agences** : permet d'ajuster l'offre selon le volume, le support ou les contraintes.
- **Pas de prix public figé** : évite d'afficher une grille non validée.
- **Capte l'intention commerciale** : transforme la page en point d'entrée commercial.

#### Risques

- **Friction élevée** pour les petits profils/devs qui veulent une réponse immédiate.
- **Risque d'opacité** : « contactez-nous » sans cadre peut être perçu comme cher ou arbitraire.
- **Dépendance opérationnelle** : nécessite un processus de réponse rapide, un responsable et un SLA.

#### Prérequis

- Canal de contact opérationnel (email, formulaire, calendrier) avec propriétaire identifié.
- Script de qualification : taille d'équipe, nombre de projets, besoins domaines/support/SLA.
- Délai de réponse public ou interne.
- Politique commerciale de base, même si les prix ne sont pas publics.

#### Impact UX / conversion / confiance

| Axe | Impact attendu |
|---|---|
| UX | Simple, mais impose un effort supplémentaire à l'utilisateur. |
| Conversion | Bon pour agences/comptes qualifiés ; faible pour self-serve. |
| Confiance | Variable : bonne si le cadre est clair, mauvaise si la page ressemble à un mur de contact. |

#### Contenu minimum à afficher

- Message clair : « Tarification sur demande ».
- Pour quels profils ce canal est pertinent.
- Informations à préparer avant contact.
- Délai ou promesse de prise en charge, seulement si tenable.
- CTA principal vers contact/demande de devis.
- Alternative self-serve : créer un compte ou découvrir le produit, si pertinent.

### Option C — Tarifs affichés

La page publie une grille de plans avec prix, limites et FAQ. C'est l'option la plus lisible, mais aussi la plus engageante.

#### Avantages

- **Clarté maximale** : l'utilisateur peut comparer et décider rapidement.
- **Meilleure conversion self-serve** : réduit la friction avant inscription/achat.
- **Cohérence possible avec la facturation** : si la grille publique reprend un modèle validé.

#### Risques

- **Risque commercial élevé** si les prix ne sont pas validés : promesse publique prématurée.
- **Risque de cohérence** : la grille publique doit correspondre à `lib/plans.ts`, aux limites réelles, à la facturation et aux conditions.
- **Risque juridique/support** : changements de prix, TVA, devise, période, inclusions et exclusions doivent être maîtrisés.

#### Prérequis

- Validation formelle des prix, devise, périodicité, taxes et conditions.
- Alignement complet avec [`portail/src/lib/plans.ts`](../../portail/src/lib/plans.ts), les quotas réels et le parcours de facturation.
- Décision sur les plans exposés publiquement (tous ou sous-ensemble).
- FAQ, conditions, mentions de facturation, et gestion des cas « entreprise/agence sur mesure ».
- Instrumentation analytics/conversion et plan de mise à jour.

#### Impact UX / conversion / confiance

| Axe | Impact attendu |
|---|---|
| UX | Très bon quand la grille est simple et fiable. |
| Conversion | Le plus élevé pour les utilisateurs autonomes. |
| Confiance | Élevé si les prix sont validés ; très faible si des écarts apparaissent après inscription/paiement. |

#### Contenu minimum à afficher

- Prix validés, devise, période et périmètre exact.
- Limites/inclusions par plan (projets, membres, domaines, support, SLA si applicable).
- CTA par plan.
- FAQ courte (changement de plan, dépassement, taxes, annulation).
- Lien vers conditions/confidentialité/facturation.
- Contact commercial pour besoins hors grille.

## Comparaison synthétique

| Critère | A. Coming soon enrichi | B. Sur demande | C. Tarifs affichés |
|---|---:|---:|---:|
| Risque de prix non validé | Très faible | Très faible | Élevé tant que non validé |
| Vitesse de mise en œuvre | Élevée | Moyenne | Faible à moyenne |
| Clarté pour l'utilisateur | Moyenne à bonne | Moyenne | Très bonne |
| Conversion self-serve | Moyenne | Faible | Élevée |
| Conversion B2B/agence | Moyenne | Élevée | Moyenne à élevée |
| Charge opérationnelle | Faible | Élevée | Moyenne |
| Confiance si bien exécuté | Bonne | Bonne | Très bonne |

## Recommandation

### Recommandation par défaut prudente : Option A — Coming soon enrichi

Tant que les prix publics ne sont pas validés, EFLEX doit adopter **l'Option A — Coming soon enrichi**.

Cette option est la plus prudente car elle :

- n'expose **aucun prix inventé** ;
- corrige l'ambiguïté actuelle de `/tarifs` ;
- donne un prochain pas concret à l'utilisateur ;
- ne crée pas de dette de cohérence avec `lib/plans.ts` ni avec la facturation ;
- peut servir de base à l'Option B (ajout d'un parcours de contact qualifié) ou à l'Option C (remplacement par une grille validée).

### Ce que la recommandation n'implique pas

- Ne pas publier les montants de `lib/plans.ts`.
- Ne pas promettre une date de publication sans engagement fiable.
- Ne pas présenter la facturation interne comme une grille publique définitive.
- Ne pas ajouter de capture e-mail « être notifié » sans workflow RGPD, stockage et responsabilité opérationnelle définis.

### Évolution possible

- **Vers Option B** si EFLEX cible d'abord des comptes agences/studios avec vente assistée : ajouter qualification et SLA de réponse.
- **Vers Option C** après validation commerciale : publier une grille alignée sur `plans.ts`, les quotas réels et les conditions.

## Critères de décision

La décision finale doit être prise selon les critères suivants :

| Critère | Question à trancher | Signal favorable |
|---|---|---|
| Validation commerciale | Les prix, devise, période et inclusions sont-ils validés ? | Oui, documenté et approuvé |
| Cible prioritaire | EFLEX vise-t-il d'abord self-serve, agences, ou les deux ? | Self-serve → C ; agences/contrats → B ; mixte non validé → A |
| Capacité opérationnelle | Peut-on répondre rapidement aux demandes commerciales ? | Oui avec SLA → B possible |
| Cohérence produit | `lib/plans.ts`, quotas, facturation et support sont-ils alignés ? | Oui complet → C possible |
| Risque de confiance | Une information incomplète peut-elle créer une promesse trompeuse ? | Si oui → A ou B |
| Mesure | Peut-on mesurer clics contact, inscriptions, demandes qualifiées ? | Oui, avant/après décision |

## Prochaines étapes d’implémentation dans `portail/src/app/tarifs/page.tsx`

Ces étapes décrivent l'implémentation recommandée de l'Option A dans [`portail/src/app/tarifs/page.tsx`](../../portail/src/app/tarifs/page.tsx). Elles ne doivent pas introduire de prix.

1. **Mettre à jour le contenu héro**
   - Conserver un statut clair sans prix.
   - Remplacer le texte générique par un cadre utile : tarification en finalisation, offres prévues pour développeurs/studios/agences, décision commerciale en cours.
   - Éviter toute date, montant, remise ou fourchette non validée.

2. **Ajouter des blocs de clarification**
   - Ajouter 3 cartes ou sections courtes : « Pour qui », « Ce qui guidera la tarification », « Ce que vous pouvez faire maintenant ».
   - Les facteurs de tarification ne doivent être listés que s'ils sont validés comme axes de packaging ; sinon rester au niveau « selon vos besoins d'hébergement et d'accompagnement ».

3. **Rendre les CTA explicites**
   - CTA principal : « Nous contacter » si la qualification commerciale est souhaitée, ou « Créer un compte » si l'objectif est l'activation self-serve. Le choix doit être cohérent avec la stratégie retenue.
   - CTA secondaire : l'autre action.
   - Ajouter un micro-texte sous les CTA indiquant ce que l'utilisateur obtient (réponse commerciale, accès au produit, etc.) seulement si le processus existe.

4. **Mettre à jour les métadonnées**
   - Adapter `metadata.description` pour refléter une page de cadrage tarifaire, pas une promesse de grille.
   - Conserver `title: 'Tarifs'` ou utiliser un titre équivalent cohérent avec la navigation.

5. **Prévoir l'évolution vers Option C**
   - Structurer la page pour pouvoir remplacer le bloc d'attente par une grille de plans quand les prix seront validés.
   - À ce moment-là seulement : aligner les plans affichés avec `lib/plans.ts`, les limites réelles, la FAQ, les conditions et le parcours de facturation.

6. **Vérifier la cohérence publique**
   - Vérifier les libellés/liens dans [`portail/src/components/marketing/site-header.tsx`](../../portail/src/components/marketing/site-header.tsx) et [`portail/src/components/marketing/site-footer.tsx`](../../portail/src/components/marketing/site-footer.tsx).
   - Vérifier qu'aucune autre surface publique ne promet des prix ou une date.
   - Si la navigation publique doit changer, traiter homepage/header/footer dans le même lot.

## Plan de mise en œuvre par option

| Option | Changements principaux | Dépendances |
|---|---|---|
| A. Coming soon enrichi | Contenu `/tarifs`, CTA, SEO, cohérence nav | Validation copywriting |
| B. Sur demande | Option A + formulaire/qualification + SLA de réponse | Process commercial |
| C. Tarifs affichés | Grille publique, FAQ, conditions, alignement `plans.ts`/billing | Validation prix et packaging |

## Décision à enregistrer

- **Décision provisoire recommandée** : Option A — Coming soon enrichi.
- **Décision finale** : à valider par produit/commercial.
- **Date de revue** : à fixer lors de la validation du packaging public.
- **Responsable de validation** : produit + commercial + direction EFLEX.
