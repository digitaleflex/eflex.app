# Layer 06 — Build Plane

## Rôle

Construire les images d'application indépendamment des serveurs qui exécutent les applications clientes.

La règle directrice est **Build once, deploy the immutable artifact**.

## État actuel

Le portail déclenche actuellement le build via Coolify. L'intégration du portail ne configure pas encore un serveur de build dédié ni un pipeline de registre séparé pour toutes les voies. L'isolation complète Build Plane / Runtime Plane est donc **à construire**.

## Schéma (état actuel vs cible)

```mermaid
flowchart TD
    subgraph ACTUEL[État actuel]
        W1[Worker portail] --> C1[Coolify]
        C1 --> B1[Build sur chemin Coolify]
        B1 --> R1[Runtime]
    end

    subgraph CIBLE[Cible Build once, deploy immutable artifact]
        W2[Worker / pipeline] --> BS[Build worker isolé]
        BS --> REG[Registre d'images]
        REG --> RT[Runtime / Coolify]
        BS -. limites CPU/RAM/disque/durée .- BS
    end
```

## Chemins de build cibles

### A. Applications simples compatibles (mode build classique)

Évaluer le Build Server intégré à la version de Coolify utilisée. Son rôle est de compiler sur une machine dédiée, publier l'image, puis laisser le serveur de production la récupérer.

Cette voie n'est pas universelle : la fonction Build Server intégrée de Coolify ne couvre pas les applications Docker Compose selon la documentation produit actuelle. Vérifier la version et la configuration exactes avant activation.

### B. Docker Compose

Pour une stack Compose :
1. récupérer le commit exact ;
2. construire les services qui possèdent un Dockerfile ;
3. pousser chaque image dans un registre ;
4. utiliser un Compose de production qui référence ces images immuables ;
5. demander à Coolify d'orchestrer la stack.

Le pipeline peut démarrer avec GitHub Actions ou un runner dédié utilisant BuildKit. Le code actuel ne doit pas supposer que ce pipeline existe déjà.

### C. Image Docker pré-buildée (mode `dockerimage`)

Déployer une application à partir d'une image déjà présente dans un registre Docker (GHCR, Docker Hub, registre privé).

**Avantages** : soulage le serveur de production (CPU/RAM/disque), accélère le déploiement, pas de build sur le runtime.

**Conditions** :
1. L'image doit être poussée dans un registre accessible depuis le serveur Coolify (GHCR avec jeton, Docker Hub credentials, ou registry privé avec credentials configurés via la fonctionnalité Registry Credentials — voir Phase 2).
2. Le tag doit correspondre au commit SHA (ou une version `latest` maîtrisée).
3. Le portail doit connaître le nom de l'image (`docker_registry_image_name`) et le tag.

**Workflow** :
1. Le portail stocke `buildPack: dockerimage` et `imageName: registry/user/app:tag` dans la base de données Prisma.
2. Au déploiement, le worker Coolify détecte `buildPack === 'dockerimage'` et saute la phase `building`.
3. Le worker appelle l'API Coolify `POST /deploy` avec `build_pack=dockerimage` et `docker_registry_image_name`.
4. Coolify tire l'image depuis le registre, crée l'application et passe directement à l'état `deploying` → `live`.

**Risque atténué** : si l'image n'existe pas ou est introuvable, Coolify renvoie une erreur 422/500 ; le déploiement échoue et l'état reste `failed`. Le portail conserve le mode `build` en fallback.

## Isolation obligatoire

- Un worker de build ne reçoit pas les secrets de production par défaut.
- Le code du dépôt est considéré comme non fiable.
- Les builds sont limités en CPU, mémoire, disque et durée.
- Le workspace temporaire est nettoyé après succès/échec.
- Le worker n'a pas accès libre au Docker socket des serveurs de production.
- Les tokens de registre sont à durée et portée minimales.
- La concurrence commence à une tâche par worker, puis augmente sur la base de mesures.

## Optimisation

- Cache BuildKit et cache de dépendances.
- Lockfiles et commandes reproductibles.
- Couches stables avant copie du code fréquemment modifié.
- Builds asynchrones.
- Annulation des builds obsolètes lorsque sûr.
- Mesure du temps, CPU, RAM, disque et taux de réussite.

Ne pas réécrire le portail en Go ou Rust pour résoudre une saturation de build. Mesurer d'abord le processus qui consomme les ressources.

## Critères d'acceptation

- Un build intensif ne sature pas le nœud runtime.
- Chaque image correspond à un commit précis.
- Un build échoué ne remplace pas la version actuellement saine.
- Les secrets ne sont ni injectés par défaut dans les builds ni enregistrés dans les logs.
- Les ressources et les durées sont mesurées pour dimensionner les workers.
