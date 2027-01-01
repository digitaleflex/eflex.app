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
  title: 'Déployer une application',
  description:
    'Cycle de déploiement EFLEX : déclencheurs, états, journaux, annulation, redéploiement et retour arrière.',
}

export default function DeploiementPage() {
  return (
    <>
      <DocPageHeader
        badge="Guide"
        title="Déployer une application"
        description="Comprendre quand un déploiement démarre, ce qui se passe à chaque étape, comment le suivre et comment revenir en arrière sans perdre de données."
      />

      <DocSection
        id="declencheurs"
        title="Qu’est-ce qui déclenche un déploiement ?"
        lead="Plusieurs actions créent un déploiement, mais elles passent toutes par la même file."
      >
        <ul className="list-disc space-y-2 pl-5">
          <li>La création d’un projet, qui enfile un premier déploiement.</li>
          <li>Un redéploiement demandé depuis le portail, éventuellement pour une application précise.</li>
          <li>Un <Code>push</Code> sur la branche de production, reçu par le webhook GitHub.</li>
          <li>La vérification réussie d’un domaine personnalisé, qui programme un déploiement pour appliquer la configuration.</li>
        </ul>
        <Callout variant="info" title="Un seul déploiement actif par application">
          Une application déjà en cours de déploiement n’en reçoit pas un second : la demande est
          ignorée plutôt que mise en double. Ce verrou évite deux workers qui modifient le même
          service en même temps.
        </Callout>
      </DocSection>

      <DocSection
        id="etapes"
        title="Les étapes d’un déploiement"
        lead="Le portail affiche le statut courant. Les journaux donnent le détail de l’étape."
      >
        <DocTable
          head={['État affiché', 'Ce qui se passe', 'Ce que vous pouvez vérifier']}
          rows={[
            ['En file d’attente', 'Le job attend dans la file Redis.', 'Qu’un worker tourne et qu’aucun autre déploiement n’occupe l’application.'],
            ['Analyse du dépôt', 'Lecture du dépôt au commit visé et résolution du plan de build.', 'Le framework détecté, les commandes, le port et les avertissements.'],
            ['Préparation de l’application', 'Création ou mise à jour de la ressource de déploiement.', 'Que les identifiants et la configuration sont disponibles.'],
            ['Construction de l’image', 'Installation des dépendances et build.', 'La première erreur réelle dans les journaux de build.'],
            ['Déploiement en cours', 'Envoi de l’image, démarrage, routage et certificat.', 'Les journaux de démarrage et la santé de l’application.'],
            ['En ligne', 'Le service répond. État terminal.', 'L’URL en HTTPS et les fonctionnalités qui dépendent des variables.'],
          ]}
        />
      </DocSection>

      <DocSection
        id="suivre"
        title="Suivre et lire un déploiement"
        lead="Le statut seul ne dit pas pourquoi ça a échoué. Les journaux, oui."
      >
        <ul className="list-disc space-y-2 pl-5">
          <li>Ouvrez le panneau de déploiement du projet : il se rafraîchit régulièrement et affiche l’état courant.</li>
          <li>Les journaux de build sont disponibles en direct et en lecture seule. Les secrets connus y sont masqués.</li>
          <li>Cherchez la <strong className="text-foreground">première</strong> erreur, pas la dernière : une erreur de dépendance produit souvent une longue série d’échecs en cascade.</li>
          <li>Pour un échec d’analyse, vérifiez l’accès au dépôt et la validité d’un éventuel <Code>eflex.json</Code>.</li>
        </ul>
      </DocSection>

      <DocSection
        id="deploiements-hebergement"
        title="Déploiements côté hébergement"
        lead="Au-delà de l’historique EFLEX, l’hébergement conserve son propre historique par application."
      >
        <ul className="list-disc space-y-2 pl-5">
          <li>Consultation en lecture seule de l’historique des déploiements pour chaque application du projet.</li>
          <li>Utile pour le diagnostic et la réconciliation entre EFLEX et l’hébergement.</li>
          <li>Une erreur côté hébergement est renvoyée par application, sans bloquer les autres.</li>
          <li>Réservé aux membres autorisés du projet (isolation par organisation).</li>
        </ul>
        <Callout variant="info" title="Diagnostic, pas pilotage">
          Cette vue est destinée au diagnostic et à la réconciliation. Le pilotage des déploiements se fait
          depuis EFLEX (création, annulation, redéploiement, retour arrière).
        </Callout>
      </DocSection>

      <DocSection
        id="annuler"
        title="Annuler un déploiement"
        lead="Un déploiement qui n’a pas atteint un état terminal peut être annulé."
      >
        <p>
          L’annulation retire le job de la file et demande l’annulation côté infrastructure quand le
          déploiement est déjà avancé. Le statut passe en <strong className="text-foreground">Annulé</strong>{" "}
          si la transition est encore autorisée. Un déploiement arrivé à un état terminal
          (<Code>live</Code>, <Code>failed</Code>, <Code>cancelled</Code>) ne peut plus changer d’état.
        </p>
        <Callout variant="tip">
          Annuler un déploiement ne modifie pas la version déjà en ligne. C’est le même principe qu’un
          échec : rien n’est remplacé tant qu’un nouveau déploiement n’a pas réussi.
        </Callout>
      </DocSection>

      <DocSection
        id="timeout"
        title="Déploiement bloqué et watchdog"
        lead="Un job perdu ne doit pas laisser l’application verrouillée indéfiniment."
      >
        <p>
          Un watchdog passe régulièrement en revue les déploiements non terminaux. Au-delà du délai
          configuré (90 minutes par défaut, ajustable par l’exploitant), un déploiement trop ancien est
          marqué en échec. L’application redevient alors disponible pour un nouveau déploiement.
        </p>
        <p>
          Si cela arrive souvent, ce n’est pas un problème d’interface : cherchez un build trop long,
          une ressource saturée ou un worker arrêté. Consultez{" "}
          <InlineLink href="/docs/depannage">Dépannage</InlineLink>.
        </p>
      </DocSection>

      <DocSection
        id="multi-applications"
        title="Projets multi-applications"
        lead="Un monorepo peut contenir plusieurs applications déployables, chacune avec son dossier racine."
      >
        <p>
          Quand la fonctionnalité multi-applications est activée pour votre organisation, la création
          de projet accepte jusqu’à 10 dossiers. Chaque dossier est ré-analysé côté serveur au même
          commit, puis déployé comme une application distincte. Les applications d’un même lancement
          partagent un identifiant de lot, ce qui permet de suivre leur résultat groupé.
        </p>
        <ul className="list-disc space-y-2 pl-5">
          <li>Le verrou « un seul déploiement actif » s’applique par application, pas au lot entier.</li>
          <li>Chaque application a son propre nom, son propre domaine et ses propres journaux.</li>
          <li>Un framework inconnu dans un dossier fait échouer la demande au lieu de déployer une supposition.</li>
          <li>Le quota compte les applications, pas seulement les projets.</li>
        </ul>
        <Callout variant="warning" title="Fonctionnalité conditionnelle">
          Multi-applications dépend de la configuration de la plateforme (drapeau{" "}
          <Code>EFLEX_MULTI_APP</Code>). Si elle est désactivée, une demande de plusieurs applications
          est refusée et le comportement mono-application reste inchangé.
        </Callout>
      </DocSection>

            <DocSection
        id="docker-compose"
        title="Projet Docker Compose (standard EFLEX)"
        lead="Quand le dépôt fournit un compose, EFLEX le déploie tel quel (aucune réécriture). Le fichier doit respecter les standards du proxy EFLEX pour que le domaine et le HTTPS fonctionnent."
      >
        <p>
          Fichiers reconnus (à la racine du projet analysé) : <Code>docker-compose.yml</Code>,{" "}
          <Code>docker-compose.yaml</Code>, <Code>compose.yml</Code>, <Code>compose.yaml</Code>. Un
          compose détecté a priorité sur un Dockerfile au même endroit ; seul un <Code>eflex.json</Code>{" "}
          valide le dépasse.
        </p>
        <Callout variant="warning" title="Compose de dev/test ≠ compose de prod">
          Si un compose de test (ex. base Postgres locale seule) est à la racine, EFLEX le déploiera
          comme application. Aucun service HTTP détecté = aucun domaine attaché = pas de SSL. Renommez
          le compose de test (ex. <Code>docker-compose.test.yml</Code>) ou forcez la bonne config avec
          un <Code>eflex.json</Code>. Après correction sur un projet existant, recréez le projet (le
          redeploy ne relance pas la détection).
        </Callout>

        <h3 className="mt-6 text-base font-semibold text-foreground">Standards de routage (obligatoires)</h3>
        <p>
          Le mapping de domaine est configuré côté plateforme, mais le routage effectif dépend des
          labels Traefik déclarés sur le service exposé dans votre compose.
        </p>
        <ul className="list-disc space-y-2 pl-5">
          <li>Entrypoints proxy EFLEX : <Code>web</Code> (HTTP) et <Code>websecure</Code> (HTTPS).</li>
          <li>Résolveur de certificat : <Code>letsencrypt</Code>.</li>
          <li>Réseau Docker partagé : <Code>proxy</Code> (externe).</li>
          <li>Déclarez une liaison explicite <Code>traefik.http.routers.&lt;nom&gt;.service=&lt;nom&gt;</Code> (sans elle, Traefik peut refuser le routeur quand plusieurs services sont présents).</li>
          <li>Le service exposé doit écouter sur un port interne réel et être déclaré via <Code>loadbalancer.server.port</Code>.</li>
        </ul>

        <CodeBlock label="docker-compose.yml (modèle EFLEX)">{`services:
  web:
    image: mon-image:latest
    labels:
      - traefik.enable=true
      - traefik.docker.network=proxy
      - traefik.http.routers.mon-app.rule=Host(\`mon-app.eflex.app\`)
      - traefik.http.routers.mon-app.entrypoints=websecure
      - traefik.http.routers.mon-app.tls=true
      - traefik.http.routers.mon-app.tls.certresolver=letsencrypt
      - traefik.http.routers.mon-app.service=mon-app
      - traefik.http.services.mon-app.loadbalancer.server.port=3000
    networks:
      - default
      - proxy

networks:
  proxy:
    external: true`}</CodeBlock>
        <ul className="list-disc space-y-2 pl-5">
          <li>Remplacez <Code>mon-app</Code> par un nom de routeur/service unique, le domaine par le vôtre, et <Code>3000</Code> par le port interne réel.</li>
          <li>Le service exposé doit être connecté au réseau externe <Code>proxy</Code> (et garder <Code>default</Code> si d’autres services du compose doivent le joindre).</li>
          <li>Pour plusieurs domaines : <Code>Host(`a.example.com`) || Host(`b.example.com`)</Code>.</li>
        </ul>

        <h3 className="mt-6 text-base font-semibold text-foreground">Règles et limites (sécurité / plateforme)</h3>
        <ul className="list-disc space-y-2 pl-5">
          <li>Refusés : <Code>privileged</Code>, <Code>network_mode: host/container</Code>, montages de l’hôte, <Code>cap_add</Code>, <Code>devices</Code>, <Code>security_opt</Code>, <Code>volumes_from</Code>, pilotes/options de volume, volumes/réseaux externes ou nommés (sauf le réseau <Code>proxy</Code>), <Code>include</Code>/<Code>extends.file</Code>, labels <Code>coolify.*</Code>, routeurs Traefik TCP/UDP et règles HTTP hors des domaines du projet.</li>
          <li>EFLEX ne réécrit pas le compose : volumes, ordre de démarrage, migrations et commandes de démarrage restent sous votre responsabilité (déclarez les migrations dans le compose, ex. service one-shot <Code>restart: &quot;no&quot;</Code>).</li>
          <li>Le domaine/HTTPS ne peut être rattaché automatiquement que si un service HTTP est identifiable. Sinon, corrigez le compose ou utilisez un <Code>eflex.json</Code>.</li>
          <li>Le plan/détection est stocké au projet : après modification du compose ou ajout d’un <Code>eflex.json</Code>, recréez le projet (ou refaites l’analyse) pour prendre en compte le changement.</li>
        </ul>
      </DocSection>

      <DocSection
        id="retour-arriere"
        title="Retour arrière (rollback)"
        lead="Revenir à un déploiement réussi précédent redéploie son commit, pas son état de données."
      >
        <p>
          Depuis l’historique, un déploiement réussi peut servir de cible à un retour arrière. EFLEX
          recrée alors un déploiement sur le commit de cette version. C’est utile pour retirer rapidement une
          régression applicative.
        </p>
        <Callout variant="danger" title="Un rollback applicatif n’est pas une restauration complète">
          Il ne restaure ni la base de données, ni les volumes, ni les variables d’environnement, ni
          les fichiers uploadés. Si la régression a modifié des données, un retour de code peut même
          être incompatible avec la base actuelle. Préparez une vraie procédure de restauration pour
          les données critiques.
        </Callout>
      </DocSection>

      <DocSection
        id="bonnes-pratiques"
        title="Bonnes pratiques"
        lead="Ce qui réduit le nombre de déploiements impossibles à diagnostiquer."
      >
        <ul className="list-disc space-y-2 pl-5">
          <li>Déployez une branche dédiée à la production, pas une branche de travail locale.</li>
          <li>Vérifiez les variables avant un changement sensible : une variable manquante produit parfois un échec au démarrage, pas au build.</li>
          <li>Un changement à la fois. Un déploiement qui corrige trois causes en même temps ne dit pas laquelle était la bonne.</li>
          <li>Lisez les journaux complets avant de relancer : relancer sans corriger reproduit souvent le même échec.</li>
          <li>Testez la restauration de vos données séparément du déploiement applicatif.</li>
        </ul>
      </DocSection>
    </>
  )
}
