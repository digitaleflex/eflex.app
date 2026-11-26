import type { BuildPlan } from '../../detector/src/types.js';
import { RenderError } from './errors.js';

/**
 * BuildPlan → Dockerfile déterministe (issue 02).
 * Retourne `null` pour `framework === 'docker'` : c'est le Dockerfile du dépôt
 * qui fait foi, Eflex n'en génère pas.
 *
 * Aucun secret n'est écrit : seules les valeurs publiques `buildEnv` /
 * `buildArgs` (validées) peuvent apparaître, et jamais les variables runtime.
 */
const SAFE = /^[^\r\n]*$/;
const ENV_KEY = /^[A-Za-z_][A-Za-z0-9_]*$/;

function safe(value: string, label: string): string {
  if (!SAFE.test(value)) {
    throw new RenderError(`${label} contient un saut de ligne ou un caractère de contrôle.`);
  }
  return value;
}

function runtimeVersion(runtime: string, prefix: string, fallback: string): string {
  if (!runtime.startsWith(prefix)) return fallback;
  const value = runtime.slice(prefix.length).trim();
  return /^[A-Za-z0-9._-]+$/.test(value) ? safe(value, 'runtime') : fallback;
}

function jsBaseImage(plan: BuildPlan): string {
  if (plan.packageManager === 'bun') {
    const version = plan.packageManagerVersion;
    if (version && /^[A-Za-z0-9._-]+$/.test(version)) {
      return `oven/bun:${safe(version, 'bun')} -alpine`.replace(' -alpine', '-alpine');
    }
    return 'oven/bun:1-alpine';
  }
  const r = plan.runtime || '';
  if (r.startsWith('node@')) return `node:${runtimeVersion(r, 'node@', '22')}-alpine`;
  return 'node:22-alpine';
}

function baseImage(plan: BuildPlan): string {
  const r = plan.runtime || '';
  if (plan.packageManager === 'bun') return jsBaseImage(plan);
  if (r.startsWith('node@')) return `node:${runtimeVersion(r, 'node@', '22')}-alpine`;
  if (r.startsWith('php@')) return `php:${runtimeVersion(r, 'php@', '8.3')}-fpm-alpine`;
  if (r.startsWith('python@')) return `python:${runtimeVersion(r, 'python@', '3.12')}-slim`;
  return 'node:22-alpine';
}

const STATIC_FRAMEWORKS = new Set(['static', 'vite', 'svelte', 'astro', 'react']);

function publicEnvLines(plan: BuildPlan): string[] {
  const lines: string[] = [];
  for (const [key, value] of Object.entries(plan.buildArgs ?? {})) {
    if (!ENV_KEY.test(key)) throw new RenderError(`Nom de buildArg invalide : "${key}".`);
    safe(value, `buildArg ${key}`);
    lines.push(`ARG ${key}=${value}`);
  }
  for (const [key, value] of Object.entries(plan.buildEnv ?? {})) {
    if (!ENV_KEY.test(key)) throw new RenderError(`Nom de buildEnv invalide : "${key}".`);
    safe(value, `buildEnv ${key}`);
    lines.push(`ENV ${key}=${value}`);
  }
  return lines;
}

function shell(command: string | undefined, keyword: 'RUN' | 'CMD'): string | null {
  if (!command) return null;
  return `${keyword} ${safe(command, keyword)}`;
}

