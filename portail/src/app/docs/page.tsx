import type { Metadata } from 'next'
import Link from 'next/link'
import {
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  Database,
  Globe,
  KeyRound,
  LifeBuoy,
  Rocket,
  ShieldCheck,
  Wrench,
} from 'lucide-react'
import { SiteHeader } from '@/components/marketing/site-header'
import { SiteFooter } from '@/components/marketing/site-footer'

export const metadata: Metadata = {
  title: 'Documentation',
  description:
    'Guides EFLEX pas à pas : premier déploiement, variables d’environnement, domaine personnalisé, base de données, échecs de déploiement et dépannage.',
}

const sections = [
  { id: 'premier-deploiement', title: 'Premier déploiement', icon: Rocket },
  { id: 'variables-environnement', title: 'Variables d’environnement', icon: KeyRound },
  { id: 'domaine-personnalise', title: 'Domaine personnalisé', icon: Globe },
  { id: 'base-de-donnees', title: 'Base de données', icon: Database },
  { id: 'echec-deploiement', title: 'Échec de déploiement', icon: AlertTriangle },
  { id: 'depannage', title: 'Dépannage', icon: Wrench },
  { id: 'limites-bonnes-pratiques', title: 'Limites et bonnes pratiques', icon: ShieldCheck },
] as const

function DocSection({
  id,
  title,
  intro,
  children,
}: {
  id: string
  title: string
  intro?: string
  children: React.ReactNode
}) {
  return (
    <section
      id={id}
      aria-labelledby={`${id}-titre`}
      className="scroll-mt-24 border-b border-border py-10 last:border-0"
    >
      <h2 id={`${id}-titre`} className="text-2xl font-bold tracking-tight text-foreground">
        {title}
      </h2>
      {intro ? <p className="mt-3 text-sm leading-relaxed text-muted-foreground sm:text-base">{intro}</p> : null}
      <div className="mt-5 space-y-5 text-sm leading-relaxed text-muted-foreground sm:text-base">{children}</div>
    </section>
  )
}

function GuideBlock({
  title,
  items,
}: {
  title: string
  items: React.ReactNode
}) {
  return (
    <div className="rounded-xl border border-border bg-card p-4 sm:p-5">
      <h3 className="text-sm font-semibold text-foreground sm:text-base">{title}</h3>
      <div className="mt-3 text-sm leading-relaxed text-muted-foreground sm:text-base">{items}</div>
    </div>
  )
}

function StepGuide({
  prerequisites,
  steps,
  expected,
  ifItFails,
}: {
  prerequisites: React.ReactNode
  steps: React.ReactNode
  expected: React.ReactNode
  ifItFails: React.ReactNode
}) {
  return (
    <div className="grid gap-4 md:grid-cols-2">
      <GuideBlock title="Prérequis" items={prerequisites} />
      <GuideBlock title="Étapes" items={steps} />
      <GuideBlock
        title="Résultat attendu"
        items={
          <div className="flex gap-3">
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-success" aria-hidden="true" />
            <div>{expected}</div>
          </div>
        }
      />
      <GuideBlock
        title="Si ça échoue"
        items={
          <div className="flex gap-3">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-warning" aria-hidden="true" />
            <div>{ifItFails}</div>
          </div>
        }
      />
    </div>
  )
}

type TroubleItem = {
  symptom: string
  cause: string
  action: React.ReactNode
}

function Troubleshooting({ items }: { items: TroubleItem[] }) {
  return (
    <div className="space-y-4">
      {items.map((item) => (
        <article key={item.symptom} className="rounded-xl border border-border bg-card p-4 sm:p-5">
          <h3 className="text-sm font-semibold text-foreground sm:text-base">{item.symptom}</h3>
          <dl className="mt-3 grid gap-3 sm:grid-cols-[11rem_1fr]">
            <div>
              <dt className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Cause probable</dt>
              <dd className="mt-1 text-sm text-muted-foreground">{item.cause}</dd>
            </div>
            <div>
              <dt className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Action</dt>
              <dd className="mt-1 text-sm text-muted-foreground">{item.action}</dd>
            </div>
          </dl>
        </article>
      ))}
    </div>
  )
}

