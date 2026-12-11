'use client'

import { useEffect, useState } from 'react'

import { cn } from '@/lib/utils'

type TocItem = { id: string; text: string }

export function DocsToc() {
  const [items, setItems] = useState<TocItem[]>([])
  const [activeId, setActiveId] = useState<string>('')

  useEffect(() => {
    const headings = Array.from(
      document.querySelectorAll<HTMLElement>('main article h2[id]'),
    )
      .map((heading) => {
        const section = heading.closest('section[id]')
        return {
          id: section?.id ?? heading.id,
          text: heading.textContent?.trim() ?? '',
        }
      })
      .filter((item) => item.id && item.text)
    setItems(headings)

    if (headings.length === 0) return

    const visible = new Set<string>()
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) visible.add(entry.target.id)
          else visible.delete(entry.target.id)
        }
        // Pick the first heading in document order that is currently visible,
        // otherwise keep the last one that was above the viewport.
        const firstVisible = headings.find((item) => visible.has(item.id))
        if (firstVisible) {
          setActiveId(firstVisible.id)
          return
        }
        const above = headings.filter((item) => {
          const el = document.getElementById(item.id)
          if (!el) return false
          return el.getBoundingClientRect().top < 120
        })
        if (above.length > 0) setActiveId(above[above.length - 1].id)
      },
      { rootMargin: '-96px 0px -60% 0px', threshold: 0 },
    )

    headings.forEach((item) => {
      const el = document.getElementById(item.id)
      if (el) observer.observe(el)
    })

    return () => observer.disconnect()
  }, [])

  if (items.length < 2) return null

  return (
    <nav aria-label="Sur cette page" className="hidden xl:block">
      <div className="sticky top-24 max-h-[calc(100vh-7.5rem)] overflow-y-auto">
        <p className="px-3 text-[0.6875rem] font-semibold uppercase tracking-[0.08em] text-muted-foreground">
          Sur cette page
        </p>
        <ul className="mt-3 space-y-0.5 border-l border-border">
          {items.map((item) => {
            const active = activeId === item.id
            return (
              <li key={item.id}>
                <a
                  href={`#${item.id}`}
                  className={cn(
                    '-ml-px block border-l-2 py-1.5 pl-3 pr-2 text-[13px] leading-snug transition-colors duration-200 ease-out-expo focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                    active
                      ? 'border-primary font-medium text-foreground'
                      : 'border-transparent text-muted-foreground hover:border-border hover:text-foreground',
                  )}
                  aria-current={active ? 'location' : undefined}
                >
                  {item.text}
                </a>
              </li>
            )
          })}
        </ul>
      </div>
    </nav>
  )
}
