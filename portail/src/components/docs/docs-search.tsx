'use client'

import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { ArrowRight, FileText, Search, X } from 'lucide-react'

import { docsNav, docsNavFlat, type DocsNavItem } from '@/lib/docs-nav'
import { cn } from '@/lib/utils'

type SearchItem = DocsNavItem & { group: string }

const index: SearchItem[] = docsNav.flatMap((group) =>
  group.items.map((item) => ({ ...item, group: group.title })),
)

function normalize(value: string) {
  return value
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
}

function score(item: SearchItem, query: string) {
  const q = normalize(query.trim())
  if (!q) return 0
  const title = normalize(item.title)
  const description = normalize(item.description)
  const group = normalize(item.group)
  if (title === q) return 100
  if (title.startsWith(q)) return 80
  if (title.includes(q)) return 60
  if (description.includes(q)) return 30
  if (group.includes(q)) return 10
  return 0
}

export function DocsSearch({ variant = 'bar' }: { variant?: 'bar' | 'sidebar' }) {
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [active, setActive] = useState(0)
  const router = useRouter()
  const pathname = usePathname()
  const inputRef = useRef<HTMLInputElement | null>(null)
  const dialogRef = useRef<HTMLDivElement | null>(null)
  const triggerRef = useRef<HTMLButtonElement | null>(null)
  const listId = useId()

  useEffect(() => {
    setOpen(false)
    setQuery('')
  }, [pathname])

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault()
        setOpen((value) => !value)
      }
      if (event.key === 'Escape' && open) {
        event.preventDefault()
        setOpen(false)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [open])

  useEffect(() => {
    if (!open) return
    triggerRef.current = document.activeElement as HTMLButtonElement | null
    const previous = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const timer = window.setTimeout(() => inputRef.current?.focus(), 0)
    return () => {
      document.body.style.overflow = previous
      window.clearTimeout(timer)
      triggerRef.current?.focus()
    }
  }, [open])

  const results = useMemo(() => {
    const q = query.trim()
    if (!q) return index.slice(0, 8)
    return index
      .map((item) => ({ item, value: score(item, q) }))
      .filter((entry) => entry.value > 0)
      .sort((a, b) => b.value - a.value || a.item.title.localeCompare(b.item.title, 'fr'))
      .slice(0, 8)
      .map((entry) => entry.item)
  }, [query])

  useEffect(() => {
    setActive(0)
  }, [query])

  const onKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'ArrowDown') {
      event.preventDefault()
      setActive((value) => Math.min(value + 1, Math.max(results.length - 1, 0)))
    } else if (event.key === 'ArrowUp') {
      event.preventDefault()
      setActive((value) => Math.max(value - 1, 0))
    } else if (event.key === 'Enter') {
      const item = results[active]
      if (item) {
        event.preventDefault()
        setOpen(false)
        router.push(item.href)
      }
    } else if (event.key === 'Tab' && dialogRef.current) {
      const focusable = dialogRef.current.querySelectorAll<HTMLElement>(
        'input, a[href], button:not([disabled])',
      )
      if (focusable.length === 0) return
      const first = focusable[0]
      const last = focusable[focusable.length - 1]
      const current = document.activeElement as HTMLElement | null
      if (event.shiftKey && current === first) {
        event.preventDefault()
        last.focus()
      } else if (!event.shiftKey && current === last) {
        event.preventDefault()
        first.focus()
      }
    }
  }

  return (
    <>
      <button
        type="button"
        ref={triggerRef}
        onClick={() => setOpen(true)}
        className={cn(
          'group flex min-h-11 items-center gap-3 rounded-xl border border-input bg-background text-left text-sm text-muted-foreground transition-[border-color,box-shadow,background-color] duration-200 ease-out-expo hover:border-primary/30 hover:bg-muted/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
          variant === 'bar' ? 'w-full max-w-xl px-4 py-2.5' : 'w-full px-3 py-2',
        )}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label="Rechercher dans la documentation"
      >
        <Search className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
        <span className="min-w-0 flex-1 truncate">Rechercher un guide, une erreur, un sujet…</span>
        <kbd className="hidden shrink-0 rounded-md border border-border bg-muted px-1.5 py-0.5 font-mono text-xs text-muted-foreground sm:inline-flex">
          Ctrl K
        </kbd>
      </button>

      {open ? (
        <div
          className="fixed inset-0 z-[70] flex items-start justify-center bg-foreground/20 p-4 pt-[10vh] backdrop-blur-sm"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setOpen(false)
          }}
        >
          <div
            ref={dialogRef}
            role="dialog"
            aria-modal="true"
            aria-label="Recherche dans la documentation"
            className="w-full max-w-2xl overflow-hidden rounded-2xl border border-border bg-card shadow-lg"
          >
            <div className="flex items-center gap-3 border-b border-border px-4">
              <Search className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
              <label htmlFor={`${listId}-input`} className="sr-only">
                Rechercher dans la documentation
              </label>
              <input
                ref={inputRef}
                id={`${listId}-input`}
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                onKeyDown={onKeyDown}
                placeholder="Rechercher un guide, une erreur, un sujet…"
                className="h-14 min-w-0 flex-1 bg-transparent text-sm text-foreground outline-none placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring"
                autoComplete="off"
                spellCheck={false}
                role="combobox"
                aria-expanded="true"
                aria-controls={listId}
                aria-activedescendant={results[active] ? `${listId}-${active}` : undefined}
              />
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="inline-flex h-11 w-11 items-center justify-center rounded-lg text-muted-foreground transition-colors duration-200 ease-out-expo hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                aria-label="Fermer la recherche"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <div className="max-h-[min(60vh,28rem)] overflow-y-auto p-2">
              {results.length === 0 ? (
                <p className="px-3 py-8 text-center text-sm text-muted-foreground">
                  Aucun résultat pour « {query.trim()} ».
                </p>
              ) : (
                <ul id={listId} role="listbox" className="space-y-1">
                  {results.map((item, index) => {
                    const isActive = index === active
                    return (
                      <li key={item.href} role="option" aria-selected={isActive} id={`${listId}-${index}`}>
                        <Link
                          href={item.href}
                          onMouseEnter={() => setActive(index)}
                          onClick={() => setOpen(false)}
                          className={cn(
                            'flex items-start gap-3 rounded-xl px-3 py-3 transition-colors duration-150 ease-out-expo focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                            isActive ? 'bg-primary/8 text-foreground' : 'text-foreground hover:bg-muted/60',
                          )}
                        >
                          <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground">
                            <FileText className="h-4 w-4" aria-hidden="true" />
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="flex items-center gap-2">
                              <span className="text-sm font-medium text-foreground">{item.title}</span>
                              <span className="rounded-md bg-muted px-1.5 py-0.5 text-xs font-medium text-muted-foreground">
                                {item.group}
                              </span>
                            </span>
                            <span className="mt-0.5 block text-xs leading-relaxed text-muted-foreground">
                              {item.description}
                            </span>
                          </span>
                          <ArrowRight className="mt-1 h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                        </Link>
                      </li>
                    )
                  })}
                </ul>
              )}
            </div>
            <div className="flex items-center justify-between gap-3 border-t border-border px-4 py-2.5 text-xs text-muted-foreground">
              <span>Parcourez avec ↑ ↓, ouvrez avec Entrée.</span>
              <span className="hidden sm:inline">{docsNavFlat.length} articles</span>
            </div>
          </div>
        </div>
      ) : null}
    </>
  )
}
