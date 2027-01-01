# Pages d'erreur Traefik personnalisées (EFLEX)

Ce document décrit la mise en place des pages d'erreur personnalisées servies
par le proxy Traefik de Coolify (`coolify-proxy`) pour les hôtes inconnus.
Il complète `docs/operations/depannage-variables-environnement.md` et
`AGENTS.md` (section proxy Traefik).

## Objectif

Remplacer la page par défaut de Traefik (`404 page not found`) par une page
aux couleurs de la charte EFLEX (navy `#0B1F3B`, bleu `#2563EB`/`#3B82F6`,
police système) pour les requêtes vers des hôtes non configurés.

## Architecture

```
/data/coolify/proxy/errors/          # fichiers HTML + config nginx
├── 404.html
├── 500.html
├── 502.html
├── 503.html
├── index.html                       # copie de 404.html (page par défaut)
└── nginx-default.conf               # config nginx (renvoie 404 pour /)

Conteneur : eflex-error-pages (nginx:alpine)
  - Réseau : proxy
  - Volume : /data/coolify/proxy/errors → /usr/share/nginx/html (ro)
  - Volume : nginx-default.conf → /etc/nginx/conf.d/default.conf (ro)
  - Restart : unless-stopped

Config Traefik : /data/coolify/proxy/dynamic/eflex-errors.yaml
  - Middleware : eflex-error-pages (type errors, status 400-599)
  - Service    : eflex-error-pages (loadBalancer → http://eflex-error-pages:80)
  - Router     : eflex-error-catchall (PathPrefix("/"), priority 1)
```

## Fonctionnement

1. Une requête vers un hôte non configuré arrive sur Traefik.
2. Aucun router Coolify ne matche (priorité plus haute).
3. Le router `eflex-error-catchall` (priorité 1) capture la requête.
4. Le service nginx renvoie `404` pour `/`.
5. Le middleware `eflex-error-pages` intercepte le `404` et sert `/404.html`
   avec le statut HTTP `404`.

Résultat : page HTML personnalisée avec le bon code HTTP.

## Vérification

```bash
# Depuis l'hôte (Traefik sur le port 80) :
curl -sS -I -H "Host: nonexistent-test.eflex.app" http://127.0.0.1/
# Attendu : HTTP/1.1 404 Not Found, Content-Type: text/html, ~1103 octets

# État du conteneur :
docker ps --filter "name=eflex-error-pages" --format '{{.Names}} {{.Status}}'
```

## Limites connues

- **Erreurs des applications en panne** (ex. 502/503 quand un conteneur
  crash) ne sont **pas** interceptées : les routers générés par Coolify
  n'ont pas le middleware `eflex-error-pages` attaché, et modifier
  `coolify.yaml` (auto-généré) serait écrasé par Coolify. Ces cas
  affichent la page par défaut de Traefik (`404 page not found`).
- **Certificats HTTPS** : le router catch-all n'a pas de `tls.certresolver`,
  pour éviter que Traefik tente de provisionner un certificat pour chaque
  hôte inconnu. Les requêtes HTTPS vers des hôtes inconnus utilisent le
  certificat par défaut (auto-signé) et déclenchent un avertissement
  navigateur. C'est acceptable pour une page d'erreur.
- **Persistance** : le fichier `eflex-errors.yaml` et le conteneur
  `eflex-error-pages` persistent entre les redémarrages. En cas de
  réinstallation de Coolify, recréer le dossier, les fichiers HTML, le
  conteneur et le fichier de config.

## Maintenance

- Pour modifier le design : éditer les fichiers HTML dans
  `/data/coolify/proxy/errors/` (pas besoin de redémarrer nginx, les
  fichiers sont servis en lecture seule).
- Pour ajouter un code d'erreur : créer le fichier `<code>.html` et
  l'ajouter à la liste `status` du middleware dans `eflex-errors.yaml`.
- Pour supprimer : supprimer le fichier `eflex-errors.yaml`, arrêter et
  supprimer le conteneur `eflex-error-pages`, et supprimer le dossier
  `errors/`.

## Historique

- 2026-12-29 : mise en place initiale (404, 500, 502, 503) pour les
  hôtes inconnus.
