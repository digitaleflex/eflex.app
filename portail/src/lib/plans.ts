export type PlanId = 'free' | 'starter' | 'pro' | 'agency'

export interface Plan {
  id: PlanId
  label: string
  tagline: string
  priceFcfa: number
  projectLimit: number
  memberLimit: number
  customDomainLimit: number
  /** Mémoire maximale par application (Mo). */
  maxMemoryMb: number
  /** Processeurs maximum par application (vCPU). */
  maxCpus: number
  /** Déploiements (builds) par mois et par organisation (quota souple, alerte à 80 %). */
  maxBuildsPerMonth: number
  highlighted?: boolean
}

export const PLANS: Record<PlanId, Plan> = {
  free: {
    id: 'free',
    label: 'Découverte',
    tagline: 'Pour tester EFLEX sur quelques projets.',
    priceFcfa: 0,
    projectLimit: Number.POSITIVE_INFINITY,
    memberLimit: 5,
    customDomainLimit: 5,
    maxMemoryMb: 512,
    maxCpus: 0.5,
    maxBuildsPerMonth: 100,
  },
  starter: {
    id: 'starter',
    label: 'Starter',
    tagline: 'Pour un ou deux projets en production.',
    priceFcfa: 12_000,
    projectLimit: Number.POSITIVE_INFINITY,
    memberLimit: 10,
    customDomainLimit: 10,
    maxMemoryMb: 1024,
    maxCpus: 1,
    maxBuildsPerMonth: 300,
  },
  pro: {
    id: 'pro',
    label: 'Pro',
    tagline: 'Pour une équipe qui livre régulièrement.',
    priceFcfa: 29_000,
    projectLimit: Number.POSITIVE_INFINITY,
    memberLimit: 25,
    customDomainLimit: 25,
    maxMemoryMb: 2048,
    maxCpus: 2,
    maxBuildsPerMonth: 1000,
    highlighted: true,
  },
  agency: {
    id: 'agency',
    label: 'Agence',
    tagline: 'Pour gérer les projets de plusieurs clients.',
    priceFcfa: 59_000,
    projectLimit: Number.POSITIVE_INFINITY,
    memberLimit: 50,
    customDomainLimit: 50,
    maxMemoryMb: 4096,
    maxCpus: 4,
    maxBuildsPerMonth: 3000,
  },
}

export const PLAN_IDS: PlanId[] = ['free', 'starter', 'pro', 'agency']

/** Durée facturée d'une période et durée de grâce après un impayé. */
export const PERIOD_DAYS = 30
export const GRACE_PERIOD_DAYS = 7

export function isPlanId(value: unknown): value is PlanId {
  return typeof value === 'string' && (PLAN_IDS as string[]).includes(value)
}

export function planById(value: string | null | undefined): Plan {
  return isPlanId(value) ? PLANS[value] : PLANS.free
}

/** Un abonnement ne donne ses limites que s'il est réellement actif. */
export function isActiveSubscription(status: string | null | undefined): boolean {
  return status === 'active' || status === 'trialing'
}

export function formatFcfa(amount: number): string {
  return `${new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 0 }).format(amount)} FCFA`
}

export function formatPrice(priceFcfa: number): string {
  if (priceFcfa === 0) return 'Gratuit'
  return `${formatFcfa(priceFcfa)} / mois`
}
