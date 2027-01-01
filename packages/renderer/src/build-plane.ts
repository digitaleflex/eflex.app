/**
 * Build Plane (EPRO-07).
 *
 * Sépare la construction d'images Docker du déploiement :
 *   1. `buildPlane(plan, ctx)` génère un manifeste de build déterministe
 *      (Dockerfile, contexte, digest d'image immuable).
 *   2. `deployBuiltImage(plan, manifest, ctx)` déploie une image déjà construite
 *      sans la reconstruire.
 *
 * Le digest d'image est calculé à partir du contenu du BuildPlan et du
 * Dockerfile généré : deux plans identiques produisent le même digest,
 * permettant de réutiliser une image existante sans rebuild.
 *
 * Aucun secret n'apparaît ici : seules les valeurs publiques `buildEnv` /
 * `buildArgs` peuvent figurer dans le Dockerfile.
 */

import { createHash } from 'node:crypto';
import type { BuildPlan } from '../../detector/src/types.js';
import { generateDockerfile } from './dockerfile.js';
import { renderStack } from './render.js';
import type { RenderContext } from './types.js';

/** Résultat de la phase de build : tout ce qu'il faut pour construire l'image. */
export interface BuildManifest {
  /** Identifiant de build immuable : `sha256:<hex>` calculé depuis le plan + Dockerfile. */
  imageDigest: string;
  /** Tag complet de l'image : `eflex/<projectId>@sha256:<hex>`. */
  imageTag: string;
  /** Dockerfile généré (null si le dépôt fournit son propre Dockerfile/compose). */
  dockerfile: string | null;
  /** Fichiers du contexte de build (Dockerfile, nginx/default.conf, .env.example…). */
  buildContext: Record<string, string>;
  /** Port exposé par l'image. */
  port: number;
  /** Commande de démarrage de l'image. */
  startCommand: string | null;
  /** Variables d'environnement de build publiques. */
  buildEnv: Record<string, string>;
  /** Arguments de build Docker publics. */
  buildArgs: Record<string, string>;
  /** Avertissements (ex. buildArgs détectés, port personnalisé). */
  warnings: string[];
  /** Timestamp de génération du manifeste. */
  generatedAt: string;
}

/** Contexte de construction du Build Plane. */
export interface BuildContext {
  projectId: string;
  /** Registre/image de base, ex. `eflex/mon-projet`. Si absent, `eflex/<projectId>`. */
  imageBase?: string;
  domain?: string;
  env?: Record<string, string>;
  network?: string;
}

/** Résultat de déploiement d'une image déjà construite. */
export interface DeployResult {
  imageTag: string;
  compose: string;
  files: Record<string, string>;
  envTemplate: string;
  portsExposes: number;
  services: string[];
  persistentVolumes: Array<{ name: string; mountPath: string }>;
  warnings: string[];
}

/**
 * Calcule le digest immuable d'une image à partir du BuildPlan et du Dockerfile.
 * Deux plans identiques produisent le même digest → réutilisation de l'image
 * existante sans rebuild.
 */
function computeImageDigest(
  projectId: string,
  plan: BuildPlan,
  dockerfile: string | null,
): string {
  const hash = createHash('sha256');
  hash.update(projectId);
  hash.update('\n');
  hash.update(JSON.stringify(plan, Object.keys(plan).sort()));
  hash.update('\n');
  hash.update(dockerfile ?? '');
  return `sha256:${hash.digest('hex')}`;
}

/**
 * Génère un manifeste de build déterministe à partir d'un BuildPlan.
 *
 * Le manifeste contient tout ce qu'il faut pour construire l'image Docker :
 * Dockerfile, contexte de build, variables d'environnement publiques,
 * arguments de build, port exposé, commande de démarrage.
 *
 * L'image n'est pas construite ici : seule la préparation des artefacts est
 * effectuée. La construction effective est déléguée à l'orchestrateur (Coolify
 * ou un pipeline CI séparé).
 */
