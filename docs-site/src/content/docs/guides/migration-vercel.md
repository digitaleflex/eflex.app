---
title: Migrer depuis Vercel
description: Parcours recommandé pour migrer une application hébergée sur Vercel vers EFLEX.
sidebar:
  order: 99
---

Ce guide est un résumé du playbook interne. Les étapes détaillées et la validation se trouvent dans le dépôt (`docs/operations/migration-domaines-sans-coupure.md`, `docs/operations/migration-clients-2027.md`).

## Étapes

1. **Inventaire** : liste des projets, variables d'environnement, domaines, bases de données et cron jobs.
2. **Préparation** : créer le projet dans EFLEX, connecter le dépôt GitHub, renseigner les variables d'environnement.
3. **Premier déploiement** : vérifier que l'application répond sur `<slug>.eflex.app`.
4. **Bascule DNS sans coupure** : réduire le TTL, pointer le domaine vers EFLEX, garder Vercel actif le temps de la propagation, puis couper Vercel.
5. **Vérification** : TLS valide, journaux propres, sauvegarde des données si applicable.
6. **Nettoyage** : supprimer le projet Vercel après validation.

## Points d'attention

- Les variables d'environnement doivent être recréées dans EFLEX (elles ne sont pas importées automatiquement).
- Les bases de données managées Vercel/externes doivent être migrées séparément (voir [bases de données](/guides/bases-de-donnees/)).
- Un rollback d'image ne restaure pas les bases ni les volumes.