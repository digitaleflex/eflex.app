import { FrameworkIcon } from '@/components/framework-icon'

/**
 * Technologies de l'accueil, en grille fixe : tout est lisible d'un coup d'œil, sans défilé à mettre en pause.
 *
 * `STACKS` : réellement reconnues par le détecteur (`packages/detector`) ou prises en charge par le portail (GitHub).
 * `UPCOMING` : annoncées mais pas encore disponibles. Déplacer une entrée seulement quand elle est gérée.
 */
type Stack = { id: string; name: string }

const STACKS: Stack[] = [
  { id: 'nextjs', name: 'Next.js' },
  { id: 'node', name: 'Node.js' },
  { id: 'react', name: 'React' },
  { id: 'vite', name: 'Vite' },
  { id: 'nuxt', name: 'Nuxt' },
  { id: 'astro', name: 'Astro' },
  { id: 'svelte', name: 'SvelteKit' },
  { id: 'remix', name: 'Remix' },
  { id: 'solidstart', name: 'SolidStart' },
  { id: 'redwoodjs', name: 'RedwoodJS' },
  { id: 'laravel', name: 'Laravel' },
  { id: 'php', name: 'PHP' },
  { id: 'python', name: 'Python' },
  { id: 'go', name: 'Go' },
  { id: 'docker', name: 'Docker' },
  { id: 'static', name: 'HTML statique' },
  { id: 'github', name: 'GitHub' },
]

const UPCOMING: Stack[] = [
  { id: 'gitlab', name: 'GitLab' },
  { id: 'bitbucket', name: 'Bitbucket' },
  { id: 'tailwind', name: 'Tailwind CSS' },
]

export function TechGrid() {
  return (
    <div className="mx-auto max-w-4xl">
      <ul aria-label="Technologies prises en charge" className="flex flex-wrap justify-center gap-2 sm:gap-3">
        {STACKS.map((stack) => (
          <li
            key={stack.id}
            className="inline-flex h-11 items-center gap-2 rounded-full border border-border bg-card px-3.5 text-sm font-semibold text-foreground sm:h-12 sm:px-4 sm:text-base"
          >
            <FrameworkIcon framework={stack.id} alt="" className="h-6 w-6 p-0.5" />
            {stack.name}
          </li>
        ))}
      </ul>
      <p className="mt-6 text-center text-sm text-muted-foreground">
        Bientôt : {UPCOMING.map((stack) => stack.name).join(', ')}.
      </p>
    </div>
  )
}