export function generateDockerfile(plan: BuildPlan): string | null {
  if (plan.framework === 'docker' || plan.framework === 'compose') return null;

  const lines: string[] = [
    '# Généré par @eflex/renderer à partir du BuildPlan — ne pas modifier.',
    '# Détection → plan → Dockerfile / compose → déploiement.',
  ];

  if (STATIC_FRAMEWORKS.has(plan.framework)) {
    lines.push(`FROM ${jsBaseImage(plan)} AS assets`);
    lines.push('WORKDIR /app');
    lines.push('COPY . .');
    const install = shell(plan.install, 'RUN');
    const build = shell(plan.build, 'RUN');
    if (install) lines.push(install);
    if (build) lines.push(build);
    lines.push('');
    lines.push('FROM nginx:1.27-alpine');
    // Sans build, ce sont les fichiers du dépôt qui sont publiés tels quels.
    const publishDir = plan.publish ?? (plan.build ? 'dist' : '.');
    lines.push(`COPY --from=assets /app/${publishDir} /usr/share/nginx/html`);
    lines.push(
      "RUN if [ ! -e /usr/share/nginx/html/index.html ] && [ ! -e /usr/share/nginx/html/index.htm ]; then " +
        "f=$(find /usr/share/nginx/html -maxdepth 1 -type f \\( -iname 'index.html' -o -iname 'index.htm' -o -iname 'index.xhtml' \\) | head -n 1); " +
        'if [ -z "$f" ]; then c=$(find /usr/share/nginx/html -maxdepth 1 -type f \\( -iname \'*.html\' -o -iname \'*.htm\' -o -iname \'*.xhtml\' \\) | wc -l); ' +
        "if [ \"$c\" -eq 1 ]; then f=$(find /usr/share/nginx/html -maxdepth 1 -type f \\( -iname '*.html' -o -iname '*.htm' -o -iname '*.xhtml' \\) | head -n 1); fi; fi; " +
        'if [ -n "$f" ]; then cp "$f" /usr/share/nginx/html/index.html; fi; ' +
        'fi',
    );
    lines.push('EXPOSE 80');
    lines.push('');
    return lines.join('\n') + '\n';
  }

  if (plan.framework === 'go') {
    const goVersion = runtimeVersion(plan.runtime, 'go@', '1.22');
    lines.push(`FROM golang:${goVersion}-alpine AS build`);
    lines.push('WORKDIR /src');
    lines.push('COPY . .');
    const install = shell(plan.install, 'RUN');
    if (install) lines.push(install);
    const buildCmd = plan.build ? safe(plan.build, 'RUN') : 'go build -o app .';
    lines.push(`RUN CGO_ENABLED=0 GOOS=linux ${buildCmd}`);
    lines.push('');
    lines.push('FROM alpine:3.20');
    lines.push('WORKDIR /app');
    lines.push('RUN apk add --no-cache ca-certificates');
    lines.push('COPY --from=build /src/app ./app');
    lines.push(`EXPOSE ${plan.port}`);
    const start = shell(plan.start, 'CMD');
    if (start) lines.push(start);
    lines.push('');
    return lines.join('\n') + '\n';
  }

  const php = plan.framework === 'laravel' || plan.framework === 'php' || plan.runtime.startsWith('php@');
  const hasJsBuild = Boolean(plan.build && (php || STATIC_FRAMEWORKS.has(plan.framework)));

  if (hasJsBuild) {
    lines.push(`FROM ${jsBaseImage(plan)} AS assets`);
    lines.push('WORKDIR /app');
    lines.push('COPY . .');
    const build = shell(plan.build, 'RUN');
    if (build) lines.push(build);
    lines.push('');
  }

  lines.push(`FROM ${baseImage(plan)}`);
  lines.push(...publicEnvLines(plan));
  lines.push(`WORKDIR ${php ? '/var/www/html' : '/app'}`);
  lines.push('COPY . .');
  if (hasJsBuild) {
    lines.push('COPY --from=assets /app/public /var/www/html/public');
  }
  const install = shell(plan.install, 'RUN');
  if (install) lines.push(install);
  // Node/Next.js/Python : le build se fait dans l'image finale.
  // PHP et statique l'ont déjà fait dans l'étape `assets`.
  if (!hasJsBuild && plan.build) {
    const build = shell(plan.build, 'RUN');
    if (build) lines.push(build);
  }
  lines.push(`EXPOSE ${plan.port}`);
  const start = shell(plan.start, 'CMD');
  if (start) lines.push(start);
  lines.push('');

  return lines.join('\n') + '\n';
}
