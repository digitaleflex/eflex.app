function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function safeMiddlewareId(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-+|-+$/g, '') || 'host';
}

/** Valeurs par défaut de protection anti-abus (issue #345). */
export const DEFAULT_RATE_LIMIT = { average: 100, burst: 200 } as const;
/** Limite de requêtes simultanées par routeur (anti-saturation). */
export const DEFAULT_IN_FLIGHT = { amount: 100 } as const;

export type TraefikRateLimit = { average?: number; burst?: number; period?: string } | false;
export type TraefikInFlightReq = { amount?: number } | false;

export type TraefikLabelOptions = {
  entrypoint?: string;
  certResolver?: string;
  middlewares?: string[];
  /** Limite de débit (désactivable avec `false`). Activée par défaut. */
  rateLimit?: TraefikRateLimit;
  /** Limite de requêtes simultanées (désactivable avec `false`). Activée par défaut. */
  inFlightReq?: TraefikInFlightReq;
};

/** Quand les deux variantes sont présentes, redirige `www.hôte` vers `hôte` (HTTPS). */
function apexRedirectMiddlewares(routerId: string, hosts: readonly string[]): { names: string[]; labels: string[] } {
  const set = new Set(hosts.map((h) => h.toLowerCase()));
  const names: string[] = [];
  const labels: string[] = [];
  for (const host of hosts) {
    const lower = host.toLowerCase();
    if (!lower.startsWith('www.')) continue;
    const apex = lower.slice(4);
    if (!apex || !set.has(apex)) continue;
    const name = `${routerId}-redir-${safeMiddlewareId(apex)}`;
    names.push(name);
    labels.push(
      `traefik.http.middlewares.${name}.redirectregex.regex=^https?://${escapeRegex(lower)}/(.*)`,
      `traefik.http.middlewares.${name}.redirectregex.replacement=https://${apex}/\${1}`,
      `traefik.http.middlewares.${name}.redirectregex.permanent=true`,
    );
  }
  return { names, labels };
}

function abuseProtectionMiddlewares(routerId: string, traefik?: TraefikLabelOptions): { names: string[]; labels: string[] } {
  const names: string[] = [];
  const labels: string[] = [];

  const rateLimit = traefik?.rateLimit;
  if (rateLimit !== false) {
    const average = Math.max(1, Math.floor(rateLimit?.average ?? DEFAULT_RATE_LIMIT.average));
    const burst = Math.max(1, Math.floor(rateLimit?.burst ?? DEFAULT_RATE_LIMIT.burst));
    const period = rateLimit?.period ?? '1s';
    const name = `${routerId}-ratelimit`;
    names.push(name);
    labels.push(
      `traefik.http.middlewares.${name}.ratelimit.average=${average}`,
      `traefik.http.middlewares.${name}.ratelimit.burst=${burst}`,
      `traefik.http.middlewares.${name}.ratelimit.period=${period}`,
    );
  }

  const inFlight = traefik?.inFlightReq;
  if (inFlight !== false) {
    const amount = Math.max(1, Math.floor(inFlight?.amount ?? DEFAULT_IN_FLIGHT.amount));
    const name = `${routerId}-inflight`;
    names.push(name);
    labels.push(`traefik.http.middlewares.${name}.inflightreq.amount=${amount}`);
  }

  return { names, labels };
}

export function traefikLabels(
  projectId: string,
  serviceName: string,
  domain: string | readonly string[],
  port: number,
  network: string,
  traefik?: TraefikLabelOptions,
): string[] {
  const entrypoint = traefik?.entrypoint ?? 'websecure';
  const certResolver = traefik?.certResolver ?? 'letsencrypt';
  const routerId = `${projectId}-${serviceName}`;
  const hosts = [...new Set((Array.isArray(domain) ? domain : [domain]).map((host) => host.trim()).filter((host) => host.length > 0))];
  const hostRule = hosts.map((host) => `Host(\`${host}\`)`).join(' || ');

  const redirect = apexRedirectMiddlewares(routerId, hosts);
  const protection = abuseProtectionMiddlewares(routerId, traefik);
  // Protection d'abord (rejette tôt), puis redirections, puis middlewares appelant (auth/ipallowlist).
  const middlewares = [...protection.names, ...redirect.names, ...(traefik?.middlewares ?? [])];

  const labels = [
    'traefik.enable=true',
    `traefik.docker.network=${network}`,
    `traefik.http.routers.${routerId}.rule=${hostRule}`,
    `traefik.http.routers.${routerId}.entrypoints=${entrypoint}`,
    `traefik.http.routers.${routerId}.tls=true`,
    `traefik.http.routers.${routerId}.tls.certresolver=${certResolver}`,
    `traefik.http.services.${routerId}.loadbalancer.server.port=${port}`,
    ...protection.labels,
    ...redirect.labels,
  ];

  if (middlewares.length > 0) {
    labels.push(`traefik.http.routers.${routerId}.middlewares=${middlewares.join(',')}`);
  }

  return labels;
}