export function buildPlane(plan: BuildPlan, ctx: BuildContext): BuildManifest {
  const imageBase = ctx.imageBase ?? `eflex/${ctx.projectId}`;
  const dockerfile = generateDockerfile(plan);

  // Pour un dépôt avec son propre Dockerfile/compose, le build est opaque :
  // le digest est calculé depuis le plan seul (le Dockerfile du dépôt fait foi).
  const digestSource = plan.framework === 'docker' || plan.framework === 'compose'
    ? null
    : dockerfile;

  const imageDigest = computeImageDigest(ctx.projectId, plan, digestSource);
  const imageTag = `${imageBase}@${imageDigest}`;

  // Contexte de build : fichiers à fournir au moteur de construction.
  const buildContext: Record<string, string> = {};
  if (dockerfile) {
    buildContext['Dockerfile'] = dockerfile;
  }

  // Rendu du compose pour les fichiers annexes (nginx/default.conf, etc.).
  const renderCtx: RenderContext = {
    projectId: ctx.projectId,
    image: imageTag,
    domain: ctx.domain,
    network: ctx.network ?? 'proxy',
  };
  const rendered = renderStack(plan, renderCtx);
  for (const [name, content] of Object.entries(rendered.files)) {
    buildContext[name] = content;
  }

  const ports = rendered.metadata.ports;
  const port = ports.web ?? ports.app ?? plan.port;

  const warnings: string[] = [...rendered.metadata.warnings];
  if (plan.buildArgs && Object.keys(plan.buildArgs).length > 0) {
    warnings.push(
      `Arguments de build détectés : ${Object.keys(plan.buildArgs).join(', ')}. ` +
        'Ces valeurs sont figées dans l\'image au moment du build.',
    );
  }

  return {
    imageDigest,
    imageTag,
    dockerfile,
    buildContext,
    port,
    startCommand: plan.start ?? null,
    buildEnv: plan.buildEnv ?? {},
    buildArgs: plan.buildArgs ?? {},
    warnings,
    generatedAt: new Date().toISOString(),
  };
}

/**
 * Déploie une image déjà construite (digest connu) sans la reconstruire.
 *
 * Utilise le BuildManifest et le BuildPlan original pour générer les artefacts
 * de déploiement (compose, fichiers, variables d'environnement) en référenceant
 * l'image par son digest immuable. L'orchestrateur (Coolify) démarre le
 * conteneur depuis cette image sans passer par une étape de build.
 */
export function deployBuiltImage(
  plan: BuildPlan,
  manifest: BuildManifest,
  ctx: BuildContext,
): DeployResult {
  const imageTag = manifest.imageTag;

  const renderCtx: RenderContext = {
    projectId: ctx.projectId,
    image: imageTag,
    domain: ctx.domain,
    network: ctx.network ?? 'proxy',
  };
  const rendered = renderStack(plan, renderCtx);

  const ports = rendered.metadata.ports;
  const portsExposes = ports.web ?? ports.app ?? manifest.port;

  const persistentVolumes = rendered.metadata.volumes.map((name) => ({
    name,
    mountPath: `/app/${name.replace(`eflex-${ctx.projectId}_`, '')}`,
  }));

  return {
    imageTag,
    compose: rendered.compose,
    files: rendered.files,
    envTemplate: rendered.envTemplate,
    portsExposes,
    services: rendered.metadata.services,
    persistentVolumes,
    warnings: [...rendered.metadata.warnings, ...manifest.warnings],
  };
}

/**
 * Vérifie si une image construite précédemment peut être réutilisée pour un
 * nouveau BuildPlan. Retourne `true` si le digest calculé correspond à
 * l'image existante (pas de rebuild nécessaire).
 */
export function canReuseImage(
  existingDigest: string,
  plan: BuildPlan,
  ctx: BuildContext,
): boolean {
  const dockerfile = generateDockerfile(plan);
  const digestSource = plan.framework === 'docker' || plan.framework === 'compose'
    ? null
    : dockerfile;
  const digest = computeImageDigest(ctx.projectId, plan, digestSource);
  return existingDigest === digest;
}
