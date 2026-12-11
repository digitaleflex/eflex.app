import { existsSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

import { docsNav, docsNavFlat } from './docs-nav'

describe('docsNav', () => {
  it('ne contient pas de doublon et commence par le hub', () => {
    const hrefs = docsNavFlat.map((item) => item.href)
    expect(new Set(hrefs).size).toBe(hrefs.length)
    expect(hrefs[0]).toBe('/docs')
  })

  it('pointe uniquement vers /docs et vers une page existante', () => {
    const docsRoot = fileURLToPath(new URL('../app/docs', import.meta.url))
    for (const item of docsNavFlat) {
      expect(item.href.startsWith('/docs')).toBe(true)
      const relative = item.href.replace(/^\/docs\/?/, '')
      const page = relative ? path.join(docsRoot, relative, 'page.tsx') : path.join(docsRoot, 'page.tsx')
      expect(existsSync(page), `${item.href} → ${page}`).toBe(true)
    }
  })

  it('décrit chaque groupe et chaque page', () => {
    for (const group of docsNav) {
      expect(group.title.length).toBeGreaterThan(0)
      expect(group.items.length).toBeGreaterThan(0)
      for (const item of group.items) {
        expect(item.title.length).toBeGreaterThan(0)
        expect(item.description.length).toBeGreaterThan(0)
      }
    }
  })
})
