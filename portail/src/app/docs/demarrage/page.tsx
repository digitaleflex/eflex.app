import type { Metadata } from 'next'

import {
  Callout,
  Code,
  DocPageHeader,
  DocSection,
  InlineLink,
  Step,
  Steps,
} from '@/components/docs/doc-blocks'

export const metadata: Metadata = {
  title: 'Premiers pas',
  description:
    'Mettre une première application en ligne avec EFLEX : compte, dépôt GitHub, projet, variables et déploiement.',
}

export default function DemarragePage() {
  return (
    <>
      <DocPageHeader
        badge="Démarrage"
        title="Premiers pas"
        description="Ce guide suit le parcours complet : créer un compte, connecter un dépôt, lancer un premier déploiement et vérifier que l’application est réellement accessible."
      />

      <DocSection
        id="ce-que-vous-obtiendrez"
        title="Ce que vous obtiendrez"
        lead="À la fin de ce parcours, une application issue de votre dépôt répond sur une adresse EFLEX en HTTPS."
      >
        <ul className="list-disc space-y-2 pl-5">
          <li>Un projet rattaché à votre organisation.</li>
          <li>Une application analysée automatiquement (framework, commandes, port).</li>
          <li>Un déploiement suivi dans le portail, avec ses journaux.</li>
          <li>Une adresse en ligne, prête à recevoir vos variables et votre domaine.</li>
        </ul>
        <Callout variant="info" title="Avant de commencer">
          EFLEX déploie depuis un dépôt Git. Prévoyez un dépôt GitHub accessible et, si votre
          application en a besoin, la liste des variables d’environnement qu’elle attend.
        </Callout>
      </DocSection>

      <DocSection
        id="prerequis"
        title="Prérequis"
        lead="Rassemblez ces éléments avant de commencer pour éviter de bloquer au milieu du parcours."
      >
        <ul className="list-disc space-y-2 pl-5">
          <li>Un compte EFLEX actif, avec une adresse e-mail vérifiée si la vérification est activée.</li>
          <li>Un dépôt GitHub public, ou privé avec l’accès GitHub configuré dans EFLEX.</li>
          <li>La branche à déployer (souvent <Code>main</Code> ou <Code>production</Code>).</li>
          <li>Les variables d’environnement requises par l’application, si elle en a besoin.</li>
          <li>Un accès aux paramètres DNS si vous prévoyez un domaine personnalisé.</li>
        </ul>
      </DocSection>

      <DocSection
        id="etapes"
        title="Étapes"
        lead="Chaque étape se termine par un résultat vérifiable. Si une étape bloque, consultez la section « Si ça échoue »."
      >
        <Steps>
          <Step n={1} title="Créer votre compte et votre organisation">
            <p>
              Inscrivez-vous depuis la page d’inscription. Une organisation personnelle est créée
              automatiquement : vos projets y sont rattachés. Si vous représentez une agence, vous
              pourrez inviter des collaborateurs plus tard.
            </p>
          </Step>
          <Step n={2} title="Connecter GitHub">
            <p>
              Depuis le tableau de bord, ouvrez la connexion GitHub. Selon la configuration du
              serveur, vous passerez par l’installation d’une application GitHub ou par un jeton
              d’accès personnel (PAT). Pour un dépôt privé, EFLEX a aussi besoin des droits lui
              permettant de créer les clés de déploiement.
            </p>
          </Step>
          <Step n={3} title="Créer un projet">
            <p>
              Cliquez sur <strong className="text-foreground">Nouveau projet</strong>, choisissez le
              dépôt et la branche. EFLEX lit le dépôt côté serveur et vous montre le plan détecté :
              framework, commandes d’installation, de build et de démarrage, port d’écoute.
            </p>
            <p className="mt-2">
              Vérifiez ce plan avant de continuer. Une détection correcte n’est pas une garantie de
              production : si les commandes ne correspondent pas à votre projet, corrigez-les via{" "}
              <Code>eflex.json</Code> ou un fichier <Code>Dockerfile</Code>.
            </p>
          </Step>
          <Step n={4} title="Ajouter les variables d’environnement">
            <p>
              Dans le projet, ouvrez l’onglet <strong className="text-foreground">Variables</strong>{" "}
              et ajoutez les valeurs attendues par l’application : URL de base, clés d’API, identifiants
              de base de données. Vous pouvez coller un fichier <Code>.env</Code> entier pour importer
              plusieurs variables d’un coup.
            </p>
            <p className="mt-2">
              Les valeurs sont chiffrées avant stockage et ne sont jamais renvoyées en clair par
              l’interface. Ne mettez jamais de secret dans le code source ni dans un fichier commité.
            </p>
          </Step>
          <Step n={5} title="Lancer le déploiement">
            <p>
              Validez la création. Le déploiement démarre en file d’attente, puis passe par l’analyse,
              la préparation, la construction et le déploiement. Suivez le statut et les journaux dans
              le panneau de déploiement.
            </p>
          </Step>
          <Step n={6} title="Vérifier l’accès en ligne">
            <p>
              Une fois le statut <strong className="text-foreground">En ligne</strong>, ouvrez l’adresse
              fournie par EFLEX. Vérifiez que la page répond en HTTPS et que l’application démarre avec
              ses variables. Si le certificat n’est pas encore prêt, attendez la vérification TLS
              affichée dans le journal.
            </p>
          </Step>
          <Step n={7} title="Configurer la suite selon le besoin">
            <p>
              Ajoutez un <InlineLink href="/docs/configuration">domaine personnalisé</InlineLink>,
              une <InlineLink href="/docs/configuration">base de données managée</InlineLink>, ou
              invitez votre équipe. Chaque changement sensible peut nécessiter un redéploiement.
            </p>
          </Step>
        </Steps>
      </DocSection>

      <DocSection
        id="si-ca-echoue"
        title="Si ça échoue"
        lead="Un échec de déploiement ne supprime pas la version déjà en ligne. Corrigez la cause, puis relancez."
      >
        <ul className="list-disc space-y-2 pl-5">
          <li>
            <strong className="text-foreground">Analyse en échec :</strong> dépôt inaccessible, branche
            inexistante ou <Code>eflex.json</Code> invalide. Vérifiez l’accès Git et le message
            d’analyse.
          </li>
          <li>
            <strong className="text-foreground">Build en échec :</strong> commande inadaptée,
            dépendance manquante ou version de runtime incorrecte. Lisez le journal jusqu’à la
            première erreur réelle.
          </li>
          <li>
            <strong className="text-foreground">Déploiement en échec :</strong> image construite mais
            application qui ne démarre pas (port, variable manquante, crash au boot).
          </li>
          <li>
            <strong className="text-foreground">En ligne mais inaccessible :</strong> application qui
            n’écoute pas sur le port attendu, contrôle de santé en échec ou DNS non propagé pour un
            domaine personnalisé.
          </li>
        </ul>
        <p>
          Le détail par symptôme est disponible dans <InlineLink href="/docs/depannage">Dépannage</InlineLink>.
        </p>
      </DocSection>

      <DocSection
        id="et-ensuite"
        title="Et ensuite"
        lead="Une fois le premier déploiement réussi, ces pages couvrent le reste du quotidien."
      >
        <ul className="list-disc space-y-2 pl-5">
          <li><InlineLink href="/docs/concepts">Concepts clés</InlineLink> : comprendre la hiérarchie organisation → projet → application → déploiement.</li>
          <li><InlineLink href="/docs/configuration">Configurer un projet</InlineLink> : variables, domaines, bases de données, GitHub.</li>
          <li><InlineLink href="/docs/frameworks">Dépôts et frameworks</InlineLink> : ce qui est détecté et comment imposer votre configuration.</li>
          <li><InlineLink href="/docs/limites">Limites connues</InlineLink> : ce qu’EFLEX ne garantit pas encore.</li>
        </ul>
      </DocSection>
    </>
  )
}
