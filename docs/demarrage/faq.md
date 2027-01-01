---
title: Questions fréquentes
description: Réponses aux questions les plus courantes sur EFLEX.
sidebar:
  order: 99
---

## Général

**EFLEX remplace-t-il mon hébergeur ?**
EFLEX déploie et exploite vos applications sur votre propre infrastructure (Coolify). Vous gardez la main sur le serveur et les données.

**Quelles stacks sont supportées ?**
Le détecteur reconnaît de nombreux frameworks (Next.js, Nuxt, Vite, Astro, Svelte, React, Remix, Laravel, PHP, Python, Go, Node, et les dépôts avec leur propre `Dockerfile` ou `docker-compose.yml`). La compatibilité production se valide au cas par cas : voir la [matrice de support](https://github.com/digitaleflex/eflex.app/blob/main/docs/architecture/eflex/support-matrix.md).

**Puis-je déployer un monorepo ?**
Oui, avec sélection de l'application à déployer. Le multi-applications par projet est disponible derrière le drapeau `EFLEX_MULTI_APP`.

## Déploiement

**Mon déploiement échoue, que faire ?**
Consultez les [journaux](/guides/journaux-et-redeploiement/) et le [dépannage](/guides/depannage/). Vérifiez les variables d'environnement requises et relancez un déploiement.

**Les variables d'environnement sont-elles visibles après enregistrement ?**
Non, elles sont chiffrées et ne sont jamais réaffichées en clair.

**Puis-je utiliser mon propre Dockerfile ?**
Oui. Un dépôt qui fournit son propre `Dockerfile` ou `docker-compose.yml` est déployé tel quel.

## Facturation et données

**Où sont stockées mes données ?**
Sur le serveur que vous exploitez (base PostgreSQL, volumes). EFLEX chiffre les variables d'environnement et ne renvoie jamais leurs valeurs.

**Y a-t-il un SLA ?**
Pas de SLA contractuel à ce jour ; la disponibilité cible est best effort. Voir les [niveaux d'incident](https://github.com/digitaleflex/eflex.app/blob/main/docs/operations/astreinte-incidents.md).