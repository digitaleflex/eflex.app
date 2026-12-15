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
  title: 'Dépannage',
  description:
    'Symptômes courants, causes probables et actions concrètes pour les déploiements et la configuration EFLEX.',
}

export default function DepannagePage() {
  return (
    <>
      <DocPageHeader
        badge="Aide"
        title="Dépannage"
        description="Partez du symptôme observé, pas de la solution que vous imaginez. La première cause listée est la plus fréquente, pas toujours la seule."
      />

      <DocSection
        id="methode"
        title="La méthode qui marche"
        lead="La plupart des déploiements en échec se règlent en trois lectures."
      >
        <ol className="list-decimal space-y-1 pl-5">
          <li>L’état atteint : analyse, build ou déploiement ?</li>
          <li>La première erreur réelle dans les journaux, pas la dernière ligne.</li>
          <li>La dernière modification faite entre un déploiement qui marchait et celui qui échoue.</li>
        </ol>
        <Callout variant="tip">
          Un changement à la fois. Si vous corrigez trois causes en même temps, vous ne saurez pas
          laquelle était la bonne.
        </Callout>
      </DocSection>

      <DocSection
        id="symptomes"
        title="Symptômes courants"
        lead="Chaque ligne donne une cause probable et une action vérifiable."
      >
        <DocTable
          head={['Symptôme', 'Cause probable', 'Action']}
          rows={[
            [
              'Échec pendant l’analyse',
              'Dépôt inaccessible, branche inexistante ou eflex.json invalide.',
              <span key="a">Vérifiez l’accès GitHub et la branche. Corrigez l’erreur de schéma signalée : un eflex.json invalide ne retombe pas sur la détection.</span>,
            ],
            [
              'Échec pendant le build',
              'Commande inadaptée, dépendance manquante, version de runtime incompatible.',
              <span key="b">Lisez la première erreur. Si les commandes détectées sont fausses, imposez-les via <Code>eflex.json</Code> ou un <Code>Dockerfile</Code>.</span>,
            ],
            [
              'Votre push GitHub ne déclenche rien',
              'Webhook absent, mauvais dépôt, ou push sur une autre branche que la branche de production.',
              <span key="c">Vérifiez la branche de production du projet et l’existence du webhook. Un push sur une branche de travail ne déclenche pas de déploiement.</span>,
            ],
            [
              'Dépôt privé inaccessible',
              'Installation GitHub ou jeton expiré, droits insuffisants.',
              <span key="d">Reconnectez GitHub dans le portail et vérifiez que l’application a accès au dépôt.</span>,
            ],
            [
              'Déploiement en file d’attente indéfiniment',
              'Worker arrêté, file saturée ou application déjà verrouillée par un déploiement actif.',
              <span key="e">Attendez le watchdog ou annulez le déploiement bloqué. Si tout est bloqué, l’exploitant doit vérifier la file et le worker.</span>,
            ],
            [
              'Construction ou déploiement qui dure trop longtemps',
              'Build trop long, ressources saturées ou worker interrompu.',
              <span key="f">Le watchdog marque l’essai en échec après le délai configuré (30 min par défaut). Optimisez l’image ou signalez la saturation.</span>,
            ],
            [
              'L’application démarre puis échoue',
              'Variable manquante, mal nommée, ou lue seulement au repos après un changement.',
              <span key="g">Comparez les noms exacts attendus et définis. Ajoutez ou corrigez, puis redéployez. Ne copiez pas un secret dans le code.</span>,
            ],
            [
              'Build réussi mais service inaccessible (502/504)',
              'L’application n’écoute pas sur le port attendu, crash au démarrage ou contrôle de santé en échec.',
              <span key="h">Vérifiez le port (<Code>PORT</Code> / plan détecté) et les journaux de démarrage. Une application qui écoute sur 127.0.0.1 au lieu de 0.0.0.0 dans le conteneur est une cause classique.</span>,
            ],
            [
              'Domaine personnalisé non vérifié',
              'DNS absent, mauvais type, valeur incorrecte, propagation incomplète ou proxy DNS.',
              <span key="i">Contrôlez l’enregistrement CNAME/A/AAAA demandé, attendez la propagation, désactivez temporairement un proxy, puis relancez la vérification.</span>,
            ],
            [
              'HTTPS absent ou certificat invalide',
              'DNS non propagé au moment du déploiement, ou vérification TLS en échec.',
              <span key="j">Vérifiez que le domaine pointe bien vers EFLEX, puis redéployez. Le certificat est contrôlé après le déploiement.</span>,
            ],
            [
              'Base créée mais l’application ne s’y connecte pas',
              'Variable non injectée, mauvais nom attendu, application non redéployée.',
              <span key="k">Vérifiez <Code>DATABASE_URL</Code> / <Code>REDIS_URL</Code>, adaptez le nom attendu par le code, puis redéployez.</span>,
            ],
            [
              'Mauvais compose détecté (ex. compose de test) / domaine non rattaché, SSL auto-signé',
              'Un docker-compose.yml/compose.yml de dev ou de test est présent à la racine : EFLEX le déploie tel quel (prioritaire sur le Dockerfile) et n’attache pas de domaine si aucun service HTTP n’est identifié.',
              <span key="compose-test">Vérifiez le plan détecté. Si le compose racine n’est pas le compose de prod, renommez-le (ex. <Code>docker-compose.test.yml</Code>) et fournissez le vrai compose/Dockerfile, ou ajoutez un <Code>eflex.json</Code> qui force le bon framework (<Code>docker</Code>/<Code>nextjs</Code>/…) et le bon <Code>root</Code>. Attention : un redéploiement ne relance pas la détection sur un projet existant (le plan stocké est réutilisé) — après correction du repo, recréez le projet (ou refaites une analyse via la création) pour appliquer le nouveau plan.</span>,
            ],
            [
              'Compose refusé',
              'Configuration jugée dangereuse : privileged, montage hôte, réseau externe, label réservé, routeur hors domaine…',
              <span key="l">Lisez le motif du refus. Simplifiez le compose. Ne demandez pas un assouplissement sans revue de sécurité.</span>,
            ],
            [
              'Quota de projets ou de domaines dépassé',
              'Limite du plan atteinte.',
              <span key="m">Supprimez un élément inutilisé ou changez de plan depuis la facturation. Le message indique la limite concernée.</span>,
            ],
            [
              'Nouveaux déploiements bloqués sans erreur de build',
              'Mode maintenance ou abonnement en fin de grâce (past_due).',
              <span key="n">Consultez la page de statut et la carte Abonnement de l’organisation. Réactivez l’abonnement si nécessaire.</span>,
            ],
            [
              'Déploiement échoué, mais la production semble inchangée',
              'Comportement normal : un échec ne remplace pas la version en ligne.',
              <span key="o">Corrigez la cause et relancez. La version actuelle reste servie jusqu’à un déploiement réussi.</span>,
            ],
          ]}
        />
      </DocSection>

      <DocSection
        id="en-ligne-mais-inaccessible"
        title="Le déploiement est « En ligne » mais le site ne s’affiche pas"
        lead="« En ligne » signifie que le conteneur tourne. L’accès public dépend aussi du DNS, du proxy et du certificat."
      >
        <ol className="list-decimal space-y-2 pl-5">
          <li><strong className="text-foreground">DNS</strong> : le domaine doit pointer vers l’IP du serveur EFLEX/Traefik. Vérifiez avec <Code>dig +short votre-domaine</Code>. Une ancienne IP (cache DNS ou enregistrement obsolète) provoque un timeout.</li>
          <li><strong className="text-foreground">Port 443 joignable</strong> : un timeout TCP sur 443 (sans réponse TLS) indique en général un pare-feu, une mauvaise IP ou aucun proxy en écoute.</li>
          <li><strong className="text-foreground">Route Traefik</strong> : une réponse <Code>404 page not found</Code> de Traefik signifie que le conteneur tourne mais qu’aucun routeur ne correspond au domaine.</li>
          <li><strong className="text-foreground">Certificat</strong> : « connexion non privée » avec un routeur absent/invalide donne souvent le certificat par défaut de Traefik. Une fois la route valide et le DNS correct, Let’s Encrypt est émis automatiquement.</li>
          <li><strong className="text-foreground">Projet Docker Compose</strong> : vérifiez les labels Traefik (entrypoint <Code>websecure</Code>, <Code>tls.certresolver=letsencrypt</Code>, liaison <Code>routers.&lt;nom&gt;.service=&lt;nom&gt;</Code>, <Code>traefik.docker.network=proxy</Code>) et que le service est sur le réseau externe <Code>proxy</Code>. Voir <InlineLink href="/docs/deploiement#docker-compose">le standard Compose</InlineLink>.</li>
        </ol>
        <Callout variant="info" title="Diagnostic rapide">
          Testez depuis un poste fiable : <Code>curl -I https://votre-domaine</Code>. Comparez avec la résolution DNS réelle. Consultez aussi les journaux de déploiement (message de repli « mapping de domaine… ») et les journaux Traefik côté infrastructure.
        </Callout>
      </DocSection>

      <DocSection
        id="logs"
        title="Bien lire les journaux"
        lead="Les journaux masquent les secrets connus, mais restent la source principale."
      >
        <ul className="list-disc space-y-2 pl-5">
          <li>Repérez la frontière entre l’étape qui a réussi et la première qui a échoué.</li>
          <li>Une erreur de dépendance produit souvent des dizaines de lignes en cascade : la première est la bonne.</li>
          <li>Une erreur de certificat ou de DNS apparaît généralement après un build réussi.</li>
          <li>Ne partagez jamais un journal sans vérifier qu’il ne contient pas de donnée client ou de secret.</li>
        </ul>
      </DocSection>

      <DocSection
        id="avant-support"
        title="Avant de contacter le support"
        lead="Ces éléments permettent de traiter votre demande sans aller-retour."
      >
        <ul className="list-disc space-y-2 pl-5">
          <li>L’identifiant du projet et, si possible, celui du déploiement.</li>
          <li>L’heure, le fuseau et l’action effectuée.</li>
          <li>Le message d’erreur exact, copié plutôt que reformulé.</li>
          <li>Les journaux utiles, expurgés de secrets, jetons et données personnelles.</li>
          <li>Ce que vous avez déjà essayé et le résultat.</li>
        </ul>
        <p>
          Voir aussi les <InlineLink href="/docs/limites">limites connues</InlineLink> : certains
          comportements apparents comme des bugs sont des garanties volontairement absentes.
        </p>
      </DocSection>
    </>
  )
}
