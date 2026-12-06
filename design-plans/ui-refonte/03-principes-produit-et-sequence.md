# Principes produit et séquence — complément à l'ADR-0019 et à la roadmap

Écrit le 2026-12-07 contre `main`. **Ne remplace rien** : l'[ADR-0019](../../docs/adr/0019-portail-ui-composition-primitives.md) (primitives, charte, garde-fous) et la [roadmap](01-roadmap.md) (lots 0 à 4) restent la référence. Ce document ajoute ce qui leur manque : la **règle produit** qui décide *quoi montrer* et *dans quel ordre*, issue d'un parcours de l'interface (25–26/11), de deux maquettes et de l'observation du tableau de bord réel.

## Constat qui motive le document

L'ADR-0019 dit **comment** composer l'interface (primitives, rayons, hiérarchie des titres). Il ne dit pas **quoi mettre en premier** ni **comment traiter une donnée peu fiable**. Or les défauts observés sont de ce second ordre :

- une carte de projet dont la frise recouvre le hash du commit ;
- « Réussite 0 % » après un seul déploiement (un échec sur un) ;
- la cause d'un échec (variables manquantes) affichée mais sans le geste pour la corriger au même endroit ;
- six lignes identiques « jeu-aris · En ligne » dans l'activité ;
- un message GitHub rédigé pour l'opérateur et non pour l'utilisateur.

## Cinq règles produit (en plus de l'ADR-0019 §1 à §3)

1. **L'action avant l'information.** Ce qui demande une décision (échec, certificat, quota) passe avant les chiffres. Un échec affiche sa cause **et** le geste qui le corrige, au même endroit.
2. **Des données honnêtes.** Une valeur non mesurée s'écrit « Non mesuré », jamais 0. Un taux calculé sur trop peu d'observations s'écrit « — » avec le nombre d'observations (seuil : `MIN_RELIABLE_FINISHED`, 3).
3. **Une action principale par écran** (déjà dans l'ADR-0019 §3) : s'applique aussi aux alertes — un bouton plein, les autres secondaires.
4. **Ne pas répéter.** Des événements identiques et consécutifs se regroupent (`lib/activity-group.ts`).
5. **Le langage de l'utilisateur.** Aucune consigne d'opérateur affichée à un client (`client-wording` en garde-fou) ; un message d'erreur dit ce qui s'est passé, ce qui n'a pas changé, et quoi faire.

## Rattachement à la roadmap

| Roadmap | Contribution de ce document |
|---|---|
| Lot 2 · écran 1 (page projet) | Plan `02` : styliser la bannière d'échec. À ajouter : **ajout des variables manquantes sur place** puis « Enregistrer et relancer » (diagnostic déjà calculé, `Diagnosis`). Voir l'issue de suivi. |
| Lot 2 · écran 2 (vue d'ensemble) | Audit puis plan **avant** toute refonte (règle 2 de la roadmap). Pistes : alertes et usage en colonne latérale, message du dernier commit sur la carte. Les corrections de cette PR ne sont **pas** la refonte : elles ne changent ni la structure ni les composants. |
| Lot 2 · écran 3 (création de projet) | Audit puis plan. Piste : aperçu de la détection (stack, commandes, port, adresse) avant publication. |
| Lot 3 (états transverses) | Les règles 2 et 4 s'appliquent aux états « non mesuré », vide et regroupé. |
| Lot 4 (mesure) | Ajouter : temps jusqu'au premier site en ligne ; part des échecs corrigés sans ticket. |

## Ce que ce document ne fait pas

- Il ne change ni tokens, ni thème, ni typographie.
- Il ne crée pas de nouvelle primitive : les écrans nouveaux s'appuient sur celles du lot 1.
- Il ne décide pas du thème sombre (tranché : clair unique, #220).
- Il n'affirme pas qu'une maquette est meilleure qu'un écran existant : seul un essai avec 3 à 5 utilisateurs le montrera.

## Limites

Les observations viennent d'un parcours local (sans GitHub, Coolify ni e-mail) et de captures du tableau de bord réel. Aucune donnée d'usage, aucun retour d'utilisateur.