const troubleshootingItems: TroubleItem[] = [
  {
    symptom: 'Le déploiement échoue pendant l’analyse ou le build',
    cause: 'Dépôt inaccessible, configuration de build inadaptée ou dépendance manquante.',
    action: (
      <ul className="list-disc space-y-1 pl-5">
        <li>Vérifiez que EFLEX peut accéder au dépôt et à la bonne branche.</li>
        <li>Ouvrez les journaux de déploiement pour identifier la commande ou l’étape en échec.</li>
        <li>Si un Dockerfile ou un Docker Compose est présent, vérifiez qu’il correspond à l’environnement attendu.</li>
      </ul>
    ),
  },
  {
    symptom: 'L’application démarre puis échoue, ou des variables semblent absentes',
    cause: 'Variable d’environnement manquante, mal nommée ou disponible seulement après un nouveau déploiement.',
    action: (
      <ul className="list-disc space-y-1 pl-5">
        <li>Comparez les noms des variables attendues par l’application avec celles définies dans EFLEX.</li>
        <li>Ajoutez ou corrigez la variable, puis relancez un déploiement.</li>
        <li>Ne copiez pas de secrets dans le code source pour contourner le problème.</li>
      </ul>
    ),
  },
  {
    symptom: 'Le domaine personnalisé ne se vérifie pas',
    cause: 'Enregistrement DNS absent, mauvais type, propagation incomplète ou conflit DNS.',
    action: (
      <ul className="list-disc space-y-1 pl-5">
        <li>Contrôlez le type d’enregistrement demandé (CNAME, A ou AAAA selon le cas).</li>
        <li>Vérifiez que la valeur pointe bien vers la cible indiquée par EFLEX.</li>
        <li>Attendez la propagation DNS, puis relancez la vérification.</li>
        <li>Si vous utilisez un proxy DNS, désactivez-le temporairement pendant la validation si nécessaire.</li>
      </ul>
    ),
  },
  {
    symptom: 'Le build réussit mais le service n’est pas accessible',
    cause: 'Port d’écoute incorrect, application qui ne démarre pas correctement ou contrôle de santé en échec.',
    action: (
      <ul className="list-disc space-y-1 pl-5">
        <li>Vérifiez que l’application écoute sur le port attendu en environnement conteneur.</li>
        <li>Consultez les journaux de démarrage pour repérer une erreur de runtime.</li>
        <li>Vérifiez les variables nécessaires au démarrage (base de données, URL, clé API, etc.).</li>
      </ul>
    ),
  },
  {
    symptom: 'La base de données est créée mais l’application ne s’y connecte pas',
    cause: 'Variable de connexion manquante, mauvais nom de variable ou application non redéployée.',
    action: (
      <ul className="list-disc space-y-1 pl-5">
        <li>Vérifiez la présence de la variable injectée par EFLEX, par exemple <code className="rounded-md bg-muted px-1.5 py-0.5 font-mono text-xs text-foreground">DATABASE_URL</code> ou <code className="rounded-md bg-muted px-1.5 py-0.5 font-mono text-xs text-foreground">REDIS_URL</code>.</li>
        <li>Adaptez la configuration de l’application au nom de variable attendu.</li>
        <li>Redéployez l’application après la création ou la modification de la base.</li>
      </ul>
    ),
  },
  {
    symptom: 'Un déploiement a échoué, mais la production semble inchangée',
    cause: 'Comportement normal : un déploiement échoué ne remplace pas la version déjà en ligne.',
    action: (
      <ul className="list-disc space-y-1 pl-5">
        <li>Utilisez les journaux et le diagnostic pour corriger la cause.</li>
        <li>Relancez un déploiement après correction.</li>
        <li>La version en ligne sera remplacée uniquement après un déploiement réussi.</li>
      </ul>
    ),
  },
]

