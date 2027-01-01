import type { Metadata } from 'next'

import {
  Callout,
  Code,
  CodeBlock,
  DocPageHeader,
  DocSection,
  DocTable,
  InlineLink,
} from '@/components/docs/doc-blocks'

export const metadata: Metadata = {
  title: 'Configurer un projet',
  description:
    'Variables d’environnement, domaines personnalisés, bases de données managées, paramètres du projet et connexion GitHub dans EFLEX.',
}

export default function ConfigurationPage() {
  return (
    <>
      <DocPageHeader
        badge="Guide"
        title="Configurer un projet"
        description="Après le premier déploiement, la configuration détermine ce que votre application reçoit, où elle répond et quelles données elle peut utiliser."
      />

      <DocSection
        id="variables"
        title="Variables d’environnement"
        lead="Les variables configurent l’application sans modifier son code. Elles servent surtout aux secrets et aux paramètres d’exécution."
      >
        <ul className="list-disc space-y-2 pl-5">
          <li>Ajoutez une variable une par une, ou collez un fichier <Code>.env</Code> entier pour en importer plusieurs.</li>
          <li>Les noms doivent correspondre exactement à ce que l’application attend, casse comprise.</li>
          <li>Les valeurs sont chiffrées avant stockage et ne sont jamais renvoyées en clair par l’API.</li>
          <li>Un import en lot accepte jusqu’à 200 variables et s’enregistre en une seule transaction.</li>
          <li>Un redéploiement est nécessaire si l’application lit ces variables au build ou au démarrage.</li>
        </ul>
        <Callout variant="warning" title="Ne mettez jamais un secret dans le code">
          Un secret commité reste dans l’historique Git même après suppression. Si cela vous est arrivé,
          changez le secret chez le fournisseur concerné, pas seulement dans le fichier.
        </Callout>
        <p>
          La page <InlineLink href="/docs/securite">Sécurité</InlineLink> détaille la responsabilité de
          chacun sur les secrets.
        </p>
      </DocSection>

      <DocSection
        id="domaines"
        title="Domaines personnalisés"
        lead="Une application EFLEX est déjà accessible sur un sous-domaine EFLEX. Un domaine personnalisé relie votre propre nom."
      >
        <p>Le parcours général :</p>
        <ol className="list-decimal space-y-1 pl-5">
          <li>Ajoutez le domaine depuis les paramètres du projet.</li>
          <li>Créez l’enregistrement DNS indiqué : <Code>CNAME</Code> vers le domaine EFLEX, ou <Code>A</Code>/<Code>AAAA</Code> vers les adresses du portail.</li>
          <li>Attendez la propagation DNS si nécessaire.</li>
          <li>Lancez la vérification depuis EFLEX.</li>
          <li>Une fois vérifié, un déploiement applique la configuration et le certificat HTTPS.</li>
        </ol>
        <ul className="list-disc space-y-2 pl-5">
          <li>Chaque projet peut avoir plusieurs domaines, dans la limite de son plan (5, 10, 25 ou 50 selon le plan).</li>
          <li>Les sous-domaines de la plateforme sont réservés : un domaine qui les imite est refusé.</li>
          <li>Pour un domaine racine, certains fournisseurs refusent un CNAME : utilisez alors un enregistrement A/AAAA.</li>
          <li>Un proxy DNS peut gêner la validation : désactivez-le temporairement si nécessaire.</li>
        </ul>
      </DocSection>

      <DocSection
        id="bases"
        title="Bases de données managées"
        lead="EFLEX peut provisionner une base PostgreSQL et/ou Redis pour un projet."
      >
        <DocTable
          head={['Type', 'Variable injectée', 'Sauvegardes']}
          rows={[
            ['PostgreSQL', <Code key="pg">DATABASE_URL</Code>, 'Sauvegardes planifiées, copie hors serveur si configurée.'],
            ['Redis', <Code key="redis">REDIS_URL</Code>, 'Non sauvegardé par EFLEX : considérez Redis comme un cache ou des données reconstructibles.'],
          ]}
        />
        <p>
          Une base peut être démarrée, arrêtée ou redémarrée depuis le portail. Sa suppression est une
          action destructrice : vérifiez qu’aucune donnée utile ne dépend encore d’elle.
        </p>
        <p>
          Les sauvegardes PostgreSQL sont planifiées automatiquement, puis visibles dans le panneau de
          la base : dernière réussite, historique, relance manuelle et restauration. La copie hors
          serveur dépend d’un stockage S3 configuré par l’exploitant ; sans elle, la sauvegarde reste
          sur le même serveur que la base. Le fonctionnement complet et les prérequis sont décrits dans{" "}
          <InlineLink href="/docs/exploitation">Exploitation et support</InlineLink>.
        </p>
        <Callout variant="danger" title="Volume ≠ sauvegarde, sauvegarde ≠ restauration testée">
          Un disque persistant conserve des données tant que le service tourne, mais il ne vous protège
          pas d’une suppression, d’une corruption ou d’une perte du serveur. Une sauvegarde existante
          ne garantit pas non plus qu’une restauration ait été validée. Voir{" "}
          <InlineLink href="/docs/exploitation">Exploitation et support</InlineLink>.
        </Callout>
      </DocSection>

      <DocSection
        id="cycle-vie"
        title="Cycle de vie de l’application"
        lead="Une application déployée peut être démarrée, arrêtée ou redémarrée sans la redéployer."
      >
        <ul className="list-disc space-y-2 pl-5">
          <li>Les actions sont réservées aux rôles qui peuvent gérer les projets (<Code>start</Code>, <Code>stop</Code>, <Code>restart</Code>).</li>
          <li>Elles s’appliquent à l’application sélectionnée (application principale par défaut ; précisez <Code>appId</Code> en multi-applications).</li>
          <li>Une application non encore déployée ne peut pas être démarrée (erreur 409).</li>
          <li>Le statut runtime est consultable en lecture seule ; les actions sont limitées par organisation (30 par minute).</li>
        </ul>
        <Callout variant="warning" title="Arrêter n’efface rien">
          Arrêter une application la rend inaccessible mais ne supprime pas son image ni ses données. Redémarrez-la pour la remettre en ligne.
        </Callout>
      </DocSection>

      <DocSection
        id="logs-execution"
        title="Journaux d’exécution"
        lead="Au-delà des journaux de build, EFLEX expose les journaux produits par l’application en cours d’exécution."
      >
        <ul className="list-disc space-y-2 pl-5">
          <li>Les journaux d’exécution sont distincts des journaux de build et ne sont disponibles qu’après un déploiement réussi.</li>
          <li>Les secrets connus y sont masqués, comme pour les journaux de build.</li>
          <li>Un flux en direct est disponible pour suivre les logs en temps réel.</li>
          <li>L’accès respecte l’isolation par organisation.</li>
        </ul>
      </DocSection>

      <DocSection
        id="metriques-analytics"
        title="Métriques, analytics, export et alertes"
        lead="EFLEX expose à la fois les métriques runtime de l’application et une mesure d’audience intégrée."
      >
        <h3 className="mt-6 text-base font-semibold text-foreground">Métriques runtime</h3>
        <ul className="list-disc space-y-2 pl-5">
          <li>CPU et mémoire de l’application, statut runtime, santé et redémarrages (nombre, date, raison).</li>
          <li>Disponibles uniquement après un déploiement réussi ; en mode dégradé si l’hébergement ne les expose pas.</li>
          <li>En multi-applications, précisez <Code>appId</Code> ; sinon le paramètre est exigé.</li>
        </ul>

        <h3 className="mt-6 text-base font-semibold text-foreground">Analytics (mesure d’audience)</h3>
        <ul className="list-disc space-y-2 pl-5">
          <li>Activation par projet avec clé publique et snippet à intégrer (mode standard ou avec consentement).</li>
          <li>Collecte paramétrable : chemin, référent, appareil, pays, UTM ; respect du <Code>DNT</Code> configurable.</li>
          <li>Événements personnalisés et objectifs (<Code>goalEvents</Code>).</li>
          <li>Rétention configurable (par défaut 90 jours maximum consultables) ; purge automatique des statistiques expirées.</li>
        </ul>

        <h3 className="mt-6 text-base font-semibold text-foreground">Alertes</h3>
        <ul className="list-disc space-y-2 pl-5">
          <li>Alertes sur baisse de trafic ou d’événements, avec seuil, baseline minimale, fenêtre et refroidissement.</li>
          <li>Requièrent l’activation préalable de la mesure d’audience.</li>
        </ul>

        <h3 className="mt-6 text-base font-semibold text-foreground">Export</h3>
        <ul className="list-disc space-y-2 pl-5">
          <li>Export JSON ou CSV des statistiques de pages, événements, totaux quotidiens et dimensions.</li>
          <li>L’export reflète les données effectivement conservées selon la rétention configurée.</li>
          <li>Réservé aux rôles qui gèrent les projets ; actions auditées et limitées en débit.</li>
        </ul>
      </DocSection>

      <DocSection
        id="rapport-projet"
        title="Rapport de projet"
        lead="EFLEX génère un rapport d’exploitation mensuel d’un projet à partir des données collectées."
      >
        <ul className="list-disc space-y-2 pl-5">
          <li>Paramètre <Code>month=AAAA-MM</Code> (mois obligatoire) et format <Code>json</Code> ou <Code>csv</Code>.</li>
          <li>Le rapport est produit à partir des données de mesure d’audience collectées pour le projet.</li>
          <li>Export CSV téléchargeable avec nom de fichier <Code>rapport-AAAA-MM.csv</Code>.</li>
          <li>Accès réservé aux membres autorisés du projet (isolation par organisation).</li>
        </ul>
        <Callout variant="info" title="Données collectées uniquement">
          Le rapport ne contient que les données effectivement collectées et conservées selon la rétention
          configurée ; il ne restaure ni n’extrapole rien.
        </Callout>
      </DocSection>

      <DocSection
        id="taches-planifiees"
        title="Tâches planifiées (cron)"
        lead="EFLEX permet de créer des tâches planifiées qui s’exécutent dans le conteneur de votre application."
      >
        <ul className="list-disc space-y-2 pl-5">
          <li>Fréquence exprimée en cron (5 champs) ou en raccourcis (<Code>hourly</Code>, <Code>daily</Code>, <Code>weekly</Code>, <Code>monthly</Code>).</li>
          <li>Commande sur une seule ligne, sans caractère de contrôle ; nom de tâche validé.</li>
          <li>Conteneur cible optionnel ; une application doit être déployée pour créer une tâche.</li>
          <li>La création et la modification sont réservées aux rôles qui gèrent les projets et sont auditées.</li>
          <li>La commande n’est jamais enregistrée dans le journal d’audit (elle peut contenir des secrets).</li>
          <li>Un historique des exécutions est consultable, et une tâche peut être déclenchée manuellement.</li>
          <li>La commande s’exécute dans le conteneur cible : elle dépend donc de l’état runtime de l’application.</li>
        </ul>
        <Callout variant="warning" title="Pas de secret dans la commande">
          La commande n’est pas journalisée, mais elle reste saisie côté portail. Préférez y appeler un script
          présent dans l’image et injectez les secrets via les variables d’environnement.
        </Callout>
      </DocSection>

      <DocSection
        id="previews"
        title="Aperçus (previews)"
        lead="EFLEX crée une instance préliminaire de votre application pour une pull request, avant promotion en production."
      >
        <ul className="list-disc space-y-2 pl-5">
          <li>Activation/désactivation par projet (<Code>previewsEnabled</Code>), réservée aux rôles qui gèrent les projets et audité.</li>
          <li>Un aperçu est créé par pull request sur le même dépôt ; les forks et les brouillons sont ignorés jusqu’à ce que la PR soit prête.</li>
          <li>Les aperçus utilisent la configuration de l’application sur l’hébergement, y compris ses variables d’environnement.</li>
          <li>Le nombre d’aperçus actifs est limité par projet (<Code>MAX_ACTIVE_PREVIEWS_PER_PROJECT</Code>).</li>
          <li>Chaque aperçu expose un statut, une URL et l’éventuelle erreur de déploiement.</li>
          <li>L’application principale doit déjà être déployée (identifiant d’application côté hébergement) pour que les aperçus soient « prêts ».</li>
        </ul>
        <Callout variant="warning" title="Secrets de production">
          Les prévisualisations réutilisent les variables d’environnement de production. Ne les activez pas si des
          secrets sensibles ne doivent pas être exposés à du code de revue.
        </Callout>
      </DocSection>

      <DocSection
        id="services-manages"
        title="Services managés (Coolify)"
        lead="En complément des bases managées, EFLEX provisionne des services one-click Coolify rattachés à votre projet."
      >
        <ul className="list-disc space-y-2 pl-5">
          <li>Création à partir d’un catalogue (types dépendants de l’instance hébergée) ; la disponibilité réelle est vérifiée avant provisionnement.</li>
          <li>Chaque service appartient au projet (nommage stable dérivé du slug du projet) et peut être démarré, arrêté, redémarré ou supprimé.</li>
          <li>Variables d’environnement configurables par service (redémarrage automatique pour application), domaines personnalisés applicables à un composant cible.</li>
          <li>Création, modification et suppression sont réservées aux rôles qui gèrent les projets et sont auditées (les valeurs de variables ne sont jamais journalisées).</li>
          <li>Les capacités exposées (provisionnable ou non) dépendent de l’instance d’hébergement ; une capacité non supportée est refusée avec la raison.</li>
        </ul>
        <Callout variant="warning" title="Secrets et accès">
          Les valeurs de variables d’un service ne sont jamais renvoyées en clair. Les domaines sont validés comme
          des domaines personnalisés classiques (pas de sous-domaine de la plateforme).
        </Callout>
      </DocSection>

      <DocSection
        id="transfert-projet"
        title="Transfert de projet vers une autre organisation"
        lead="Un projet peut changer d’organisation sans être recréé ni redéployé."
      >
        <ul className="list-disc space-y-2 pl-5">
          <li>L’acteur doit être propriétaire ou administrateur de l’organisation source et de l’organisation de destination.</li>
          <li>Un déploiement en cours bloque le transfert : terminez-le ou annulez-le d’abord.</li>
          <li>Le quota de projets de l’organisation de destination s’applique immédiatement.</li>
          <li>Seule la relation d’organisation change : variables chiffrées, domaines, bases et déploiements suivent le projet.</li>
          <li>Le transfert est conditionnel : si le projet a changé d’organisation entre-temps, l’opération est refusée.</li>
          <li>L’action est audité et déclenche un événement pour les deux organisations.</li>
        </ul>
        <Callout variant="info" title="Limitation de débit">
          Le transfert est limité à 10 requêtes par minute et par utilisateur, et 20 par minute et par organisation.
        </Callout>
      </DocSection>

      <DocSection
        id="parametres"
        title="Paramètres du projet"
        lead="Ces réglages changent ce qui est déployé et ce qui est conservé."
      >
        <ul className="list-disc space-y-2 pl-5">
          <li>Le <strong className="text-foreground">nom</strong> du projet, utilisé dans les libellés et les sous-domaines.</li>
          <li>La <strong className="text-foreground">branche de production</strong>, qui déclenche les redéploiements sur push.</li>
          <li>Les <strong className="text-foreground">variables d’environnement</strong>, modifiables à tout moment.</li>
          <li>La <strong className="text-foreground">suppression du projet</strong>, qui supprime d’abord l’application côté infrastructure. Un échec de suppression côté infrastructure annule la suppression locale.</li>
        </ul>
        <Callout variant="warning" title="La suppression est réelle">
          Supprimer un projet supprime son application Coolify et ses ressources associées. Exportez
          ou sauvegardez ce qui doit l’être avant, et vérifiez qu’aucune base managée ne contient des
          données à conserver.
        </Callout>
      </DocSection>

      <DocSection
        id="github"
        title="Connexion GitHub"
        lead="EFLEX lit les dépôts et déclenche les déploiements à partir de GitHub."
      >
        <ul className="list-disc space-y-2 pl-5">
          <li>
            <strong className="text-foreground">Application GitHub :</strong> accès fine portée par installation,
            recommandé pour les dépôts privés. Le flux peut être créé depuis le portail par un administrateur.
          </li>
          <li>
            <strong className="text-foreground">Jeton personnel (PAT) :</strong> solution de repli quand
            l’installation de l’application n’est pas disponible.
          </li>
          <li>
            <strong className="text-foreground">Webhook :</strong> un push sur la branche de production crée un
            déploiement. La signature de la requête est vérifiée et les livraisons sont traitées de façon idempotente.
          </li>
          <li>
            <strong className="text-foreground">Dépôt privé :</strong> EFLEX crée une clé de déploiement GitHub
            et une clé privée côté infrastructure, supprimées avec le projet.
          </li>
        </ul>
      </DocSection>

      <DocSection
        id="compose"
        title="Fournir votre propre Dockerfile, Compose ou eflex.json"
        lead="Quand l’automatisation ne suffit pas, vous gardez le contrôle total du build. Le fichier eflex.json est le moyen explicite de dire à EFLEX comment déployer votre dépôt."
      >
        <p>
          EFLEX applique un ordre de priorité strict (le premier niveau disponible gagne) :
        </p>
        <ol className="list-decimal space-y-1 pl-5">
          <li><strong className="text-foreground"><Code>eflex.json</Code> valide</strong> — configuration explicite, prioritaire sur tout.</li>
          <li><strong className="text-foreground">Compose fourni</strong> — <Code>docker-compose.yml</Code> / <Code>docker-compose.yaml</Code> / <Code>compose.yml</Code> / <Code>compose.yaml</Code> (il prime sur un Dockerfile au même endroit, car il décrit aussi les services voisins).</li>
          <li><strong className="text-foreground">Dockerfile</strong> — <Code>Dockerfile</Code> ou <Code>docker/Dockerfile</Code>.</li>
          <li><strong className="text-foreground">Détection automatique</strong> (framework/monorepo).</li>
        </ol>

        <Callout variant="warning" title="Un eflex.json invalide ne retombe pas sur la détection">
          Si le fichier est présent mais invalide, l’analyse échoue avec un avertissement explicite
          (plan vide). C’est volontaire : mieux vaut échouer clairement que déployer autre chose que
          ce que vous avez demandé.
        </Callout>

        <h3 className="mt-6 text-base font-semibold text-foreground">Quand utiliser <Code>eflex.json</Code> ?</h3>
        <ul className="list-disc space-y-2 pl-5">
          <li>La détection se trompe de framework, de dossier (<Code>root</Code>) ou de commandes.</li>
          <li>Le dépôt contient un <Code>docker-compose.yml</Code> réservé au dev/test (ex. une base Postgres locale) qui ne doit pas être déployé comme application.</li>
          <li>Vous voulez figer les commandes d’installation/build/démarrage et le port, sans écrire de Dockerfile.</li>
          <li>Vous déployez un monorepo et voulez pointer explicitement vers l’application à builder.</li>
        </ul>

        <h3 className="mt-6 text-base font-semibold text-foreground">Exemples</h3>
        <CodeBlock label="eflex.json — application Node/Next.js">{`{
  "version": 1,
  "framework": "nextjs",
  "runtime": "node@22",
  "root": "",
  "install": "pnpm install --frozen-lockfile",
  "build": "pnpm build",
  "start": "pnpm start",
  "port": 3000,
  "healthcheck": "/api/health"
}`}</CodeBlock>
        <CodeBlock label="eflex.json — forcer un Dockerfile (quand un compose de test existe à la racine)">{`{
  "version": 1,
  "framework": "docker",
  "runtime": "docker@1",
  "root": "",
  "port": 3000
}`}</CodeBlock>
        <CodeBlock label="eflex.json — app dans un sous-dossier (monorepo)">{`{
  "version": 1,
  "framework": "node",
  "runtime": "node@20",
  "root": "apps/api",
  "install": "npm ci",
  "build": "npm run build",
  "start": "npm run start",
  "port": 3000
}`}</CodeBlock>

        <h3 className="mt-6 text-base font-semibold text-foreground">Référence des champs</h3>
        <DocTable
          head={['Champ', 'Rôle', 'Remarques']}
          rows={[
            [<Code key="v">version</Code>, 'Version du schéma (obligatoire).', 'Toujours 1.'],
            [<Code key="f">framework</Code>, 'Framework retenu.', 'docker, compose, nextjs, nuxt, astro, vite, svelte, remix, solidstart, redwoodjs, node, laravel, php, python, go, react, static.'],
            [<Code key="r">runtime</Code>, 'Environnement d’exécution.', 'Format <famille>@<version> : node@22, php@8.3, python@3.12, go@1.22, static@1, docker@1.'],
            [<Code key="root">root</Code>, 'Dossier de l’application, relatif à la racine du dépôt.', '"" pour la racine. Sans / initial ni final, pas de "." ni "..".'],
            [<Code key="i">install</Code>, 'Commande d’installation des dépendances.', 'Ex. pnpm install --frozen-lockfile, npm ci, composer install --no-dev --optimize-autoloader.'],
            [<Code key="b">build</Code>, 'Commande de build.', 'Optionnelle (absente pour un site statique sans build ou une image Docker).'],
            [<Code key="s">start</Code>, 'Commande de démarrage du service.', 'Absente pour un site statique et pour docker@1.'],
            [<Code key="p">port</Code>, 'Port HTTP écouté par l’application.', 'Entier 1–65535 (ex. 3000 Node, 80 PHP/statique, 8000 Python, 8080 Go).'],
            [<Code key="h">healthcheck</Code>, 'Chemin HTTP de contrôle de santé.', 'Doit commencer par / (ex. /api/health).'],
            [<Code key="pub">publish</Code>, 'Dossier statique produit par le build.', 'Relatif à root, pour les runtimes static@1 (ex. dist, build, out).'],
            [<Code key="df">dockerfile</Code>, 'Chemin du Dockerfile.', 'Uniquement s’il n’est pas à la racine (ex. docker/Dockerfile), relatif à root.'],
            [<Code key="co">compose</Code>, 'Description d’un compose fourni.', 'Obligatoire si framework = compose : location, services[], service (service public).'],
            [<Code key="be">buildEnv</Code>, 'Variables de build (publiques).', 'Valeurs intégrées au bundle client (ex. NEXT_PUBLIC_*). Jamais de secret.'],
            [<Code key="sv">services</Code>, 'Services supplémentaires (workers, etc.).', 'Objet { nom: { command, replicas?, port?, healthcheck? } }.'],
            [<Code key="vo">volumes</Code>, 'Chemins persistants.', 'Ex. ["storage"].'],
            [<Code key="pd">postDeploy</Code>, 'Commandes exécutées après déploiement.', 'Ex. migrations (une par entrée).'],
            [<Code key="re">resources</Code>, 'Ressources du service principal.', '{ cpu (0.1–8), memoryMb (128–16384) }.'],
          ]}
        />

        <h3 className="mt-6 text-base font-semibold text-foreground">Règles importantes</h3>
        <ul className="list-disc space-y-2 pl-5">
          <li><strong className="text-foreground">Pas de secrets dans le plan.</strong> La clé <Code>env</Code> est interdite et <Code>buildEnv</Code> est public (bundle client). Les secrets se configurent dans l’onglet Variables d’environnement du projet.</li>
          <li><strong className="text-foreground"><Code>root</Code> = dossier de l’app.</strong> Les commandes <Code>install/build/start</Code> s’exécutent dans ce contexte ; pour un monorepo, pointez <Code>root</Code> vers le paquet à déployer.</li>
          <li><strong className="text-foreground">Compose fourni ≠ compose généré.</strong> Si EFLEX détecte un compose, il le déploie tel quel (aucune réécriture). Les volumes, migrations (<Code>postDeploy</Code>) et labels Traefik restent à votre charge dans le compose.</li>
          <li><strong className="text-foreground">Dockerfile.</strong> Un <Code>Dockerfile</Code> présent (racine ou <Code>docker/</Code>) fait déployer votre image ; un compose au même endroit reste prioritaire sur le Dockerfile, sauf si vous forcez avec un <Code>eflex.json</Code>.</li>
          <li><strong className="text-foreground">Port.</strong> L’application doit écouter sur le port déclaré (et sur <Code>0.0.0.0</Code> dans le conteneur), sinon le déploiement échoue ou reste inaccessible.</li>
        </ul>

        <Callout variant="warning" title="Modifier eflex.json sur un projet déjà créé">
          L’analyse est faite lors de la création du projet (et lors de l’analyse affichée avant
          création). Un redéploiement d’un projet existant réutilise le plan déjà enregistré : il ne
          relance pas la détection. Si vous ajoutez ou corrigez un <Code>eflex.json</Code> après coup,
          recréez le projet dans EFLEX (ou refaites une analyse via un nouveau projet) pour que le
          nouveau plan soit pris en compte.
        </Callout>
        <p>
          La liste des frameworks reconnus et l’ordre de priorité sont détaillés dans{" "}
          <InlineLink href="/docs/frameworks">Dépôts et frameworks</InlineLink>. Le contrat de schéma
          complet (référence technique) se trouve dans <Code>schema/README.md</Code> du dépôt.
        </p>
      </DocSection>
    </>
  )
}
