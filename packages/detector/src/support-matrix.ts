/**
 * Matrice de support certifiée (EPRO-02).
 *
 * Chaque framework détectable par le détecteur est associé à :
 * - `status` : niveau de confiance du support (certified / partial / unsupported)
 * - `fixture` : nom de la fixture de test qui prouve la détection
 * - `expectedDeployability` : déployabilité attendue pour cette fixture
 * - `notes` : limitations ou précisions d'exploitation
 *
 * Le test `support-matrix.test.ts` vérifie automatiquement que chaque entrée
 * de la matrice correspond à une détection réelle et valide.
 */

import type { BuildPlanDeployability, Framework } from './types.js';

export interface SupportEntry {
  framework: Framework;
  /** Niveau de certification du support sur le chemin portail/Coolify. */
  status: 'certified' | 'partial' | 'unsupported';
  /** Nom de la fixture de test qui prouve la détection. */
  fixture: string;
  /** Déployabilité attendue pour cette fixture. */
  expectedDeployability: BuildPlanDeployability;
  /** Limites ou précisions d'exploitation (affichées dans l'UI). */
  notes?: string[];
}

export const SUPPORT_MATRIX: SupportEntry[] = [
  // --- Frameworks JavaScript / TypeScript générés (Nixpacks/Railpack) ---
  {
    framework: 'nextjs',
    status: 'certified',
    fixture: 'nextjs',
    expectedDeployability: 'single-service-generated',
    notes: [
      'Recommandé : activer `output: "standalone"` dans next.config pour un démarrage optimisé.',
      'Le port du script `start` est aligné sur le plan (ex. `next start -p 30000`).',
    ],
  },
  {
    framework: 'nuxt',
    status: 'certified',
    fixture: 'nuxt',
    expectedDeployability: 'single-service-generated',
  },
  {
    framework: 'astro',
    status: 'certified',
    fixture: 'astro',
    expectedDeployability: 'single-service-generated',
  },
  {
    framework: 'vite',
    status: 'certified',
    fixture: 'vite',
    expectedDeployability: 'single-service-generated',
  },
  {
    framework: 'svelte',
    status: 'certified',
    fixture: 'svelte',
    expectedDeployability: 'single-service-generated',
  },
  {
    framework: 'remix',
    status: 'certified',
    fixture: 'remix',
    expectedDeployability: 'single-service-generated',
  },
  {
    framework: 'solidstart',
    status: 'certified',
    fixture: 'solidstart',
    expectedDeployability: 'single-service-generated',
  },
  {
    framework: 'redwoodjs',
    status: 'certified',
    fixture: 'redwoodjs',
    expectedDeployability: 'single-service-generated',
  },
  {
    framework: 'react',
    status: 'certified',
    fixture: 'react-cra',
    expectedDeployability: 'single-service-generated',
    notes: ['Détecté via `react-scripts` dans `package.json`.'],
  },
  {
    framework: 'node',
    status: 'certified',
    fixture: 'express',
    expectedDeployability: 'single-service-generated',
    notes: [
      'Détecté via dépendance serveur HTTP (express, fastify, koa, hono) ou `@nestjs/core`.',
      'Fallback : `package.json` présent sans framework connu → commande de démarrage à confirmer.',
    ],
  },

  // --- PHP ---
  {
    framework: 'laravel',
    status: 'certified',
    fixture: 'laravel-full',
    expectedDeployability: 'single-service-generated',
    notes: [
      'Plan mono-service (serveur web Laravel) pour un déploiement automatique.',
      'Queue, scheduler et stockage partagé nécessitent un `docker-compose.yml` fourni (voie D1).',
    ],
  },
  {
    framework: 'php',
    status: 'certified',
    fixture: 'php-generic',
    expectedDeployability: 'single-service-generated',
    notes: ['Serveur PHP intégré (`php -S`) utilisé pour démarrer.'],
  },

  // --- Python ---
  {
    framework: 'python',
    status: 'certified',
    fixture: 'fastapi',
    expectedDeployability: 'single-service-generated',
    notes: [
      'FastAPI, Flask et Django détectés via `requirements.txt`, `pyproject.toml` ou `Pipfile`.',
      'Point d\'entrée à confirmer si aucun framework reconnu.',
    ],
  },

  // --- Go ---
  {
    framework: 'go',
    status: 'certified',
    fixture: 'go-app',
    expectedDeployability: 'single-service-generated',
    notes: [
      'Détecté via `go.mod`. Plusieurs points d’entrée `cmd/*/main.go` entraînent un avertissement.',
    ],
  },

  // --- Statique ---
  {
    framework: 'static',
    status: 'certified',
    fixture: 'static',
    expectedDeployability: 'single-service-generated',
    notes: ['Servie par nginx via le runtime `static@1`.'],
  },

  // --- Fournis par le dépôt ---
  {
    framework: 'docker',
    status: 'certified',
    fixture: 'dockerfile',
    expectedDeployability: 'dockerfile-provided',
    notes: ['Build opaque : l’utilisateur fournit le Dockerfile, la plateforme ne le génère pas.'],
  },
  {
    framework: 'compose',
    status: 'certified',
    fixture: 'compose-root',
    expectedDeployability: 'compose-provided',
    notes: [
      'Le fichier compose fait foi : la plateforme ne modifie ni services, ni commandes, ni volumes.',
      'Les labels Traefik (`websecure`) doivent être déclarés dans le compose.',
    ],
  },

  // --- Configuration explicite ---
  {
    framework: 'eflex-config',
    status: 'certified',
    fixture: 'eflex-config',
    expectedDeployability: 'single-service-generated',
    notes: ['`eflex.json` remplace la détection automatique.'],
  },
];

/**
 * Retourne l’entrée de matrice pour un framework donné.
 */
export function supportFor(framework: Framework): SupportEntry | undefined {
  return SUPPORT_MATRIX.find((entry) => entry.framework === framework);
}

/**
 * Tous les frameworks certifiés (statut `certified`).
 */
export function certifiedFrameworks(): Framework[] {
  return SUPPORT_MATRIX
    .filter((entry) => entry.status === 'certified')
    .map((entry) => entry.framework);
}

/**
 * Tous les frameworks en support partiel.
 */
export function partialFrameworks(): Framework[] {
  return SUPPORT_MATRIX
    .filter((entry) => entry.status === 'partial')
    .map((entry) => entry.framework);
}

/**
 * Tous les frameworks non supportés.
 */
export function unsupportedFrameworks(): Framework[] {
  return SUPPORT_MATRIX
    .filter((entry) => entry.status === 'unsupported')
    .map((entry) => entry.framework);
}

/**
 * Nombre total de frameworks référencés dans la matrice.
 */
export function matrixSize(): number {
  return SUPPORT_MATRIX.length;
}
