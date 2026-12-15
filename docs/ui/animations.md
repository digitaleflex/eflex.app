# Animations / démos UI (portail marketing)

Ce document décrit les animations et démos interactives du portail public (accueil) : comportement, accessibilité, et points de modification. Il ne concerne pas la console Axiom.

> Règle globale : sous `prefers-reduced-motion: reduce`, les animations sont désactivées/figées (voir `portail/src/app/globals.css`).

## 1) Démo « parcours de déploiement » (accueil, utilisée)

- **Composant** : `portail/src/components/marketing/journey-demo.tsx`
- **Logique de séquence** : `portail/src/lib/journey-demo.ts` (`nextStep`, `stepStatus`, `resultVisible`, `SEQUENCE_INTERVAL_MS`, `STEP_IDS`).
- **Utilisation** : importée par `portail/src/app/page.tsx` (`<JourneyDemo />`).
- **Nature** : démonstration illustrative (dépôt/domaine/état fictifs), aucune action réelle ni appel API.
- **Comportement** :
  - au chargement, détecte `prefers-reduced-motion: reduce` ; si non réduit, lance une seule passe automatique (`playing=true`) ;
  - avance par minuterie (`SEQUENCE_INTERVAL_MS`) puis s'arrête à la dernière étape (pas de boucle) ;
  - clic sur une étape = sélection manuelle et arrêt de l'auto-lecture (`setPlaying(false)`) ;
  - bouton « Rejouer » visible quand la séquence est terminée ou arrêtée (et masqué en réduction de mouvement).
- **Accessibilité** : boutons d'étape avec `aria-pressed`, libellés `sr-only` pour l'état (terminée/affichée/à venir), focus visible, contenu textuel lisible sans animation, `motion-reduce:transition-none`, pas de boucle infinie.
- **Étapes affichées** : Analyse du projet → Préparation du build → Orchestration → Production. Le panneau « Résultat en production » devient visible selon `resultVisible(active)`.

```mermaid
flowchart LR
    A[Analyse du projet] --> B[Préparation du build]
    B --> C[Orchestration]
    C --> D[Production]
    D --> R[Résultat en production visible]
```

Pour modifier :
- contenu des étapes : tableaux `STEPS` / `FILES` et rendu `StepDetail` dans `journey-demo.tsx` ;
- timing/séquence : `SEQUENCE_INTERVAL_MS` et helpers dans `portail/src/lib/journey-demo.ts` ;
- garder le texte honnête (« illustratif », pas de promesse de déploiement réel).

## 2) Démo animée « déploiement » (composant disponible)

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

## 3) Défilé des technologies (marquee)

- **Composant** : `portail/src/components/marketing/tech-marquee.tsx`
- **Styles / keyframes** : `portail/src/app/globals.css` (bloc « Défilé des technologies »), `@keyframes tech-marquee`.
- **Comportement** : deux rangées en défilement horizontal continu (la seconde inversée) ; liste dupliquée pour boucle sans à-coup ; copie dupliquée `aria-hidden`.
- **Contrôle** : bouton pause/reprise (`aria-pressed`) ; pause aussi au survol et au `focus-within`.
- **Contenu** : `STACKS` (technologies réellement détectées/prises en charge). `soon: true` = pastille « Bientôt » (retirer uniquement quand le support réel existe).
- **Accessibilité** : pause possible (WCAG 2.2.2), nom de liste `aria-label`, copie cachée aux lecteurs d'écran.
- **Reduced motion** : animation désactivée/figée via règles globales.

## 4) Révélation au scroll

- **Classe** : `.reveal-on-view` (sections/cartes marketing).
- **Styles** : `portail/src/app/globals.css`.
- **Comportement** : animé seulement si `prefers-reduced-motion: no-preference` et support `animation-timeline: view()` ; sinon contenu visible (fallback).
- **Accessibilité** : aucune information portée uniquement par l'animation.

## Checklist lors d'une modification

- [ ] L'animation ne porte pas l'information essentielle seule.
- [ ] `prefers-reduced-motion` désactive ou fige le mouvement.
- [ ] Contrôle pause/reprise si l'animation est continue (> 5 s) ou se répète.
- [ ] Focus clavier visible sur les contrôles.
- [ ] Pas de flash > 3 par seconde.
- [ ] Les états/labels restent cohérents avec le produit réel.
- [ ] Mettre à jour ce document si le comportement change.
