import type { ReactNode } from 'react'
import Link from 'next/link'
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Info,
  Lightbulb,
  ShieldAlert,
} from 'lucide-react'

import { cn } from '@/lib/utils'
import { CodeBlock } from '@/components/docs/code-block'

export { CodeBlock }

/* -------------------------------------------------------------------------- */
/* En-tête et sections                                                        */
/* -------------------------------------------------------------------------- */

export function DocPageHeader({
  title,
  description,
  badge,
}: {
  title: string
  description: string
  badge?: string
}) {
  return (
    <header className="space-y-4 border-b border-border pb-8">
      <div className="space-y-3">
        {badge ? (
          <p className="inline-flex items-center rounded-md bg-muted px-2.5 py-1 text-xs font-medium text-muted-foreground">
            {badge}
          </p>
        ) : null}
        <h1 className="font-display text-display-sm font-extrabold tracking-tight text-balance text-foreground sm:text-4xl">
          {title}
        </h1>
      </div>
      <p className="max-w-2xl text-base leading-7 text-muted-foreground text-pretty sm:text-[1.0625rem]">
        {description}
      </p>
    </header>
  )
}

export function DocSection({
  id,
  title,
  lead,
  children,
}: {
  id: string
  title: string
  lead?: ReactNode
  children: ReactNode
}) {
  return (
    <section
      id={id}
      aria-labelledby={`${id}-titre`}
      className="scroll-mt-24 space-y-4 border-b border-border py-8 last:border-0 last:pb-0"
    >
      <h2
        id={`${id}-titre`}
        className="font-display text-xl font-bold tracking-tight text-foreground sm:text-2xl"
      >
        {title}
      </h2>
      {lead ? (
        <p className="text-sm leading-relaxed text-muted-foreground sm:text-base">{lead}</p>
      ) : null}
      <div className="space-y-4 text-sm leading-relaxed text-foreground/90 sm:text-base">
        {children}
      </div>
    </section>
  )
}

/* -------------------------------------------------------------------------- */
/* Texte technique                                                            */
/* -------------------------------------------------------------------------- */

export function Code({ children }: { children: ReactNode }) {
  return (
    <code className="rounded-md bg-muted px-1.5 py-0.5 font-mono text-[0.85em] text-foreground">
      {children}
    </code>
  )
}

/* -------------------------------------------------------------------------- */
/* Encadrés                                                                   */
/* -------------------------------------------------------------------------- */

type CalloutVariant = 'info' | 'warning' | 'success' | 'tip' | 'danger'

const calloutStyles: Record<
  CalloutVariant,
  { box: string; icon: typeof Info; iconClass: string }
> = {
  info: { box: 'border-primary/20 bg-primary/5', icon: Info, iconClass: 'text-primary' },
  warning: {
    box: 'border-warning/30 bg-warning/10',
    icon: AlertTriangle,
    iconClass: 'text-warning',
  },
  success: {
    box: 'border-success/30 bg-success/10',
    icon: CheckCircle2,
    iconClass: 'text-success',
  },
  tip: { box: 'border-border bg-muted/30', icon: Lightbulb, iconClass: 'text-muted-foreground' },
  danger: {
    box: 'border-destructive/30 bg-destructive/10',
    icon: ShieldAlert,
    iconClass: 'text-destructive',
  },
}

export function Callout({
  variant = 'info',
  title,
  children,
}: {
  variant?: CalloutVariant
  title?: string
  children: ReactNode
}) {
  const style = calloutStyles[variant]
  const Icon = style.icon
  return (
    <div className={cn('flex gap-3 rounded-xl border p-4 text-sm text-foreground', style.box)}>
      <Icon className={cn('mt-0.5 h-4 w-4 shrink-0', style.iconClass)} aria-hidden="true" />
      <div className="min-w-0 space-y-1">
        {title ? <p className="font-semibold text-foreground">{title}</p> : null}
        <div className="leading-relaxed text-foreground/90">{children}</div>
      </div>
    </div>
  )
}

/* -------------------------------------------------------------------------- */
/* Étapes                                                                     */
/* -------------------------------------------------------------------------- */

export function Steps({ children }: { children: ReactNode }) {
  return <ol className="space-y-5">{children}</ol>
}

export function Step({
  n,
  title,
  children,
}: {
  n: number
  title: string
  children: ReactNode
}) {
  return (
    <li className="flex gap-3">
      <span
        className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-primary/10 text-xs font-bold text-primary tabular-nums"
        aria-hidden="true"
      >
        {n}
      </span>
      <div className="min-w-0 space-y-1">
        <p className="font-semibold text-foreground">{title}</p>
        <div className="text-sm leading-relaxed text-muted-foreground sm:text-base">
          {children}
        </div>
      </div>
    </li>
  )
}

/* -------------------------------------------------------------------------- */
/* Tableaux                                                                   */
/* -------------------------------------------------------------------------- */

export function DocTable({
  head,
  rows,
  caption,
}: {
  head: string[]
  rows: ReactNode[][]
  caption?: string
}) {
  return (
    <div className="overflow-x-auto rounded-xl border border-border" tabIndex={0} role="region" aria-label="Tableau défilant horizontalement">
      <table className="w-full min-w-[36rem] border-collapse text-left text-sm">
        {caption ? <caption className="px-4 py-3 text-left text-xs text-muted-foreground">{caption}</caption> : null}
        <thead className="bg-muted/40">
          <tr>
            {head.map((cell) => (
              <th key={cell} scope="col" className="px-4 py-3 font-semibold text-foreground">
                {cell}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, rowIndex) => (
            <tr key={rowIndex} className="border-t border-border align-top">
              {row.map((cell, cellIndex) => (
                <td key={cellIndex} className="px-4 py-3 text-muted-foreground">
                  {cell}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

/* -------------------------------------------------------------------------- */
/* Cartes et liens                                                            */
/* -------------------------------------------------------------------------- */

export function DocCard({
  href,
  title,
  description,
  icon: Icon,
}: {
  href: string
  title: string
  description: string
  icon?: typeof Info
}) {
  return (
    <Link
      href={href}
      className="group flex h-full flex-col gap-2 rounded-2xl border border-border bg-card p-5 transition-[border-color,box-shadow] duration-200 ease-out-expo hover:border-primary/30 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      <span className="flex items-center gap-2 font-semibold text-foreground">
        {Icon ? <Icon className="h-4 w-4 text-primary" aria-hidden="true" /> : null}
        {title}
        <ArrowRight
          className="ml-auto h-4 w-4 text-muted-foreground transition-transform duration-200 ease-out-expo group-hover:translate-x-0.5"
          aria-hidden="true"
        />
      </span>
      <span className="text-sm leading-relaxed text-muted-foreground">{description}</span>
    </Link>
  )
}

export function InlineLink({ href, children }: { href: string; children: ReactNode }) {
  const className =
    'font-medium text-primary underline underline-offset-2 hover:decoration-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-md'
  if (href.startsWith('http') || href.startsWith('mailto:')) {
    return (
      <a href={href} className={className}>
        {children}
      </a>
    )
  }
  return (
    <Link href={href} className={className}>
      {children}
    </Link>
  )
}
