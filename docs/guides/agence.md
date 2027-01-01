---
title: Gérer un portefeuille de clients (agence)
description: Organisation, projets et rapports pour les comptes agence.
sidebar:
  order: 99
---

## Organisation par client

Chaque client peut être représenté par une organisation distincte, avec ses propres projets, membres et facturation. L'agence bascule de contexte via le sélecteur d'organisation.

## Vue d'ensemble

Le tableau de bord affiche un résumé par organisation : projets, déploiements récents, statut. Un rapport mensuel imprimable est disponible par site.

## Bonnes pratiques

- Un projet par application cliente, avec son propre domaine.
- Variables d'environnement et bases de données isolées par projet.
- Inviter les membres clients avec le rôle adapté (lecture seule si besoin).
- Suivre les déploiements et les incidents par projet.

## Limites actuelles

Le modèle « entité Client » dédié (au-delà de l'organisation) est à l'étude. Voir la [proposition d'architecture agence/client](https://github.com/digitaleflex/eflex.app/blob/main/docs/architecture/eflex/agency-client-model.md).