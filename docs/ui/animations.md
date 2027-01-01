# Animations / démos UI (portail marketing)

Ce document décrit les animations et démos interactives du portail public (accueil) : comportement, accessibilité, et points de modification. Il ne concerne pas la console Axiom.

> Règle globale : sous `prefers-reduced-motion: reduce`, les animations sont désactivées/figées (voir `portail/src/app/globals.css`).

## 1) Démo animée « déploiement » (composant disponible)

- **Composant** : `portail/src/components/marketing/deploy-demo.tsx`
- **Styles / keyframes** : `portail/src/app/globals.css` (bloc « Démonstration de déploiement »).
- **Nature** : animation CSS pure (boucle ~10 s), données fictives.
- **États affichés** : `En attente → Analyse → Provisionnement → Construction → Déploiement → En ligne` (alignés sur la machine de déploiement documentée).
- **Contrôle** : bouton pause/reprise (`aria-pressed`, `data-paused="true"`).
- **Reduced motion** : animations figées (règle globale `prefers-reduced-motion` dans `globals.css`).

```mermaid
stateDiagram-v2
    [*] --> EnAttente: 00:01
    EnAttente --> Analyse: 00:03
    Analyse --> Provisionnement: 00:08
    Provisionnement --> Construction: 00:14
    Construction --> Deploiement: 00:42
    Deploiement --> EnLigne: 00:48
    EnLigne --> EnAttente: boucle 10s
```

> Si ce composant est réutilisé sur une page publique, vérifier la cohérence avec les états réels (`queued/analyzing/provisioning/building/deploying/live/failed/cancelled`).

## 2) Révélation au scroll

- **Classe** : `.reveal-on-view` (sections/cartes marketing).
- **Styles** : `portail/src/app/globals.css`.
- **Comportement** : animé seulement si `prefers-reduced-motion: no-preference` et support `animation-timeline: view()` ; sinon contenu visible (fallback).
- **Accessibilité** : aucune information portée uniquement par l'animation.

## 3) Ligne de déploiement de l'accueil

- **Composant** : `portail/src/components/marketing/hero-line.tsx` (ruban partagé avec la console : `portail/src/components/project/deployment-line.tsx`).
- **Styles** : `.deployment-line-draw` dans `portail/src/app/globals.css`.
- **Comportement** : le ruban se trace une seule fois au chargement, du dépôt vers « En ligne » (moins de 2 s), puis reste immobile.
- **Reduced motion** : ruban complet dès l'affichage.
- **Accessibilité** : le ruban est décoratif ; les trois étapes sont écrites dessous.

## Checklist lors d'une modification

- [ ] L'animation ne porte pas l'information essentielle seule.
- [ ] `prefers-reduced-motion` désactive ou fige le mouvement.
- [ ] Contrôle pause/reprise si l'animation est continue (> 5 s) ou se répète.
- [ ] Focus clavier visible sur les contrôles.
- [ ] Pas de flash > 3 par seconde.
- [ ] Les états/labels restent cohérents avec le produit réel.
- [ ] Mettre à jour ce document si le comportement change.
