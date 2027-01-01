---
title: Glossaire
description: Termes utilisés dans EFLEX.
sidebar:
  order: 99
---

**BuildPlan** — plan de build déterministe produit par le détecteur à partir d'un dépôt.

**Control Plane** — le portail Next.js qui orchestre les déploiements (API, worker, Prisma).

**Coolify** — moteur de déploiement et de runtime utilisé par le portail.

**Détecteur** — analyse statique d'un dépôt pour produire un `BuildPlan`.

**Organisation** — espace de travail multi-utilisateur (tenant) dans Better Auth ; chaque projet appartient à une organisation.

**Renderer** — composant qui transforme un `BuildPlan` en artefacts de déploiement (compose, nginx, env).

**Worker** — processus qui traite les jobs BullMQ et pilote Coolify.

**Webhook** — notification HTTP envoyée par GitHub ou Resend au portail (`/api/webhooks/...`).