import type { Metadata } from 'next'

import {
  Callout,
  Code,
  DocPageHeader,
  DocSection,
  InlineLink,
} from '@/components/docs/doc-blocks'

export const metadata: Metadata = {
  title: 'Sécurité',
  description:
    'Comptes, secrets, isolation des projets, garde-fous de déploiement et responsabilités partagées chez EFLEX.',
}

export default function SecuritePage() {
  return (
    <>
      <DocPageHeader
        badge="Confiance"
        title="Sécurité"
        description="La sécurité est partagée : EFLEX protège la plateforme, vous protégez vos comptes, votre code et vos secrets. Voici ce que chacun maîtrise."
      />

      <DocSection
        id="comptes"
        title="Comptes et accès"
        lead="Un accès volé est plus dangereux qu’une faille applicative : commencez par là."
      >
        <ul className="list-disc space-y-2 pl-5">
          <li>Connexion par mot de passe, code à 6 chiffres envoyé par e-mail (si configuré), passkey (WebAuthn) ou fournisseur social quand il est activé.</li>
          <li>Double authentification par application TOTP, avec codes de secours, pour les comptes qui l’activent.</li>
          <li>Les sessions peuvent être listées et révoquées depuis les paramètres de sécurité. Un changement de mot de passe révoque les sessions existantes.</li>
          <li>Un compte avec double authentification ne peut pas contourner celle-ci via la connexion par code e-mail : ce chemin est refusé.</li>
          <li>Les rôles d’organisation limitent ce qu’un compte compromis peut faire.</li>
        </ul>
        <Callout variant="tip" title="Bonnes pratiques de compte">
          Utilisez un mot de passe unique et long, activez la double authentification ou une passkey,
          et révoquez les sessions d’un appareil perdu. Ne partagez jamais un compte : invitez une
          personne avec son propre compte et un rôle adapté.
        </Callout>
      </DocSection>

      <DocSection
        id="secrets"
        title="Secrets et variables"
        lead="EFLEX chiffre les variables avant stockage ; cela ne vous dispense pas d’une hygiène de secrets."
      >
        <ul className="list-disc space-y-2 pl-5">
          <li>Les valeurs des variables d’environnement sont chiffrées en base et ne sont pas renvoyées en clair par les API du portail.</li>
          <li>Les journaux et diagnostics masquent les secrets connus avant affichage. Un secret que vous écrivez dans votre propre code peut toutefois apparaître dans un log applicatif.</li>
          <li>Un fichier <Code>.env</Code> local, une capture d’écran ou un ticket public ne sont pas des emplacements sûrs.</li>
          <li>Si un secret a fuité, révoquez-le chez le fournisseur, puis remplacez-le dans EFLEX et redéployez. Supprimer la ligne ne suffit pas.</li>
        </ul>
      </DocSection>

      <DocSection
        id="isolation"
        title="Isolation des clients"
        lead="Chaque projet appartient à une organisation. L’accès est vérifié côté serveur, pas seulement dans l’interface."
      >
        <ul className="list-disc space-y-2 pl-5">
          <li>Les données d’une organisation ne doivent pas être visibles depuis une autre, même avec un identifiant deviné.</li>
          <li>Les flux temps réel et les notifications sont filtrés par organisation.</li>
          <li>Les actions sensibles vérifient à la fois le rôle et l’appartenance du projet.</li>
        </ul>
      </DocSection>

      <DocSection
        id="garde-fous"
        title="Garde-fous de déploiement"
        lead="Les configurations fournies par l’utilisateur sont validées avant exécution."
      >
        <ul className="list-disc space-y-2 pl-5">
          <li>Un Docker Compose fourni est contrôlé, et pas seulement à la création : il est revérifié à chaque déploiement.</li>
          <li>Les configurations refusées incluent les conteneurs privilégiés, les accès réseau de l’hôte, les montages de l’hôte, les volumes ou réseaux externes non autorisés, les labels réservés et les règles de routage hors des domaines du projet.</li>
          <li>Les adresses de registres d’images sont limitées aux registres publics connus.</li>
          <li>Les valeurs avancées d’application sont bornées par les limites de la plateforme, et les chemins sont validés.</li>
          <li>L’adresse client est lue en tenant compte du proxy de confiance, pas aveuglément d’un en-tête.</li>
        </ul>
        <Callout variant="info" title="Ces garde-fous ne sont pas des permissions">
          Ils empêchent une configuration dangereuse par accident ou par abus simple. Ils ne transforment pas un code applicatif vulnérable en code sûr : la qualité et les dépendances de votre application restent votre responsabilité.
        </Callout>
      </DocSection>

      <DocSection
        id="responsabilites"
        title="Responsabilités partagées"
        lead="Ce que chacun couvre, pour éviter les angles morts."
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="rounded-xl border border-border bg-card p-4">
            <p className="font-semibold text-foreground">EFLEX</p>
            <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-muted-foreground">
              <li>Sécurité de la plateforme et contrôle d’accès.</li>
              <li>Garde-fous, isolation, exploitation et réponse aux incidents selon ses processus.</li>
              <li>Chiffrement des secrets stockés par la plateforme.</li>
            </ul>
          </div>
          <div className="rounded-xl border border-border bg-card p-4">
            <p className="font-semibold text-foreground">Vous / votre organisation</p>
            <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-muted-foreground">
              <li>Sécurité des comptes, mots de passe et appareils.</li>
              <li>Qualité du code, dépendances et contenu déployé.</li>
              <li>Gestion et rotation de vos secrets.</li>
              <li>Stratégie de sauvegarde métier et tests de restauration.</li>
              <li>Conformité légale de ce que vous hébergez.</li>
            </ul>
          </div>
        </div>
      </DocSection>

      <DocSection
        id="signaler"
        title="Signaler une vulnérabilité"
        lead="Un signalement coordonné vaut mieux qu’une publication immédiate."
      >
        <p>
          Écrivez au contact de sécurité avec : la description, l’impact, les étapes de reproduction,
          l’horodatage et les éléments non sensibles utiles. N’incluez pas de données d’un autre client
          et ne publiez pas de preuve exploitable avant coordination. La{" "}
          <InlineLink href="/securite">page Sécurité publique</InlineLink> reprend cette procédure.
        </p>
        <p>
          Pour un problème fonctionnel ordinaire, utilisez{" "}
          <InlineLink href="/contact">le support</InlineLink> plutôt que le canal sécurité.
        </p>
      </DocSection>
    </>
  )
}
