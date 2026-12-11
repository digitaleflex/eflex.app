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
        title="Fournir votre propre Dockerfile ou Compose"
        lead="Quand l’automatisation ne suffit pas, vous gardez le contrôle total du build."
      >
        <p>
          Un <Code>Dockerfile</Code> à la racine (ou dans <Code>docker/</Code>) désactive la détection de
          framework : EFLEX déploie votre image. Un <Code>docker-compose.yml</Code> fourni décrit
          l’application et ses services voisins ; il prime sur le Dockerfile au même endroit.
        </p>
        <CodeBlock label="eflex.json — exemple explicite">{`{
  "version": 1,
  "framework": "nextjs",
  "runtime": "node@22",
  "root": "",
  "install": "pnpm install --frozen-lockfile",
  "build": "pnpm build",
  "start": "pnpm start",
  "port": 3000
}`}</CodeBlock>
        <ul className="list-disc space-y-2 pl-5">
          <li>Un <Code>eflex.json</Code> valide est prioritaire sur toute détection automatique.</li>
          <li>Un <Code>eflex.json</Code> invalide fait échouer l’analyse : il ne retombe pas silencieusement sur une autre détection.</li>
          <li>Le plan ne contient jamais de secrets : n’y mettez pas de variables sensibles.</li>
        </ul>
        <p>
          La liste des frameworks reconnus et les règles de priorité sont dans{" "}
          <InlineLink href="/docs/frameworks">Dépôts et frameworks</InlineLink>.
        </p>
      </DocSection>
    </>
  )
}
