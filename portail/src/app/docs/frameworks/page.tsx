import type { Metadata } from 'next'

import {
  Callout,
  Code,
  DocPageHeader,
  DocSection,
  DocTable,
  InlineLink,
} from '@/components/docs/doc-blocks'

export const metadata: Metadata = {
  title: 'Dépôts et frameworks',
  description:
    'Frameworks détectés par EFLEX, ordre de priorité, monorepos, Dockerfile, Compose et configuration explicite eflex.json.',
}

export default function FrameworksPage() {
  return (
    <>
      <DocPageHeader
        badge="Guide"
        title="Dépôts et frameworks"
        description="EFLEX analyse votre dépôt de façon déterministe : même contenu, même résultat. Voici ce qu’il reconnaît et comment imposer votre configuration quand la convention ne suffit pas."
      />

      <DocSection
        id="priorite"
        title="Ordre de priorité de la détection"
        lead="Le premier niveau disponible gagne. Comprendre cet ordre explique la plupart des « pourquoi ce framework ? »."
      >
        <ol className="list-decimal space-y-2 pl-5">
          <li>
            <strong className="text-foreground">eflex.json valide</strong> : configuration explicite, confiance
            maximale. Elle remplace la détection, qui reste visible en alternatives.
          </li>
          <li>
            <strong className="text-foreground">Compose fourni</strong> : <Code>docker-compose.y(a)ml</Code> ou{" "}
            <Code>compose.y(a)ml</Code>. Il décrit aussi les services voisins, donc il prime sur un Dockerfile.
          </li>
          <li>
            <strong className="text-foreground">Dockerfile</strong> : vous contrôlez le build ; le plan reste minimal.
          </li>
          <li>
            <strong className="text-foreground">Résolution de monorepo</strong> : un dossier applicatif est recherché
            selon les conventions du dépôt.
          </li>
          <li>
            <strong className="text-foreground">Détection par convention</strong> : fichiers et dépendances reconnus.
          </li>
        </ol>
        <Callout variant="warning" title="Un eflex.json invalide ne retombe pas sur la convention">
          L’analyse renvoie un plan vide avec un avertissement nommant l’erreur. Mieux vaut échouer
          explicitement que déployer autre chose que ce qui est demandé.
        </Callout>
      </DocSection>

      <DocSection
        id="stacks"
        title="Stacks reconnues"
        lead="La table indique le framework retourné et le comportement par défaut. La détection d’une stack ne garantit pas à elle seule un déploiement de production réussi."
      >
        <DocTable
          head={['Détection', 'Framework', 'Runtime', 'Port par défaut']}
          rows={[
            [<Code key="a">eflex.json</Code>, 'eflex-config', 'déclaré ou déduit', 'déclaré ou 3000'],
            ['Compose fourni', 'compose', 'docker@1', '80 (ou port HTTP détecté)'],
            [<Code key="b">Dockerfile</Code>, 'docker', 'docker@1', '3000 (ou EXPOSE)'],
            [<Code key="c">next</Code>, 'nextjs', 'node', '3000'],
            [<Code key="d">nuxt</Code>, 'nuxt', 'node', '3000'],
            [<Code key="e">astro</Code>, 'astro', 'static@1', '80'],
            [<Code key="f">vite</Code>, 'vite', 'static@1', '80'],
            [<Code key="g">svelte / @sveltejs/kit</Code>, 'svelte', 'static@1', '80'],
            [<Code key="h">remix / @remix-run/*</Code>, 'remix', 'node', '3000'],
            [<Code key="i">solid-start</Code>, 'solidstart', 'node', '3000'],
            [<Code key="j">@redwoodjs/*</Code>, 'redwoodjs', 'node', '3000'],
            [<Code key="k">react-scripts</Code>, 'react', 'static@1', '80'],
            [<Code key="l">NestJS, Express, Fastify, Koa, Hono</Code>, 'node', 'node', '3000'],
            ['Laravel (framework + artisan)', 'laravel', 'php 8.2/8.3/8.4', '80'],
            ['Autre PHP', 'php', 'php 8.2/8.3/8.4', '80'],
            [<Code key="m">go.mod</Code>, 'go', 'go (version du module)', '8080'],
            ['FastAPI, Flask, Django, WSGI', 'python', 'python@3.12', '8000'],
            ['package.json + build + index.html', 'static', 'static@1', '80'],
            [<Code key="n">index.html</Code>, 'static', 'static@1', '80'],
          ]}
          caption="Le port est celui attendu par défaut ; une application doit écouter sur ce port dans le conteneur."
        />
      </DocSection>

      <DocSection
        id="monorepos"
        title="Monorepos"
        lead="EFLEX reconnaît les workspaces les plus courants et cherche l’application réelle."
      >
        <p>Les conventions reconnues incluent <Code>pnpm-workspace.yaml</Code>, <Code>turbo.json</Code>, <Code>nx.json</Code>, <Code>lerna.json</Code> et le champ <Code>workspaces</Code> de <Code>package.json</Code>.</p>
        <ul className="list-disc space-y-2 pl-5">
          <li>Une seule application candidate est résolue automatiquement, avec une confiance légèrement réduite.</li>
          <li>Plusieurs applications candidates produisent une question explicite et deux plans alternatifs.</li>
          <li>Quand la fonctionnalité multi-applications est activée, vous pouvez déclarer plusieurs dossiers racine pour un même projet.</li>
        </ul>
        <p>
          Si la résolution se trompe de dossier, corrigez la racine via <Code>eflex.json</Code> (
          <Code>root</Code>) plutôt que de déplacer des fichiers pour satisfaire la détection.
        </p>
      </DocSection>

      <DocSection
        id="constructeur"
        title="Constructeur de build (Nixpacks ou Railpack)"
        lead="EFLEX choisit le constructeur automatiquement. Le réglage par défaut de la plateforme est Nixpacks ; Railpack n’est utilisé que si l’exploitant a activé le drapeau EFLEX_BUILD_PACK=railpack. Le choix ne se fait pas depuis l’interface projet."
      >
        <ul className="list-disc space-y-2 pl-5">
          <li>
            <strong className="text-foreground">Automatique (recommandé)</strong> : Nixpacks par défaut. Railpack est utilisé si
            l’exploitant a activé le drapeau <Code>EFLEX_BUILD_PACK=railpack</Code> côté plateforme, sauf pour
            les projets PHP qui restent sur Nixpacks (Composer y est disponible à l’étape d’installation).
          </li>
          <li>
            <strong className="text-foreground">Nixpacks</strong> : constructeur historique, souvent le
            plus compatible pour PHP et les stacks classiques.
          </li>
          <li>
            <strong className="text-foreground">Railpack</strong> : successeur, adapté aux stacks JS
            modernes. À essayer si votre dépôt en a besoin.
          </li>
        </ul>
        <p>
          Le changement s’applique au prochain déploiement, pas aux applications déjà en ligne. Un{" "}
          <Code>Dockerfile</Code> ou un <Code>docker-compose</Code> fourni dans le dépôt reste
          prioritaire sur ce réglage.
        </p>
        <Callout variant="tip" title="Avant de modifier votre code">
          Si un build échoue sur une commande introuvable (<Code>next</Code>, <Code>composer</Code>…),
          essayez de signaler le problème au support ou à l’exploitant, qui peut activer l’autre constructeur
          côté plateforme. Si les deux échouent, le problème vient probablement de la commande de build ou
          des dépendances.
        </Callout>
      </DocSection>

      <DocSection
        id="confiance"
        title="Confiance, avertissements et questions"
        lead="L’analyse explique toujours son résultat. Lisez-la avant de valider."
      >
        <ul className="list-disc space-y-2 pl-5">
          <li>La confiance est un score entre 0 et 1. Un <Code>eflex.json</Code> vaut 1.</li>
          <li>Une question n’apparaît que lorsque la confiance est insuffisante : elle propose un choix actionnable.</li>
          <li>Un avertissement signale une limite connue (par exemple une optimisation de démarrage recommandée), pas un échec.</li>
          <li>Au plus deux plans alternatifs sont proposés pour vous aider à trancher.</li>
        </ul>
        <Callout variant="tip" title="Corrigez à la bonne couche">
          Préférez <Code>eflex.json</Code> pour déclarer votre intention, un <Code>Dockerfile</Code> pour
          maîtriser entièrement le build, et un Compose seulement si vous assumez la description de
          plusieurs services. Empiler les trois niveaux rend le diagnostic plus difficile.
        </Callout>
      </DocSection>

      <DocSection
        id="forges"
        title="Plateformes Git supportées"
        lead="Le parcours principal utilise GitHub."
      >
        <p>
          GitLab et Bitbucket ne sont pas encore pris en charge comme source de déploiement. Ils
          apparaissent comme « bientôt » sur le site : ne prévoyez pas un projet client sur ces forges
          tant que ce n’est pas annoncé. Pour un dépôt hébergé ailleurs, fournir un{" "}
          <Code>Dockerfile</Code> ne remplace pas l’étape d’accès au dépôt.
        </p>
        <p>
          Le détail des plans et de leur validité est dans la{" "}
          <InlineLink href="/docs/configuration">configuration du projet</InlineLink> et le{" "}
          <InlineLink href="/docs/depannage">dépannage</InlineLink>.
        </p>
      </DocSection>
    </>
  )
}
