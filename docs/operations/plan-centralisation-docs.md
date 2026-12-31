# Plan de centralisation de la documentation publique

Objectif : une seule source de vérité pour la documentation utilisateur — les routes
`/docs/*` du portail (`portail/src/app/docs/`). Le sous-domaine `docs.eflex.app`
(`docs-site/`, Astro Starlight) est retiré au profit de `eflex.app/docs`.

## 1. Inventaire actuel

### Portail `/docs/*` (12 pages)
`/docs`, `demarrage`, `concepts`, `deploiement`, `configuration`, `frameworks`,
`equipe-facturation`, `exploitation`, `securite`, `depannage`, `limites`, `glossaire`.

### Sous-domaine `docs-site` (18 pages)
- Démarrer : `premier-deploiement`, `connecter-github`, `faq`
- Comprendre : `detection`, `pipeline-deploiement`, `glossaire`
- Guides : `agence`, `bases-de-donnees`, `depannage`, `dockerfile-et-compose`, `domaines`, `journaux-et-redeploiement`, `migration-vercel`
- Référence : `etats-deploiement`, `frameworks`, `limites-et-capacites`, `variables-environnement`
- Accueil : `index.mdx`

## 2. Correspondances (contenu déjà couvert par le portail)

| docs-site | Portail équivalent | Action |
|---|---|---|
| `demarrer/premier-deploiement` | `/docs/demarrage` | Fusionner le contenu manquant, puis supprimer |
| `demarrer/connecter-github` | `/docs/configuration` (section GitHub) | Fusionner |
| `demarrer/faq` | `/docs` (hub) ou nouvelle page | Créer `/docs/faq` si besoin |
| `comprendre/detection` | `/docs/frameworks` | Fusionner |
| `comprendre/pipeline-deploiement` | `/docs/deploiement` | Fusionner |
| `comprendre/glossaire` | `/docs/glossaire` | Fusionner |
| `guides/depannage` | `/docs/depannage` | Fusionner |
| `guides/domaines` | `/docs/configuration` | Fusionner |
| `guides/bases-de-donnees` | `/docs/configuration` | Fusionner |
| `guides/dockerfile-et-compose` | `/docs/frameworks` | Fusionner |
| `guides/journaux-et-redeploiement` | `/docs/deploiement` | Fusionner |
| `guides/agence` | `/docs/equipe-facturation` | Fusionner |
| `guides/migration-vercel` | (aucun) | Créer `/docs/migration` |
| `reference/frameworks` | `/docs/frameworks` | Fusionner |
| `reference/etats-deploiement` | `/docs/codes-erreur` (nouveau) | Fusionner |
| `reference/limites-et-capacites` | `/docs/limites` | Fusionner |
| `reference/variables-environnement` | `/docs/configuration` | Fusionner |
| `index.mdx` | `/docs` (hub) | Fusionner |

## 3. Pages à créer dans le portail (écarts)

1. `/docs/faq` — questions fréquentes (depuis `demarrer/faq`).
2. `/docs/migration` — guide de migration (Vercel + autres).
3. Enrichir `/docs/equipe-facturation` avec le contenu billing détaillé.
4. Enrichir `/docs/depannage` avec la matrice d'erreurs de `reference/etats-deploiement`.

## 4. Étapes proposées

1. **Audit de contenu** : diff page par page, identifier le texte unique à porter.
2. **Création des pages manquantes** dans `portail/src/app/docs/` + entrées dans `docs-nav.ts`.
3. **Fusion** du contenu unique dans les pages existantes.
4. **Redirection** : `docs.eflex.app` → `eflex.app/docs` (301) côté Traefik/Coolify.
5. **Suppression** de `docs-site/` du dépôt (après validation).
6. **Mise à jour** des liens internes (portail, README, AGENTS.md, e-mails).

## 5. Risques

- Perte de SEO si la redirection 301 n'est pas en place avant suppression.
- Liens externes vers `docs.eflex.app` : la redirection couvre le cas.
- Build du portail : chaque nouvelle page est un composant React à maintenir (pas du Markdown). Coût de maintenance plus élevé qu'Astro/MDX.

## 6. Recommandation

Avant de supprimer `docs-site`, valider que le portail couvre 100 % du contenu.
Alternative : garder `docs-site` comme source Markdown et l'intégrer au portail via
un build step (MDX → React) pour éviter la duplication manuelle. À décider.

---

Plan rédigé le 31/12/2026. Aucune modification n'a été effectuée à ce stade.
EOF
echo done