export default function DocsPage() {
  return (
    <div className="homepage-light flex min-h-screen flex-col bg-background text-foreground">
      <SiteHeader />
      <main id="contenu" tabIndex={-1} className="flex-1">
        <section className="border-b border-border/60 bg-muted/20 py-14 md:py-20">
          <div className="container">
            <div className="max-w-3xl">
              <p className="text-sm font-medium text-primary">Documentation</p>
              <h1 className="mt-3 text-display-sm font-extrabold tracking-tight text-balance text-foreground sm:text-display">
                Guides pas à pas et dépannage
              </h1>
              <p className="mt-4 max-w-2xl text-lead-lg text-muted-foreground text-pretty">
                Des parcours concrets pour déployer, configurer, diagnostiquer et comprendre les limites d’EFLEX. Les guides ci-dessous sont factuels et orientés action.
              </p>
            </div>
            <nav aria-label="Sommaire de la documentation" className="mt-8">
              <ul className="flex flex-wrap gap-2">
                {sections.map((s) => (
                  <li key={s.id}>
                    <a
                      href={`#${s.id}`}
                      className="inline-flex min-h-10 items-center gap-2 rounded-full border border-border bg-card px-4 text-sm font-medium text-foreground transition-[border-color,background-color,color] duration-200 ease-out-expo hover:border-primary/30 hover:bg-primary/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      <s.icon className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
                      {s.title}
                    </a>
                  </li>
                ))}
              </ul>
            </nav>
          </div>
        </section>

        <div className="container py-6 md:py-10">
          <div className="mx-auto max-w-5xl">
            <DocSection
              id="premier-deploiement"
              title="Premier déploiement"
              intro="Ce guide décrit le parcours standard pour mettre une première application en ligne depuis un dépôt Git."
            >
              <StepGuide
                prerequisites={
                  <ul className="list-disc space-y-1 pl-5">
                    <li>Un compte EFLEX actif.</li>
                    <li>Un dépôt Git accessible (public ou privé avec l’accès GitHub configuré).</li>
                    <li>Les variables d’environnement requises par votre application, si elle en a besoin.</li>
                  </ul>
                }
                steps={
                  <ol className="list-decimal space-y-1 pl-5">
                    <li>Ouvrez le tableau de bord et cliquez sur <span className="font-medium text-foreground">Nouveau projet</span>.</li>
                    <li>Indiquez le dépôt GitHub et la branche à déployer.</li>
                    <li>Laissez EFLEX analyser le dépôt, puis vérifiez la configuration proposée.</li>
                    <li>Ajoutez les variables d’environnement nécessaires avant le premier lancement.</li>
                    <li>Lancez le déploiement et suivez le statut et les journaux en temps réel.</li>
                  </ol>
                }
                expected={
                  <p>
                    Le déploiement passe par les états de traitement puis atteint l’état <span className="font-medium text-foreground">en ligne</span>. L’application est accessible sur une adresse EFLEX en HTTPS.
                  </p>
                }
                ifItFails={
                  <p>
                    Consultez les journaux et le diagnostic affiché. Corrigez la cause identifiée (accès Git, variable manquante, build, démarrage), puis relancez un déploiement. La version déjà en ligne n’est pas remplacée tant qu’un nouveau déploiement réussi n’a pas abouti.
                  </p>
                }
              />
            </DocSection>

            <DocSection
              id="variables-environnement"
              title="Variables d’environnement"
              intro="Les variables permettent de configurer une application sans modifier son code. Elles sont particulièrement utiles pour les secrets, URL d’API et paramètres d’exécution."
            >
              <StepGuide
                prerequisites={
                  <ul className="list-disc space-y-1 pl-5">
                    <li>Connaître les variables attendues par votre application (nom exact, format, valeur).</li>
                    <li>Disposer des droits nécessaires pour modifier le projet.</li>
                  </ul>
                }
                steps={
                  <ol className="list-decimal space-y-1 pl-5">
                    <li>Ouvrez le projet, puis l’onglet <span className="font-medium text-foreground">Variables</span>.</li>
                    <li>Ajoutez une variable manuellement ou collez un bloc <code className="rounded-md bg-muted px-1.5 py-0.5 font-mono text-xs text-foreground">.env</code> pour en importer plusieurs.</li>
                    <li>Vérifiez les noms : ils doivent correspondre exactement à ce que l’application attend.</li>
                    <li>Enregistrez les changements.</li>
                    <li>Relancez un déploiement si l’application lit ces variables au build ou au démarrage.</li>
                  </ol>
                }
                expected={
                  <p>
                    Les variables sont enregistrées pour le projet et utilisées lors des déploiements suivants. Les valeurs sensibles sont traitées comme des secrets et ne doivent pas être exposées en clair.
                  </p>
                }
                ifItFails={
                  <p>
                    Si l’application signale une variable manquante ou invalide, vérifiez son nom, sa valeur, les espaces superflus et le moment où elle est lue (build ou runtime). Corrigez puis relancez un déploiement.
                  </p>
                }
              />
              <div className="rounded-xl border border-warning/30 bg-warning/10 p-4 text-sm text-foreground">
                <strong className="font-semibold">Important :</strong> ne placez jamais de secret dans le code source, les captures d’écran, les tickets publics ou un dépôt Git.
              </div>
            </DocSection>

            <DocSection
              id="domaine-personnalise"
              title="Domaine personnalisé"
              intro="Vous pouvez relier un domaine ou sous-domaine à votre application après avoir vérifié la configuration DNS."
            >
              <StepGuide
                prerequisites={
                  <ul className="list-disc space-y-1 pl-5">
                    <li>Un domaine dont vous pouvez gérer les enregistrements DNS.</li>
                    <li>Une application déjà déployée sur EFLEX.</li>
                    <li>Accès aux paramètres du projet.</li>
                  </ul>
                }
                steps={
                  <ol className="list-decimal space-y-1 pl-5">
                    <li>Dans les paramètres du projet, ajoutez le domaine personnalisé.</li>
                    <li>Créez l’enregistrement DNS demandé par EFLEX (CNAME, A ou AAAA selon le type de domaine).</li>
                    <li>Attendez la propagation DNS si nécessaire.</li>
                    <li>Lancez la vérification depuis EFLEX.</li>
                    <li>Une fois le domaine vérifié, effectuez ou attendez le déploiement nécessaire pour qu’il soit pris en compte.</li>
                  </ol>
                }
                expected={
                  <p>
                    Le domaine est vérifié, puis associé à l’application. Le certificat HTTPS est géré automatiquement dans le flux de déploiement, selon la configuration du projet et la bonne propagation DNS.
                  </p>
                }
                ifItFails={
                  <p>
                    Vérifiez le type d’enregistrement, la valeur cible, les conflits DNS et la propagation. Pour un domaine racine, un CNAME peut être refusé par certains fournisseurs : utilisez un enregistrement A/AAAA ou la solution adaptée proposée par votre fournisseur DNS.
                  </p>
                }
              />
            </DocSection>

            <DocSection
              id="base-de-donnees"
              title="Base de données"
              intro="EFLEX peut provisionner des bases managées pour un projet, selon la configuration disponible. Les identifiants de connexion sont injectés dans l’application via des variables d’environnement."
            >
              <StepGuide
                prerequisites={
                  <ul className="list-disc space-y-1 pl-5">
                    <li>Un projet EFLEX existant.</li>
                    <li>Les droits nécessaires pour gérer les paramètres du projet.</li>
                    <li>Connaître le type de base attendu par votre application (PostgreSQL ou Redis, selon le besoin).</li>
                  </ul>
                }
                steps={
                  <ol className="list-decimal space-y-1 pl-5">
                    <li>Ouvrez les paramètres du projet, puis la section <span className="font-medium text-foreground">Bases de données</span>.</li>
                    <li>Créez la base managée adaptée à votre besoin.</li>
                    <li>Attendez que la base soit prête, puis vérifiez les variables injectées dans le projet (par exemple <code className="rounded-md bg-muted px-1.5 py-0.5 font-mono text-xs text-foreground">DATABASE_URL</code> ou <code className="rounded-md bg-muted px-1.5 py-0.5 font-mono text-xs text-foreground">REDIS_URL</code>).</li>
                    <li>Adaptez la configuration de l’application si elle attend un autre nom de variable.</li>
                    <li>Redéployez l’application pour qu’elle prenne en compte la connexion.</li>
                  </ol>
                }
                expected={
                  <p>
                    La base est provisionnée pour le projet et l’application dispose des variables nécessaires pour s’y connecter. Pour PostgreSQL, des sauvegardes peuvent être disponibles selon la configuration de la plateforme.
                  </p>
                }
                ifItFails={
                  <p>
                    Vérifiez l’état de la base, le nom de la variable utilisée par l’application et le fait qu’un redéploiement a bien eu lieu après la création. Si la connexion échoue au runtime, consultez les journaux de l’application.
                  </p>
                }
              />
              <div className="rounded-xl border border-warning/30 bg-warning/10 p-4 text-sm text-foreground">
                <strong className="font-semibold">Limites de sauvegarde :</strong> une sauvegarde n’est pas automatiquement une restauration testée ou garantie. Les sauvegardes PostgreSQL ne couvrent pas Redis. Un volume ou un disque persistant n’est pas une sauvegarde.
              </div>
            </DocSection>

            <DocSection
              id="echec-deploiement"
              title="Échec de déploiement"
              intro="Quand un déploiement échoue, l’objectif est d’identifier rapidement l’étape concernée, la cause probable et l’action corrective."
            >
              <StepGuide
                prerequisites={
                  <ul className="list-disc space-y-1 pl-5">
                    <li>Accès au projet et à l’historique de déploiements.</li>
                    <li>Le message d’erreur, le diagnostic ou les journaux du déploiement concerné.</li>
                  </ul>
                }
                steps={
                  <ol className="list-decimal space-y-1 pl-5">
                    <li>Ouvrez le déploiement en échec et repérez l’état atteint (analyse, construction, déploiement, etc.).</li>
                    <li>Lisez d’abord le diagnostic EFLEX s’il est affiché : il indique une cause probable quand le signal est clair.</li>
                    <li>Consultez les journaux pour confirmer la cause exacte.</li>
                    <li>Appliquez la correction (variable, configuration, dépendance, port, Dockerfile/Compose, accès dépôt).</li>
                    <li>Relancez un déploiement et vérifiez que le nouveau statut passe en ligne.</li>
                  </ol>
                }
                expected={
                  <p>
                    Vous obtenez soit un diagnostic actionnable, soit des journaux suffisants pour identifier la correction. Après correction et nouveau déploiement réussi, la nouvelle version remplace la précédente.
                  </p>
                }
                ifItFails={
                  <p>
                    Si la cause reste incertaine, rassemblez l’ID du projet, l’ID du déploiement, l’heure, l’action effectuée et le message observé avant de contacter le support. N’incluez aucun secret dans les éléments partagés.
                  </p>
                }
              />
              <div className="rounded-xl border border-primary/20 bg-primary/5 p-4 text-sm text-muted-foreground">
                <p className="font-medium text-foreground">À retenir</p>
                <p className="mt-1">
                  Un déploiement échoué n’efface pas la version déjà en ligne. Le remplacement se fait uniquement après un nouveau déploiement réussi.
                </p>
              </div>
            </DocSection>

            <DocSection
              id="depannage"
              title="Dépannage"
              intro="Utilisez cette section pour partir d’un symptôme observé, identifier une cause probable, puis appliquer une action concrète."
            >
              <Troubleshooting items={troubleshootingItems} />
              <div className="rounded-xl border border-border bg-muted/20 p-4 text-sm text-muted-foreground">
                <p className="font-medium text-foreground">Avant de contacter le support</p>
                <ul className="mt-2 list-disc space-y-1 pl-5">
                  <li>Notez l’ID du projet et, si possible, l’ID du déploiement.</li>
                  <li>Indiquez l’heure, l’action effectuée et le message exact observé.</li>
                  <li>Joignez les journaux utiles sans exposer de secrets, jetons ou données sensibles.</li>
                </ul>
              </div>
            </DocSection>

            <DocSection
              id="limites-bonnes-pratiques"
              title="Limites et bonnes pratiques"
              intro="EFLEX simplifie le déploiement et l’exploitation, mais certaines limites doivent être prises en compte pour éviter les mauvaises hypothèses."
            >
              <div className="grid gap-4 md:grid-cols-2">
                <div className="rounded-xl border border-warning/30 bg-warning/10 p-4 sm:p-5">
                  <h3 className="text-sm font-semibold text-foreground sm:text-base">Limites à connaître</h3>
                  <ul className="mt-3 list-disc space-y-2 pl-5 text-sm text-foreground/90">
                    <li><span className="font-medium text-foreground">Sauvegarde ≠ restauration testée :</span> une sauvegarde existante ne garantit pas à elle seule qu’une restauration a été validée.</li>
                    <li><span className="font-medium text-foreground">Volume ≠ sauvegarde :</span> un volume persistant aide à conserver des données, mais il ne remplace pas une stratégie de sauvegarde.</li>
                    <li><span className="font-medium text-foreground">Rollback applicatif ≠ restauration complète :</span> un retour arrière d’application ne restaure pas automatiquement la base de données, les volumes ni les variables d’environnement.</li>
                    <li><span className="font-medium text-foreground">Compatibilité :</span> la détection automatique aide au démarrage, mais certains projets nécessitent des ajustements de configuration.</li>
                  </ul>
                </div>
                <div className="rounded-xl border border-border bg-card p-4 sm:p-5">
                  <h3 className="text-sm font-semibold text-foreground sm:text-base">Bonnes pratiques</h3>
                  <ul className="mt-3 list-disc space-y-2 pl-5 text-sm text-muted-foreground">
                    <li><span className="font-medium text-foreground">Secrets :</span> utilisez les variables d’environnement EFLEX, jamais le code source.</li>
                    <li><span className="font-medium text-foreground">Déploiements :</span> vérifiez les variables et la configuration avant un premier lancement ou un changement sensible.</li>
                    <li><span className="font-medium text-foreground">Données critiques :</span> définissez votre propre stratégie de sauvegarde et testez régulièrement la restauration.</li>
                    <li><span className="font-medium text-foreground">Incidents :</span> partez des journaux et du diagnostic avant de modifier plusieurs paramètres à la fois.</li>
                  </ul>
                </div>
              </div>

              <div className="mt-6 flex flex-wrap gap-3">
                <Link
                  href="/contact"
                  className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-primary px-5 text-sm font-semibold text-primary-foreground transition-colors duration-200 ease-out-expo hover:bg-primary/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <LifeBuoy className="h-4 w-4" aria-hidden="true" />
                  Contacter le support
                </Link>
                <Link
                  href="/status"
                  className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-input bg-background px-5 text-sm font-semibold text-foreground transition-colors duration-200 ease-out-expo hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <BookOpen className="h-4 w-4" aria-hidden="true" />
                  Voir le statut
                </Link>
              </div>
            </DocSection>
          </div>
        </div>
      </main>
      <SiteFooter />
    </div>
  )
}
