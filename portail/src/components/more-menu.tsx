'use client'

import Link from 'next/link'
import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { ChevronDown } from 'lucide-react'
import { cn } from '@/lib/utils'

export type MoreMenuItem = {
  href: string
  label: string
  icon?: ReactNode
  count?: number
  active?: boolean
  /** Ouvre dans un nouvel onglet. */
  external?: boolean
}

/**
 * Liens secondaires repliés derrière un bouton (motif « disclosure ») :
 * flèches pour parcourir, Échap pour fermer et revenir au bouton.
 */
export function MoreMenu({
  label,
  items,
  buttonClassName,
  align = 'right',
}: {
  label: string
  items: MoreMenuItem[]
  buttonClassName?: string
  align?: 'left' | 'right'
}) {
  const [open, setOpen] = useState(false)
  const rootRef = useRef<HTMLDivElement>(null)
  const buttonRef = useRef<HTMLButtonElement>(null)
  const panelId = useId()

  useEffect(() => {
    if (!open) return
    const onPointer = (event: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) setOpen(false)
    }
    document.addEventListener('mousedown', onPointer)
    return () => document.removeEventListener('mousedown', onPointer)
  }, [open])

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (!open) return
    if (event.key === 'Escape') {
      setOpen(false)
      buttonRef.current?.focus()
      return
    }
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return
    event.preventDefault()
    const links = Array.from(rootRef.current?.querySelectorAll<HTMLAnchorElement>('a') ?? [])
    const index = links.indexOf(document.activeElement as HTMLAnchorElement)
    const step = event.key === 'ArrowDown' ? 1 : -1
    const next = index === -1 ? (step === 1 ? 0 : links.length - 1) : (index + step + links.length) % links.length
    links[next]?.focus()
  }

  return (
    <div
      ref={rootRef}
      className="relative"
      onKeyDown={onKeyDown}
      onBlur={(event) => {
        // Le focus quitte le menu au clavier : on le referme.
        if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget as Node)) setOpen(false)
      }}
    >
      <button
        ref={buttonRef}
        type="button"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen((value) => !value)}
        className={cn(
          'inline-flex min-h-11 items-center gap-1.5 whitespace-nowrap rounded-control px-3 text-sm font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
          buttonClassName,
        )}
      >
        {label}
        <ChevronDown className="h-4 w-4" aria-hidden="true" />
      </button>
      <ul
        id={panelId}
        hidden={!open}
        className={cn(
          'absolute top-full z-30 mt-1 w-56 rounded-xl border border-border bg-card p-1.5 text-card-foreground shadow-lg',
          align === 'right' ? 'right-0' : 'left-0',
        )}
      >
        {items.map((item) => (
          <li key={item.href}>
            <Link
              href={item.href}
              target={item.external ? '_blank' : undefined}
              rel={item.external ? 'noopener noreferrer' : undefined}
              aria-current={item.active ? 'page' : undefined}
              onClick={() => setOpen(false)}
              className={cn(
                'flex min-h-11 items-center gap-2.5 rounded-md px-2.5 text-sm hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                item.active && 'bg-muted font-medium',
              )}
            >
              {item.icon}
              <span className="min-w-0 flex-1 truncate">{item.label}</span>
              {item.count ? <span className="text-xs tabular-nums text-muted-foreground">{item.count}</span> : null}
              {item.external && <span className="sr-only"> (nouvel onglet)</span>}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  )
}
